package service

import (
	"encoding/json"
	"errors"
	"strings"
	"unicode/utf8"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

const defaultSiteName = "拾贰"

func DefaultBranding() model.BrandingDTO {
	return model.BrandingDTO{Name: defaultSiteName}
}

// Branding 返回站点默认名称和图标。用户自己的覆盖值随 UserDTO 返回。
func (s *SettingService) Branding() (model.BrandingDTO, error) {
	var row model.Setting
	err := s.db.Where("key = ?", model.SettingBranding).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) || row.Value == "" {
		return DefaultBranding(), nil
	}
	if err != nil {
		return model.BrandingDTO{}, err
	}
	var brand model.BrandingDTO
	if err := json.Unmarshal([]byte(row.Value), &brand); err != nil {
		return DefaultBranding(), nil
	}
	return normalizeBrand(brand)
}

func (s *SettingService) SetBranding(brand model.BrandingDTO) (model.BrandingDTO, error) {
	if strings.TrimSpace(brand.Name) == "" {
		brand.Name = defaultSiteName
	}
	clean, err := normalizeBrand(brand)
	if err != nil {
		return model.BrandingDTO{}, err
	}
	encoded, err := json.Marshal(clean)
	if err != nil {
		return model.BrandingDTO{}, err
	}
	if err := s.db.Save(&model.Setting{Key: model.SettingBranding, Value: string(encoded)}).Error; err != nil {
		return model.BrandingDTO{}, err
	}
	return clean, nil
}

// ResetBranding 删除站点自定义品牌，返回内置默认值。
func (s *SettingService) ResetBranding() (model.BrandingDTO, error) {
	if err := s.db.Where("key = ?", model.SettingBranding).Delete(&model.Setting{}).Error; err != nil {
		return model.BrandingDTO{}, err
	}
	return DefaultBranding(), nil
}

// UpdateProfile 保存用户自己的名称和图标。空值表示恢复为站点默认。
func (s *AuthService) UpdateProfile(id uint, displayName, icon string) (model.UserDTO, error) {
	name := strings.TrimSpace(displayName)
	if utf8.RuneCountInString(name) > 32 {
		return model.UserDTO{}, ErrBadRequest
	}
	icon = strings.TrimSpace(icon)
	if utf8.RuneCountInString(icon) > iconMax {
		return model.UserDTO{}, ErrBadRequest
	}
	if err := s.db.Model(&model.User{}).Where("id = ?", id).Updates(map[string]any{
		"display_name": name,
		"icon":         icon,
	}).Error; err != nil {
		return model.UserDTO{}, err
	}
	user, err := s.UserByID(id)
	if err != nil {
		return model.UserDTO{}, err
	}
	return toUserDTO(user), nil
}

// ResetPassword 是管理员给其他账号重设密码，不再要求旧密码。
func (s *AuthService) ResetPassword(id uint, next string) error {
	if err := validatePassword(next); err != nil {
		return err
	}
	user, err := s.UserByID(id)
	if err != nil {
		return err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(next), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&user).Updates(map[string]any{
			"password_hash": hash,
			"token_version": gorm.Expr("token_version + 1"),
		}).Error; err != nil {
			return err
		}
		return s.revokeAllSessions(tx, id)
	})
}

func normalizeBrand(brand model.BrandingDTO) (model.BrandingDTO, error) {
	name, err := cleanName(brand.Name, 32)
	if err != nil {
		return model.BrandingDTO{}, err
	}
	icon, err := cleanIcon(brand.Icon, iconMax)
	if err != nil {
		return model.BrandingDTO{}, err
	}
	return model.BrandingDTO{Name: name, Icon: icon}, nil
}
