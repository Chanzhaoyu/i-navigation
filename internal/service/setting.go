package service

import (
	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

func registrationEnabled(db *gorm.DB) (bool, error) {
	var row model.Setting
	err := db.Where("key = ?", model.SettingRegistration).First(&row).Error
	if err == gorm.ErrRecordNotFound {
		return true, nil
	}
	if err != nil {
		return false, err
	}
	return row.Value != "false", nil
}

// SettingService 读写站点开关。现在只有「允许注册」。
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
	// Save 会按主键更新或插入。Key 是主键，所以这是 upsert，类似 Prisma 的 upsert。
	return s.db.Save(&model.Setting{Key: model.SettingRegistration, Value: value}).Error
}
