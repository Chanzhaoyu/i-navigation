package service

import (
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// UserByID 给中间件用：token 里只有 id，角色以数据库为准。
// 这样管理员把某人降权之后，旧 token 也不能继续改公开数据。
func (s *AuthService) UserByID(id uint) (model.User, error) {
	var user model.User
	err := s.db.First(&user, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return model.User{}, ErrNotFound
		}
		return model.User{}, err
	}
	return user, nil
}

// CreateUser 创建账号。注册和管理员建用户都走这里。
func (s *AuthService) CreateUser(username, password, role string) (model.UserDTO, error) {
	username = strings.TrimSpace(username)
	if utf8.RuneCountInString(username) < 2 || utf8.RuneCountInString(username) > 32 || password == "" {
		return model.UserDTO{}, ErrBadRequest
	}
	if err := validatePassword(password); err != nil {
		return model.UserDTO{}, err
	}
	if role == "" {
		role = model.RoleUser
	}
	// editor 先不开放。字符串角色是为了以后加，不是现在就做。
	if role != model.RoleAdmin && role != model.RoleUser {
		return model.UserDTO{}, ErrBadRequest
	}
	var existing int64
	if err := s.db.Model(&model.User{}).Where("username = ?", username).Count(&existing).Error; err != nil {
		return model.UserDTO{}, err
	}
	if existing > 0 {
		return model.UserDTO{}, ErrConflict
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return model.UserDTO{}, err
	}
	user := model.User{Username: username, PasswordHash: string(hash), Role: role}
	if err := s.db.Select("Username", "PasswordHash", "Role").Create(&user).Error; err != nil {
		return model.UserDTO{}, err
	}
	return toUserDTO(user), nil
}

// Register 在注册开关打开时创建普通用户并直接登录。
func (s *AuthService) Register(username, password string, client SessionClient) (model.LoginResult, error) {
	enabled, err := registrationEnabled(s.db)
	if err != nil {
		return model.LoginResult{}, err
	}
	if !enabled {
		return model.LoginResult{}, ErrRegistrationClosed
	}
	dto, err := s.CreateUser(username, password, model.RoleUser)
	if err != nil {
		return model.LoginResult{}, err
	}
	user := model.User{ID: dto.ID, Username: dto.Username, Role: dto.Role}
	result, err := s.issueSession(s.db, user, client)
	if err != nil {
		return model.LoginResult{}, err
	}
	result.User = dto
	return result, nil
}

// ChangePassword 先核对当前密码，再写入新的 bcrypt 哈希，并让旧 token 全部失效。
func (s *AuthService) ChangePassword(id uint, current, next string, client SessionClient) (model.LoginResult, error) {
	if err := validatePassword(next); err != nil {
		return model.LoginResult{}, err
	}
	user, err := s.UserByID(id)
	if err != nil {
		return model.LoginResult{}, err
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(current)); err != nil {
		return model.LoginResult{}, ErrInvalidCredentials
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(next), bcrypt.DefaultCost)
	if err != nil {
		return model.LoginResult{}, err
	}
	user.PasswordHash = string(hash)
	user.TokenVersion++
	var result model.LoginResult
	err = s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&user).Updates(map[string]any{
			"password_hash": user.PasswordHash,
			"token_version": user.TokenVersion,
		}).Error; err != nil {
			return err
		}
		if err := s.revokeAllSessions(tx, user.ID); err != nil {
			return err
		}
		issued, err := s.issueSession(tx, user, client)
		if err != nil {
			return err
		}
		result = issued
		return nil
	})
	return result, err
}

// bcrypt 的上限按 UTF-8 字节计算，不能用字符数或静默截断。
func validatePassword(password string) error {
	if len(password) < 6 || len(password) > 72 {
		return fmt.Errorf("%w: 密码长度需为 6–72 字节", ErrBadRequest)
	}
	return nil
}

func (s *AuthService) ListUsers() ([]model.UserDTO, error) {
	var users []model.User
	if err := s.db.Order("id asc").Find(&users).Error; err != nil {
		return nil, err
	}
	out := make([]model.UserDTO, 0, len(users))
	for _, user := range users {
		out = append(out, toUserDTO(user))
	}
	return out, nil
}

// DeleteUser 不能删掉自己；同时清理用户拥有的数据和所有用户侧关联记录。
func (s *AuthService) DeleteUser(actorID, id uint) error {
	if actorID == id {
		return ErrBadRequest
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		var user model.User
		if err := tx.First(&user, id).Error; errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		} else if err != nil {
			return err
		}
		if user.Role == model.RoleAdmin {
			return ErrAdminProtected
		}

		var linkIDs []uint
		if err := tx.Model(&model.Link{}).Where("owner_id = ?", id).Pluck("id", &linkIDs).Error; err != nil {
			return err
		}
		if err := deleteLinkDependents(tx, linkIDs); err != nil {
			return err
		}
		for _, row := range []any{
			&model.Link{},
			&model.Category{},
			&model.Tag{},
			&model.CalendarEvent{},
		} {
			if err := tx.Where("owner_id = ?", id).Delete(row).Error; err != nil {
				return err
			}
		}
		for _, row := range []any{
			&model.Favorite{},
			&model.LinkVisit{},
			&model.UserSession{},
			&model.HiddenItem{},
			&model.LinkNote{},
			&model.LinkParamMemory{},
		} {
			if err := tx.Where("user_id = ?", id).Delete(row).Error; err != nil {
				return err
			}
		}
		return tx.Delete(&user).Error
	})
}
