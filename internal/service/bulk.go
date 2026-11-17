package service

import (
	"errors"
	"fmt"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

const (
	BulkEnable  = "enable"
	BulkDisable = "disable"
	BulkMove    = "move"
	BulkDelete  = "delete"
)

type BulkLinkResult struct {
	Updated int `json:"updated"`
	Deleted int `json:"deleted"`
}

// Bulk 批量操作链接。ownerID 为空表示公开链接；否则只能操作这个用户自己的链接。
func (s *LinkService) Bulk(ownerID *uint, ids []uint, action string, categoryID *uint) (BulkLinkResult, error) {
	if err := uniqueIDs(ids); err != nil {
		return BulkLinkResult{}, err
	}
	switch action {
	case BulkEnable, BulkDisable, BulkDelete:
	case BulkMove:
		if categoryID == nil || *categoryID == 0 {
			return BulkLinkResult{}, ErrCategoryMissing
		}
	default:
		return BulkLinkResult{}, fmt.Errorf("%w: 不支持的批量操作", ErrBadRequest)
	}

	var result BulkLinkResult
	err := s.db.Transaction(func(tx *gorm.DB) error {
		q := tx.Where("id IN ?", ids)
		if ownerID == nil {
			q = q.Where("owner_id IS NULL")
		} else {
			q = q.Where("owner_id = ?", *ownerID)
		}
		var links []model.Link
		if err := q.Find(&links).Error; err != nil {
			return err
		}
		if len(links) != len(ids) {
			return ErrNotFound
		}

		switch action {
		case BulkEnable, BulkDisable:
			enabled := action == BulkEnable
			if err := tx.Model(&model.Link{}).Where("id IN ?", ids).UpdateColumn("enabled", enabled).Error; err != nil {
				return err
			}
			result.Updated = len(ids)
			return nil
		case BulkMove:
			if err := s.validateBulkCategory(tx, ownerID, *categoryID); err != nil {
				return err
			}
			sort, err := nextLinkSort(tx, *categoryID)
			if err != nil {
				return err
			}
			for _, linkID := range ids {
				if err := tx.Model(&model.Link{}).Where("id = ?", linkID).Updates(map[string]any{
					"category_id": *categoryID,
					"sort":        sort,
				}).Error; err != nil {
					return err
				}
				sort++
			}
			result.Updated = len(ids)
			return nil
		case BulkDelete:
			if err := deleteLinkDependents(tx, ids); err != nil {
				return err
			}
			if err := tx.Where("id IN ?", ids).Delete(&model.Link{}).Error; err != nil {
				return err
			}
			result.Deleted = len(ids)
			return nil
		default:
			return errors.New("unreachable bulk action")
		}
	})
	return result, err
}

func (s *LinkService) validateBulkCategory(tx *gorm.DB, ownerID *uint, categoryID uint) error {
	var category model.Category
	err := tx.First(&category, categoryID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ErrCategoryMissing
	}
	if err != nil {
		return err
	}
	if category.OwnerID == nil {
		return nil
	}
	if ownerID == nil || *category.OwnerID != *ownerID {
		return ErrCategoryMissing
	}
	return nil
}
