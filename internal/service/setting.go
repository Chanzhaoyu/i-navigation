package service

import (
	"errors"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

func registrationEnabled(db *gorm.DB) (bool, error) {
	var row model.Setting
	err := db.Where("key = ?", model.SettingRegistration).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return true, nil
	}
	if err != nil {
		return false, err
	}
	return row.Value != "false", nil
}

type SettingService struct {
	db *gorm.DB
}

func NewSettingService(db *gorm.DB) *SettingService {
	return &SettingService{db: db}
}

func (s *SettingService) RegistrationEnabled() (bool, error) {
	return registrationEnabled(s.db)
}

func (s *SettingService) SetRegistration(enabled bool) error {
	value := "false"
	if enabled {
		value = "true"
	}
	// Key 是主键，Save 在这里是 upsert。
	return s.db.Save(&model.Setting{Key: model.SettingRegistration, Value: value}).Error
}
