package service

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"unicode/utf8"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// LinkService 管书签。排序在各自的分类内部独立计算。
type LinkService struct {
	db *gorm.DB
}

func NewLinkService(db *gorm.DB) *LinkService {
	return &LinkService{db: db}
}

type LinkInput struct {
	CategoryID  uint
	Name        string
	URL         string
	Label       *string
	Description string
	PublicNote  string
	Icon        string
	Enabled     *bool
	Envs        []EnvInput
	Params      []ParamInput
}

type LinkPatch struct {
	CategoryID  *uint
	Name        *string
	URL         *string
	Label       *string
	Description *string
	PublicNote  *string
	Icon        *string
	Enabled     *bool
	Envs        *[]EnvInput
	Params      *[]ParamInput
}

// List 返回管理端链接。categoryID 为 0 表示全部分类。
func (s *LinkService) List(categoryID uint) ([]model.LinkDTO, error) {
	q := s.db.Where("owner_id IS NULL").Preload("Category").Preload("Envs", orderShape).Preload("Params", orderShape).Order("sort asc, id asc")
	if categoryID > 0 {
		q = q.Where("category_id = ?", categoryID)
	}
	var links []model.Link
	if err := q.Find(&links).Error; err != nil {
		return nil, err
	}
	out := make([]model.LinkDTO, 0, len(links))
	for _, link := range links {
		out = append(out, toLinkDTO(link))
	}
	return out, nil
}

func (s *LinkService) Create(in LinkInput) (model.LinkDTO, error) {
	return s.create(in, nil)
}

func (s *LinkService) create(in LinkInput, ownerID *uint) (model.LinkDTO, error) {
	link, cat, err := s.normalizeNew(in, ownerID)
	if err != nil {
		return model.LinkDTO{}, err
	}
	defaultURL, storedEnvs, storedParams, err := prepareShape(in.URL, in.Envs, in.Params)
	if err != nil {
		return model.LinkDTO{}, err
	}
	sort, err := nextLinkSort(s.db, link.CategoryID)
	if err != nil {
		return model.LinkDTO{}, err
	}
	label, err := cleanLinkLabel(in.Label)
	if err != nil {
		return model.LinkDTO{}, err
	}
	if label == nil && len(in.Envs) == 0 {
		empty := ""
		label = &empty
	}
	link.Label = label
	link.URL = defaultURL
	link.Sort = sort
	link.PublicNote = strings.TrimSpace(in.PublicNote)
	if err := s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Select("CategoryID", "Name", "URL", "Label", "Description", "PublicNote", "Icon", "Sort", "Enabled", "OwnerID").Create(&link).Error; err != nil {
			return err
		}
		return replaceShape(tx, link.ID, storedEnvs, storedParams)
	}); err != nil {
		return model.LinkDTO{}, err
	}
	link.Category = cat
	return s.reloadPublic(link.ID)
}

func (s *LinkService) Update(id uint, patch LinkPatch) (model.LinkDTO, error) {
	var link model.Link
	err := s.db.Where("owner_id IS NULL").First(&link, id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return model.LinkDTO{}, ErrNotFound
	}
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
		var cat model.Category
		err := s.db.First(&cat, *patch.CategoryID).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return model.LinkDTO{}, ErrCategoryMissing
		}
		if err != nil {
			return model.LinkDTO{}, err
		}
		if cat.OwnerID != nil {
			return model.LinkDTO{}, ErrCategoryMissing
		}
		sort, err := nextLinkSort(s.db, cat.ID)
		if err != nil {
			return model.LinkDTO{}, err
		}
		updates["category_id"] = cat.ID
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

func (s *LinkService) Delete(id uint) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		var link model.Link
		err := tx.Where("owner_id IS NULL").First(&link, id).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		if err != nil {
			return err
		}
		if err := deleteLinkDependents(tx, []uint{link.ID}); err != nil {
			return err
		}
		return tx.Delete(&link).Error
	})
}

