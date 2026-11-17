package service

import (
	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

// HideService 只影响「这个用户看不看得到」，不改公开数据本身。
type HideService struct {
	db *gorm.DB
}

func NewHideService(db *gorm.DB) *HideService {
	return &HideService{db: db}
}

func (s *HideService) Hide(userID uint, kind string, itemID uint) error {
	if kind != model.HideCategory && kind != model.HideTag {
		return ErrBadRequest
	}
	if err := ensurePublic(s.db, kind, itemID); err != nil {
		return err
	}
	row := model.HiddenItem{UserID: userID, Kind: kind, ItemID: itemID}
	return s.db.Where("user_id = ? AND kind = ? AND item_id = ?", userID, kind, itemID).
		FirstOrCreate(&row).Error
}

func (s *HideService) Unhide(userID uint, kind string, itemID uint) error {
	return s.db.Where("user_id = ? AND kind = ? AND item_id = ?", userID, kind, itemID).
		Delete(&model.HiddenItem{}).Error
}

func (s *HideService) List(userID uint) (categories []uint, tags []uint, err error) {
	var rows []model.HiddenItem
	if err = s.db.Where("user_id = ?", userID).Find(&rows).Error; err != nil {
		return nil, nil, err
	}
	categories = []uint{}
	tags = []uint{}
	for _, row := range rows {
		if row.Kind == model.HideCategory {
			categories = append(categories, row.ItemID)
		} else if row.Kind == model.HideTag {
			tags = append(tags, row.ItemID)
		}
	}
	return categories, tags, nil
}

func (s *CategoryService) hiddenIDs(viewerID *uint, kind string) ([]uint, error) {
	if viewerID == nil {
		return nil, nil
	}
	var rows []model.HiddenItem
	err := s.db.Where("user_id = ? AND kind = ?", *viewerID, kind).Find(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]uint, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.ItemID)
	}
	return out, nil
}

func ensurePublic(db *gorm.DB, kind string, itemID uint) error {
	switch kind {
	case model.HideCategory:
		var row model.Category
		err := db.Where("owner_id IS NULL").First(&row, itemID).Error
		if err == gorm.ErrRecordNotFound {
			return ErrNotFound
		}
		return err
	case model.HideTag:
		var row model.Tag
		err := db.Where("owner_id IS NULL").First(&row, itemID).Error
		if err == gorm.ErrRecordNotFound {
			return ErrNotFound
		}
		return err
	default:
		return ErrBadRequest
	}
}
