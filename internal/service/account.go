package service

import (
	"errors"
	"strings"
	"unicode/utf8"

	"github.com/redon-chen/navigation/internal/model"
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
	if len(password) < 6 || len(password) > 128 {
		return model.UserDTO{}, ErrBadRequest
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
func (s *AuthService) Register(username, password string) (model.LoginResult, error) {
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
	token, err := signToken(s.secret, s.ttl, user)
	if err != nil {
		return model.LoginResult{}, err
	}
	return model.LoginResult{Token: token, User: dto}, nil
}

// ChangePassword 先核对当前密码，再写入新的 bcrypt 哈希。
func (s *AuthService) ChangePassword(id uint, current, next string) error {
	if len(next) < 6 || len(next) > 128 {
		return ErrBadRequest
	}
	user, err := s.UserByID(id)
	if err != nil {
		return err
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(current)); err != nil {
		return ErrInvalidCredentials
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(next), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	return s.db.Model(&user).Update("password_hash", string(hash)).Error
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

// DeleteUser 不能删掉自己，避免把最后一个超级管理员删掉后进不去。
func (s *AuthService) DeleteUser(actorID, id uint) error {
	if actorID == id {
		return ErrBadRequest
	}
	res := s.db.Delete(&model.User{}, id)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}
