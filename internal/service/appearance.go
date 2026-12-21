package service

import (
	"encoding/json"
	"errors"
	"strings"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

// Appearance 是前后端共用的外观结构，前端据此写 CSS 变量。
// 空值表示沿用默认；保存时补全，读出不会有缺字段。
type Appearance struct {
	Preset            string `json:"preset"`
	Mode              string `json:"mode"`
	Accent            string `json:"accent"`
	Radius            string `json:"radius"`
	Density           string `json:"density"`
	Card              string `json:"card"`
	Background        string `json:"background"`
	BackgroundColor   string `json:"backgroundColor"`
	BackgroundImage   string `json:"backgroundImage"`
	BackgroundBlur    int    `json:"backgroundBlur"`
	BackgroundOverlay int    `json:"backgroundOverlay"`
	BannerStyle       string `json:"bannerStyle"`
	BannerImage       string `json:"bannerImage"`
	BannerWeather     bool   `json:"bannerWeather"`
}

func DefaultAppearance() Appearance {
	return Appearance{
		Preset:            "zinc",
		Mode:              "system",
		Radius:            "md",
		Density:           "comfortable",
		Card:              "outline",
		Background:        "solid",
		BackgroundBlur:    8,
		BackgroundOverlay: 55,
		BannerStyle:       "tint",
	}
}

func (s *SettingService) Theme() (Appearance, error) {
	var row model.Setting
	err := s.db.Where("key = ?", model.SettingTheme).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return DefaultAppearance(), nil
	}
	if err != nil {
		return Appearance{}, err
	}
	if row.Value == "" {
		return DefaultAppearance(), nil
	}
	return decodeAppearance(row.Value)
}

func (s *SettingService) SetTheme(raw json.RawMessage) (Appearance, error) {
	look, err := normalizeAppearance(raw)
	if err != nil {
		return Appearance{}, err
	}
	encoded, err := json.Marshal(look)
	if err != nil {
		return Appearance{}, err
	}
	if err := s.db.Save(&model.Setting{Key: model.SettingTheme, Value: string(encoded)}).Error; err != nil {
		return Appearance{}, err
	}
	return look, nil
}

func (s *AuthService) Preferences(id uint) (Appearance, bool, error) {
	user, err := s.UserByID(id)
	if err != nil {
		return Appearance{}, false, err
	}
	if strings.TrimSpace(user.Preferences) == "" {
		return DefaultAppearance(), false, nil
	}
	look, err := decodeAppearance(user.Preferences)
	return look, true, err
}

func (s *AuthService) SavePreferences(id uint, raw json.RawMessage) (Appearance, error) {
	look, err := normalizeAppearance(raw)
	if err != nil {
		return Appearance{}, err
	}
	encoded, err := json.Marshal(look)
	if err != nil {
		return Appearance{}, err
	}
	if err := s.db.Model(&model.User{}).Where("id = ?", id).Update("preferences", string(encoded)).Error; err != nil {
		return Appearance{}, err
	}
	return look, nil
}

func decodeAppearance(raw string) (Appearance, error) {
	look, err := normalizeAppearance(json.RawMessage(raw))
	if err != nil {
		return DefaultAppearance(), nil
	}
	return look, nil
}

func normalizeAppearance(raw json.RawMessage) (Appearance, error) {
	if len(raw) == 0 || string(raw) == "null" {
		return Appearance{}, ErrBadRequest
	}
	if len(raw) > 4_000_000 {
		return Appearance{}, ErrBadRequest
	}
	look := DefaultAppearance()
	if err := json.Unmarshal(raw, &look); err != nil {
		return Appearance{}, ErrBadRequest
	}
	if !oneOf(look.Preset, "zinc", "paper", "moss", "midnight", "rose", "sea") {
		return Appearance{}, ErrBadRequest
	}
	if !oneOf(look.Mode, "light", "dark", "system") {
		return Appearance{}, ErrBadRequest
	}
	if !oneOf(look.Radius, "none", "sm", "md", "lg") {
		return Appearance{}, ErrBadRequest
	}
	if !oneOf(look.Density, "compact", "comfortable") {
		return Appearance{}, ErrBadRequest
	}
	if !oneOf(look.Card, "plain", "outline", "glass") {
		return Appearance{}, ErrBadRequest
	}
	if !oneOf(look.Background, "solid", "gradient", "image") {
		return Appearance{}, ErrBadRequest
	}
	if !oneOf(look.BannerStyle, "image", "tint", "off") {
		return Appearance{}, ErrBadRequest
	}
	look.BannerImage = strings.TrimSpace(look.BannerImage)
	if len(look.BannerImage) > 450_000 {
		return Appearance{}, ErrBadRequest
	}
	if !oneOf(look.BannerImage, "", "/banners/coast.webp", "/banners/sandstone.webp", "/banners/orbit.webp", "/banners/prism.webp") &&
		!strings.HasPrefix(look.BannerImage, "https://") && !strings.HasPrefix(look.BannerImage, "http://") && !strings.HasPrefix(look.BannerImage, "data:image/jpeg;base64,") {
		return Appearance{}, ErrBadRequest
	}
	look.Accent = strings.TrimSpace(look.Accent)
	if look.Accent != "" && !hexColor(look.Accent) {
		return Appearance{}, ErrBadRequest
	}
	look.BackgroundColor = strings.ToLower(strings.TrimSpace(look.BackgroundColor))
	if look.BackgroundColor != "" && !hexColor(look.BackgroundColor) {
		return Appearance{}, ErrBadRequest
	}
	look.BackgroundImage = strings.TrimSpace(look.BackgroundImage)
	if len(look.BackgroundImage) > 3_500_000 {
		return Appearance{}, ErrBadRequest
	}
	if look.BackgroundImage != "" && !strings.HasPrefix(look.BackgroundImage, "https://") && !strings.HasPrefix(look.BackgroundImage, "http://") && !strings.HasPrefix(look.BackgroundImage, "data:image/") {
		return Appearance{}, ErrBadRequest
	}
	if look.BackgroundBlur < 0 || look.BackgroundBlur > 24 {
		return Appearance{}, ErrBadRequest
	}
	if look.BackgroundOverlay < 0 || look.BackgroundOverlay > 90 {
		return Appearance{}, ErrBadRequest
	}
	return look, nil
}

func oneOf(value string, allowed ...string) bool {
	for _, item := range allowed {
		if value == item {
			return true
		}
	}
	return false
}

func hexColor(value string) bool {
	if len(value) != 7 || value[0] != '#' {
		return false
	}
	for _, char := range value[1:] {
		switch {
		case char >= '0' && char <= '9', char >= 'a' && char <= 'f', char >= 'A' && char <= 'F':
		default:
			return false
		}
	}
	return true
}
