package service

import (
	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

// 清理引用链接的关联表。这里是显式删除，不依赖数据库外键；
// 即使连接关闭了外键约束，ON DELETE CASCADE 的表也一并处理。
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