// Reorder 重写这些链接的 sort。前端一次只提交同一个分类里的 id。
func (s *LinkService) Reorder(ids []uint) error {
	if err := uniqueIDs(ids); err != nil {
		return err
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		var count int64
		if err := tx.Model(&model.Link{}).Where("owner_id IS NULL AND id IN ?", ids).Count(&count).Error; err != nil {
			return err
		}
		if count != int64(len(ids)) {
			return ErrNotFound
		}
		var categories []uint
		if err := tx.Model(&model.Link{}).
			Where("owner_id IS NULL AND id IN ?", ids).
			Distinct("category_id").
			Pluck("category_id", &categories).Error; err != nil {
			return err
		}
		if len(categories) != 1 {
			return ErrBadRequest
		}
		for i, id := range ids {
			if err := tx.Model(&model.Link{}).Where("id = ?", id).UpdateColumn("sort", i).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

// ReorderOwned 只重排这个用户自己的链接。
func (s *LinkService) ReorderOwned(userID uint, ids []uint) error {
	if err := uniqueIDs(ids); err != nil {
		return err
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		var count int64
		if err := tx.Model(&model.Link{}).Where("owner_id = ? AND id IN ?", userID, ids).Count(&count).Error; err != nil {
			return err
		}
		if count != int64(len(ids)) {
			return ErrNotFound
		}
		var categories []uint
		if err := tx.Model(&model.Link{}).
			Where("owner_id = ? AND id IN ?", userID, ids).
			Distinct("category_id").
			Pluck("category_id", &categories).Error; err != nil {
			return err
		}
		if len(categories) != 1 {
			return ErrBadRequest
		}
		for i, id := range ids {
			if err := tx.Model(&model.Link{}).Where("id = ?", id).UpdateColumn("sort", i).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (s *LinkService) normalizeNew(in LinkInput, ownerID *uint) (model.Link, model.Category, error) {
	name, err := cleanName(in.Name, 128)
	if err != nil {
		return model.Link{}, model.Category{}, err
	}
	rawURL, err := normalizeTemplate(in.URL)
	if err != nil {
		return model.Link{}, model.Category{}, err
	}
	desc := strings.TrimSpace(in.Description)
	if utf8.RuneCountInString(desc) > 512 {
		return model.Link{}, model.Category{}, ErrBadRequest
	}
	icon, err := cleanIcon(in.Icon, iconMax)
	if err != nil {
		return model.Link{}, model.Category{}, err
	}
	if in.CategoryID == 0 {
		return model.Link{}, model.Category{}, ErrCategoryMissing
	}
	var cat model.Category
	err = s.db.First(&cat, in.CategoryID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return model.Link{}, model.Category{}, ErrCategoryMissing
	}
	if err != nil {
		return model.Link{}, model.Category{}, err
	}
	if cat.OwnerID != nil && (ownerID == nil || *cat.OwnerID != *ownerID) {
		return model.Link{}, model.Category{}, ErrCategoryMissing
	}
	enabled := true
	if in.Enabled != nil {
		enabled = *in.Enabled
	}
	return model.Link{
		CategoryID:  cat.ID,
		Name:        name,
		URL:         rawURL,
		Description: desc,
		Icon:        icon,
		Enabled:     enabled,
		OwnerID:     ownerID,
	}, cat, nil
}

func orderShape(db *gorm.DB) *gorm.DB {
	return db.Order("sort asc, id asc")
}

func (s *LinkService) currentEnvs(id uint) ([]EnvInput, error) {
	var rows []model.LinkEnv
	if err := s.db.Where("link_id = ?", id).Order("sort asc, id asc").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]EnvInput, 0, len(rows))
	for _, row := range rows {
		out = append(out, EnvInput{Name: row.Name, URL: row.URL, Color: row.Color, IsDefault: row.IsDefault})
	}
	return out, nil
}

func (s *LinkService) currentParams(id uint) ([]ParamInput, error) {
	var rows []model.LinkParam
	if err := s.db.Where("link_id = ?", id).Order("sort asc, id asc").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]ParamInput, 0, len(rows))
	for _, row := range rows {
		var options []string
		_ = json.Unmarshal([]byte(row.Options), &options)
		out = append(out, ParamInput{
			Key: row.Key, Label: row.Label, Default: row.DefaultValue,
			Type: row.Type, Options: options, Required: row.Required,
		})
	}
	return out, nil
}

func (s *LinkService) mergedShape(link model.Link, patch LinkPatch) (string, []model.LinkEnv, []model.LinkParam, bool, error) {
	if patch.Envs == nil && patch.Params == nil && patch.URL == nil {
		return "", nil, nil, false, nil
	}
	envs, err := s.currentEnvs(link.ID)
	if err != nil {
		return "", nil, nil, false, err
	}
	params, err := s.currentParams(link.ID)
	if err != nil {
		return "", nil, nil, false, err
	}
	if patch.Envs != nil {
		envs = *patch.Envs
	}
	if patch.Params != nil {
		params = *patch.Params
	}
	base := link.URL
	if patch.URL != nil {
		base = *patch.URL
		if patch.Envs == nil {
			replaced := false
			for i := range envs {
				if envs[i].IsDefault {
					envs[i].URL = *patch.URL
					replaced = true
					break
				}
			}
			if !replaced && len(envs) > 0 {
				envs[0].URL = *patch.URL
			}
		}
	}
	defaultURL, storedEnvs, storedParams, err := prepareShape(base, envs, params)
	return defaultURL, storedEnvs, storedParams, true, err
}

func (s *LinkService) reloadPublic(id uint) (model.LinkDTO, error) {
	var link model.Link
	err := s.db.Preload("Category").Preload("Envs", orderShape).Preload("Params", orderShape).First(&link, id).Error
	if err != nil {
		return model.LinkDTO{}, err
	}
	return toLinkDTO(link), nil
}

func toLinkDTO(link model.Link) model.LinkDTO {
	label, labelColor := linkLabel(link)
	return model.LinkDTO{
		ID:           link.ID,
		CategoryID:   link.CategoryID,
		CategoryName: link.Category.Name,
		Name:         link.Name,
		URL:          link.URL,
		Label:        label,
		LabelColor:   labelColor,
		Description:  link.Description,
		PublicNote:   link.PublicNote,
		Icon:         link.Icon,
		Envs:         envDTOs(link.Envs),
		Params:       paramDTOs(link.Params),
		Sort:         link.Sort,
		Enabled:      link.Enabled,
		OwnerID:      link.OwnerID,
		CreatedAt:    link.CreatedAt,
		UpdatedAt:    link.UpdatedAt,
	}
}

func cleanLinkLabel(raw *string) (*string, error) {
	if raw == nil {
		return nil, nil
	}
	label := strings.TrimSpace(*raw)
	if utf8.RuneCountInString(label) > 32 {
		return nil, fmt.Errorf("%w: 标识最多 32 个字", ErrBadRequest)
	}
	return &label, nil
}

// 历史环境仍随备份保留。只借用旧主地址的名称和颜色，绝不拿标识选地址。
func linkLabel(link model.Link) (string, string) {
	var legacy model.LinkEnv
	if len(link.Envs) > 0 {
		legacy = link.Envs[0]
		for _, env := range link.Envs {
			if env.IsDefault {
				legacy = env
				break
			}
		}
	}
	if link.Label != nil {
		if *link.Label != "" && *link.Label == legacy.Name {
			return *link.Label, legacy.Color
		}
		return *link.Label, ""
	}
	// 以前系统会自动补一行蓝色「正式」。这种占位值不应显示为用户标识。
	if legacy.Name == "" || (len(link.Envs) == 1 && legacy.Name == "正式" && legacy.Color == "#2563eb") {
		return "", ""
	}
	return legacy.Name, legacy.Color
}

func nextLinkSort(db *gorm.DB, categoryID uint) (int, error) {
	return nextSort(db, &model.Link{}, "category_id = ?", categoryID)
}

// nextSort 取当前最大 sort + 1。没有任何行时从 0 开始。
func nextSort(db *gorm.DB, modelRef any, query string, args ...any) (int, error) {
	var maxSort *int
	err := db.Model(modelRef).Where(query, args...).Select("MAX(sort)").Scan(&maxSort).Error
	if err != nil {
		return 0, err
	}
	if maxSort == nil {
		return 0, nil
	}
	return *maxSort + 1, nil
}

// ListFavoriteIDs 返回这个用户收藏的链接 id，新的在前。
func (s *LinkService) ListFavoriteIDs(userID uint) ([]uint, error) {
	var rows []model.Favorite
	if err := s.db.Where("user_id = ?", userID).Order("created_at desc").Find(&rows).Error; err != nil {
		return nil, err
	}
	ids := make([]uint, 0, len(rows))
	for _, row := range rows {
		ids = append(ids, row.LinkID)
	}
	return ids, nil
}

// AddFavorite 只能收藏自己看得到的链接：公开的，或自己的。
func (s *LinkService) AddFavorite(userID, linkID uint) error {
	var link model.Link
	err := s.db.First(&link, linkID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if link.OwnerID != nil && *link.OwnerID != userID {
		return ErrNotFound
	}
	row := model.Favorite{UserID: userID, LinkID: linkID}
	return s.db.Clauses(clause.OnConflict{DoNothing: true}).Create(&row).Error
}

func (s *LinkService) RemoveFavorite(userID, linkID uint) error {
	return s.db.Where("user_id = ? AND link_id = ?", userID, linkID).Delete(&model.Favorite{}).Error
}

func normalizeURL(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" || utf8.RuneCountInString(raw) > 2048 {
		return "", ErrInvalidURL
	}
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") {
		return "", ErrInvalidURL
	}
	return raw, nil
}
