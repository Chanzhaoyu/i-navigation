package service

import (
	"errors"
	"strings"
	"unicode/utf8"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

// 下面这些方法给普通用户改「自己的」分类和链接。
// 公开数据（owner_id 为空）一律 ErrForbidden，不能只靠前端把按钮藏起来。

func (s *CategoryService) ListOwned(userID uint) ([]model.CategoryDTO, error) {
	var cats []model.Category
	if err := s.db.Where("owner_id = ?", userID).Order("sort asc, id asc").Find(&cats).Error; err != nil {
		return nil, err
	}
	counts, err := s.linkCountsFor(&userID)
	if err != nil {
		return nil, err
	}
	out := make([]model.CategoryDTO, 0, len(cats))
	for _, cat := range cats {
		out = append(out, toCategoryDTO(cat, counts[cat.ID]))
	}
	return out, nil
}

func (s *CategoryService) CreateOwned(userID uint, in CategoryInput) (model.CategoryDTO, error) {
	name, err := cleanName(in.Name, 64)
	if err != nil {
		return model.CategoryDTO{}, err
	}
	icon, err := cleanIcon(in.Icon, iconMax)
	if err != nil {
		return model.CategoryDTO{}, err
	}
	enabled := true
	if in.Enabled != nil {
		enabled = *in.Enabled
	}
	sort, err := nextSort(s.db, &model.Category{}, "owner_id = ?", userID)
	if err != nil {
		return model.CategoryDTO{}, err
	}
	cat := model.Category{Name: name, Icon: icon, Sort: sort, Enabled: enabled, OwnerID: &userID}
	if err := s.db.Select("Name", "Icon", "Sort", "Enabled", "OwnerID").Create(&cat).Error; err != nil {
		return model.CategoryDTO{}, err
	}
	return toCategoryDTO(cat, 0), nil
}

func (s *CategoryService) UpdateOwned(userID, id uint, patch CategoryPatch) (model.CategoryDTO, error) {
	cat, err := s.ownedCategory(userID, id)
	if err != nil {
		return model.CategoryDTO{}, err
	}
	updates := map[string]any{}
	if patch.Name != nil {
		name, err := cleanName(*patch.Name, 64)
		if err != nil {
			return model.CategoryDTO{}, err
		}
		updates["name"] = name
	}
	if patch.Icon != nil {
		icon, err := cleanIcon(*patch.Icon, iconMax)
		if err != nil {
			return model.CategoryDTO{}, err
		}
		updates["icon"] = icon
	}
	if patch.Enabled != nil {
		updates["enabled"] = *patch.Enabled
	}
	if len(updates) > 0 {
		if err := s.db.Model(&cat).Updates(updates).Error; err != nil {
			return model.CategoryDTO{}, err
		}
	}
	cat, err = s.ownedCategory(userID, id)
	if err != nil {
		return model.CategoryDTO{}, err
	}
	var count int64
	if err := s.db.Model(&model.Link{}).Where("category_id = ? AND owner_id = ?", id, userID).Count(&count).Error; err != nil {
		return model.CategoryDTO{}, err
	}
	return toCategoryDTO(cat, count), nil
}

func (s *CategoryService) DeleteOwned(userID, id uint) error {
	cat, err := s.ownedCategory(userID, id)
	if err != nil {
		return err
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		var count int64
		if err := tx.Model(&model.Link{}).
			Where("category_id = ? AND (owner_id IS NULL OR owner_id <> ?)", id, userID).
			Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			return ErrCategoryNotEmpty
		}
		if err := deleteLinksWhere(tx, "category_id = ? AND owner_id = ?", id, userID); err != nil {
			return err
		}
		return tx.Delete(&cat).Error
	})
}

func (s *CategoryService) ownedCategory(userID, id uint) (model.Category, error) {
	var cat model.Category
	err := s.db.First(&cat, id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return model.Category{}, ErrNotFound
	}
	if err != nil {
		return model.Category{}, err
	}
	if cat.OwnerID == nil {
		return model.Category{}, ErrForbidden
	}
	if *cat.OwnerID != userID {
		return model.Category{}, ErrNotFound
	}
	return cat, nil
}

