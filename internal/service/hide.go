package service

import (
	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// HideService 只影响单个用户的可见性，不改公开数据本身。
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
	if kind != model.HideCategory && kind != model.HideTag {
		return ErrBadRequest
	}
	return s.db.Where("user_id = ? AND kind = ? AND item_id = ?", userID, kind, itemID).
		Delete(&model.HiddenItem{}).Error
}

// SetAll updates one visibility group for the requesting user.
func (s *HideService) SetAll(userID uint, kind string, hide bool) error {
	var catalog any
	switch kind {
	case model.HideCategory:
		catalog = &model.Category{}
	case model.HideTag:
		catalog = &model.Tag{}
	default:
		return ErrBadRequest
	}

	if !hide {
		return s.db.Where("user_id = ? AND kind = ?", userID, kind).Delete(&model.HiddenItem{}).Error
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		var ids []uint
		if err := tx.Model(catalog).Where("owner_id IS NULL").Pluck("id", &ids).Error; err != nil {
			return err
		}
		if len(ids) == 0 {
			return nil
		}
		rows := make([]model.HiddenItem, len(ids))
		for i, id := range ids {
			rows[i] = model.HiddenItem{UserID: userID, Kind: kind, ItemID: id}
		}
		return tx.Clauses(clause.OnConflict{DoNothing: true}).CreateInBatches(&rows, 100).Error
	})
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
