package service

import (
	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

// deleteLinkDependents clears rows that reference links without database-level
// foreign keys. Models deleted through ON DELETE CASCADE are included as well so
// cleanup stays correct if a connection was opened with foreign keys disabled.
func deleteLinkDependents(tx *gorm.DB, linkIDs []uint) error {
	if len(linkIDs) == 0 {
		return nil
	}
	for _, row := range []any{
		&model.Favorite{},
		&model.LinkVisit{},
		&model.LinkNote{},
		&model.LinkParamMemory{},
		&model.LinkEnv{},
		&model.LinkParam{},
	} {
		if err := tx.Where("link_id IN ?", linkIDs).Delete(row).Error; err != nil {
			return err
		}
	}
	return nil
}

func deleteLinksWhere(tx *gorm.DB, query string, args ...any) error {
	var ids []uint
	if err := tx.Model(&model.Link{}).Where(query, args...).Pluck("id", &ids).Error; err != nil {
		return err
	}
	if len(ids) == 0 {
		return nil
	}
	if err := deleteLinkDependents(tx, ids); err != nil {
		return err
	}
	return tx.Where("id IN ?", ids).Delete(&model.Link{}).Error
}