func (s *LinkService) ListOwned(userID uint) ([]model.LinkDTO, error) {
	var links []model.Link
	err := s.db.Where("owner_id = ?", userID).Preload("Category").Preload("Envs", orderShape).Preload("Params", orderShape).Order("sort asc, id asc").Find(&links).Error
	if err != nil {
		return nil, err
	}
	out := make([]model.LinkDTO, 0, len(links))
	for _, link := range links {
		out = append(out, toLinkDTO(link))
	}
	return out, nil
}

func (s *LinkService) CreateOwned(userID uint, in LinkInput) (model.LinkDTO, error) {
	return s.create(in, &userID)
}

func (s *LinkService) UpdateOwned(userID, id uint, patch LinkPatch) (model.LinkDTO, error) {
	link, err := s.ownedLink(userID, id)
	if err != nil {
		return model.LinkDTO{}, err
	}
	updates := map[string]any{}
	if patch.Name != nil {
		name, err := cleanName(*patch.Name, 128)
		if err != nil {
			return model.LinkDTO{}, err
		}
		updates["name"] = name
	}
	if patch.URL != nil {
		raw, err := normalizeTemplate(*patch.URL)
		if err != nil {
			return model.LinkDTO{}, err
		}
		updates["url"] = raw
	}
	if patch.Label != nil {
		label, err := cleanLinkLabel(patch.Label)
		if err != nil {
			return model.LinkDTO{}, err
		}
		updates["label"] = *label
	}
	if patch.PublicNote != nil {
		note := strings.TrimSpace(*patch.PublicNote)
		if len([]rune(note)) > 4000 {
			return model.LinkDTO{}, ErrBadRequest
		}
		updates["public_note"] = note
	}
	if patch.Description != nil {
		desc := strings.TrimSpace(*patch.Description)
		if utf8.RuneCountInString(desc) > 512 {
			return model.LinkDTO{}, ErrBadRequest
		}
		updates["description"] = desc
	}
	if patch.Icon != nil {
		icon, err := cleanIcon(*patch.Icon, iconMax)
		if err != nil {
			return model.LinkDTO{}, err
		}
		updates["icon"] = icon
	}
	if patch.Enabled != nil {
		updates["enabled"] = *patch.Enabled
	}
	if patch.CategoryID != nil && *patch.CategoryID != link.CategoryID {
		if err := s.categoryVisible(userID, *patch.CategoryID); err != nil {
			return model.LinkDTO{}, err
		}
		sort, err := nextLinkSort(s.db, *patch.CategoryID)
		if err != nil {
			return model.LinkDTO{}, err
		}
		updates["category_id"] = *patch.CategoryID
		updates["sort"] = sort
	}
	shapeURL, storedEnvs, storedParams, shapeChanged, err := s.mergedShape(link, patch)
	if err != nil {
		return model.LinkDTO{}, err
	}
	if shapeChanged {
		updates["url"] = shapeURL
	}
	if err := s.db.Transaction(func(tx *gorm.DB) error {
		if len(updates) > 0 {
			if err := tx.Model(&link).Updates(updates).Error; err != nil {
				return err
			}
		}
		if shapeChanged {
			return replaceShape(tx, link.ID, storedEnvs, storedParams)
		}
		return nil
	}); err != nil {
		return model.LinkDTO{}, err
	}
	return s.reloadPublic(id)
}

func (s *LinkService) DeleteOwned(userID, id uint) error {
	link, err := s.ownedLink(userID, id)
	if err != nil {
		return err
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := deleteLinkDependents(tx, []uint{link.ID}); err != nil {
			return err
		}
		return tx.Delete(&link).Error
	})
}

func (s *LinkService) ownedLink(userID, id uint) (model.Link, error) {
	var link model.Link
	err := s.db.First(&link, id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return model.Link{}, ErrNotFound
	}
	if err != nil {
		return model.Link{}, err
	}
	if link.OwnerID == nil {
		return model.Link{}, ErrForbidden
	}
	if *link.OwnerID != userID {
		return model.Link{}, ErrNotFound
	}
	return link, nil
}

func (s *LinkService) categoryVisible(userID, categoryID uint) error {
	var cat model.Category
	err := s.db.First(&cat, categoryID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ErrCategoryMissing
	}
	if err != nil {
		return err
	}
	if cat.OwnerID == nil || *cat.OwnerID == userID {
		return nil
	}
	return ErrCategoryMissing
}
