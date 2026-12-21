package service

import (
	"errors"
	"strings"
	"unicode/utf8"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

type CategoryService struct {
	db *gorm.DB
}

func NewCategoryService(db *gorm.DB) *CategoryService {
	return &CategoryService{db: db}
}

// CategoryInput 是服务层的创建参数；JSON 解析留在 handler，service 不依赖 gin。
type CategoryInput struct {
	Name string
	Icon string
	// *bool 用于区分「没传 enabled」和「传了 false」。
	Enabled *bool
}

type CategoryPatch struct {
	Name    *string
	Icon    *string
	Enabled *bool
}

func (s *CategoryService) List() ([]model.CategoryDTO, error) {
	var cats []model.Category
	if err := s.db.Where("owner_id IS NULL").Order("sort asc, id asc").Find(&cats).Error; err != nil {
		return nil, err
	}
	counts, err := s.linkCounts()
	if err != nil {
		return nil, err
	}
	// 用空切片而非 nil：encoding/json 会把 nil 切片编成 null。
	out := make([]model.CategoryDTO, 0, len(cats))
	for _, cat := range cats {
		out = append(out, toCategoryDTO(cat, counts[cat.ID]))
	}
	return out, nil
}

// ListVisible 给首页用：viewerID 为空时只返回公开数据；登录用户额外看到自己的数据，并去掉其隐藏的公开分类。
func (s *CategoryService) ListVisible(viewerID *uint) ([]model.NavCategory, error) {
	hidden, err := s.hiddenIDs(viewerID, model.HideCategory)
	if err != nil {
		return nil, err
	}
	q := s.db.Where("enabled = ?", true)
	if viewerID == nil {
		q = q.Where("owner_id IS NULL")
	} else {
		q = q.Where("owner_id IS NULL OR owner_id = ?", *viewerID)
		if len(hidden) > 0 {
			// 只藏公开分类。自己的分类不在 hidden 里。
			q = q.Where("NOT (owner_id IS NULL AND id IN ?)", hidden)
		}
	}
	var cats []model.Category
	err = q.Order("sort asc, id asc").
		// Preload 回调里的 db 是关联查询自己的会话，不是外层那个。
		Preload("Links", func(db *gorm.DB) *gorm.DB {
			linkQ := db.Where("enabled = ?", true)
			if viewerID == nil {
				linkQ = linkQ.Where("owner_id IS NULL")
			} else {
				linkQ = linkQ.Where("owner_id IS NULL OR owner_id = ?", *viewerID)
			}
			return linkQ.Order("sort asc, id asc")
		}).
		Preload("Links.Envs", func(db *gorm.DB) *gorm.DB { return db.Order("sort asc, id asc") }).
		Preload("Links.Params", func(db *gorm.DB) *gorm.DB { return db.Order("sort asc, id asc") }).
		Find(&cats).Error
	if err != nil {
		return nil, err
	}

	out := make([]model.NavCategory, 0, len(cats))
	for _, cat := range cats {
		links := make([]model.NavLink, 0, len(cat.Links))
		for _, link := range cat.Links {
			label, labelColor := linkLabel(link)
			links = append(links, model.NavLink{
				ID:          link.ID,
				Name:        link.Name,
				URL:         link.URL,
				Label:       label,
				LabelColor:  labelColor,
				Description: link.Description,
				PublicNote:  link.PublicNote,
				Icon:        link.Icon,
				Sort:        link.Sort,
				OwnerID:     link.OwnerID,
				Envs:        envDTOs(link.Envs),
				Params:      paramDTOs(link.Params),
				ParamValues: map[string]string{},
			})
		}
		out = append(out, model.NavCategory{
			ID:      cat.ID,
			Name:    cat.Name,
			Icon:    cat.Icon,
			Sort:    cat.Sort,
			OwnerID: cat.OwnerID,
			Links:   links,
		})
	}
	if viewerID != nil {
		if err := attachPersonal(s.db, *viewerID, out); err != nil {
			return nil, err
		}
	}
	return out, nil
}

func (s *CategoryService) Create(in CategoryInput) (model.CategoryDTO, error) {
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

	sort, err := nextSort(s.db, &model.Category{}, "owner_id IS NULL")
	if err != nil {
		return model.CategoryDTO{}, err
	}
	cat := model.Category{
		Name:    name,
		Icon:    icon,
		Sort:    sort,
		Enabled: enabled,
	}
	// 显式 Select 这些列，确保 enabled=false 和 sort=0 不会被省略。
	if err := s.db.Select("Name", "Icon", "Sort", "Enabled").Create(&cat).Error; err != nil {
		return model.CategoryDTO{}, err
	}
	return toCategoryDTO(cat, 0), nil
}

func (s *CategoryService) Update(id uint, patch CategoryPatch) (model.CategoryDTO, error) {
	var cat model.Category
	err := s.db.Where("owner_id IS NULL").First(&cat, id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return model.CategoryDTO{}, ErrNotFound
	}
	if err != nil {
		return model.CategoryDTO{}, err
	}

	// 用 map 更新：GORM 的 Updates(struct) 会跳过零值，enabled=false 会被丢掉。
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
	if err := s.db.First(&cat, id).Error; err != nil {
		return model.CategoryDTO{}, err
	}
	var count int64
	if err := s.db.Model(&model.Link{}).Where("category_id = ? AND owner_id IS NULL", id).Count(&count).Error; err != nil {
		return model.CategoryDTO{}, err
	}
	return toCategoryDTO(cat, count), nil
}

// 只删除公开分类和其中的公开链接；个人链接可能挂在公开分类下，不能随管理员删分类被悄悄删掉。
func (s *CategoryService) Delete(id uint) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		var cat model.Category
		err := tx.Where("owner_id IS NULL").First(&cat, id).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		if err != nil {
			return err
		}
		var personal int64
		if err := tx.Model(&model.Link{}).
			Where("category_id = ? AND owner_id IS NOT NULL", id).
			Count(&personal).Error; err != nil {
			return err
		}
		if personal > 0 {
			return ErrCategoryNotEmpty
		}
		if err := deleteLinksWhere(tx, "category_id = ? AND owner_id IS NULL", id); err != nil {
			return err
		}
		if err := tx.Where("kind = ? AND item_id = ?", model.HideCategory, id).Delete(&model.HiddenItem{}).Error; err != nil {
			return err
		}
		return tx.Delete(&cat).Error
	})
}

// 拖拽结束后前端提交整列 id，从 0 开始按顺序重写 sort。
func (s *CategoryService) Reorder(ids []uint) error {
	if err := uniqueIDs(ids); err != nil {
		return err
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		var count int64
		// IN ? 会展开为占位符，不要自行拼接 SQL。
		if err := tx.Model(&model.Category{}).Where("owner_id IS NULL AND id IN ?", ids).Count(&count).Error; err != nil {
			return err
		}
		if count != int64(len(ids)) {
			return ErrNotFound
		}
		for i, id := range ids {
			// UpdateColumn 会写入 0。普通 Updates(struct) 会把 0 当成空值跳过，排序第一项就会丢。
			if err := tx.Model(&model.Category{}).Where("id = ?", id).UpdateColumn("sort", i).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

// 只重排该用户自己的分类，公开分类不在这份 id 里。
func (s *CategoryService) ReorderOwned(userID uint, ids []uint) error {
	if err := uniqueIDs(ids); err != nil {
		return err
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		var count int64
		if err := tx.Model(&model.Category{}).Where("owner_id = ? AND id IN ?", userID, ids).Count(&count).Error; err != nil {
			return err
		}
		if count != int64(len(ids)) {
			return ErrNotFound
		}
		for i, id := range ids {
			if err := tx.Model(&model.Category{}).Where("id = ?", id).UpdateColumn("sort", i).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (s *CategoryService) linkCounts() (map[uint]int64, error) {
	return s.linkCountsFor(nil)
}

func (s *CategoryService) linkCountsFor(ownerID *uint) (map[uint]int64, error) {
	type row struct {
		CategoryID uint
		Cnt        int64
	}
	var rows []row
	q := s.db.Model(&model.Link{})
	if ownerID == nil {
		q = q.Where("owner_id IS NULL")
	} else {
		q = q.Where("owner_id = ?", *ownerID)
	}
	err := q.Select("category_id, COUNT(*) as cnt").Group("category_id").Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make(map[uint]int64, len(rows))
	for _, row := range rows {
		out[row.CategoryID] = row.Cnt
	}
	return out, nil
}

func toCategoryDTO(cat model.Category, count int64) model.CategoryDTO {
	return model.CategoryDTO{
		ID:        cat.ID,
		Name:      cat.Name,
		Icon:      cat.Icon,
		Sort:      cat.Sort,
		Enabled:   cat.Enabled,
		OwnerID:   cat.OwnerID,
		LinkCount: count,
		CreatedAt: cat.CreatedAt,
		UpdatedAt: cat.UpdatedAt,
	}
}

func cleanName(raw string, max int) (string, error) {
	name := strings.TrimSpace(raw)
	if name == "" || utf8.RuneCountInString(name) > max {
		return "", ErrBadRequest
	}
	return name, nil
}

// iconMax 给 lucide:、emoji:、favicon、url: 和压缩后的 data URL 留位置。
const iconMax = 100000

func cleanIcon(raw string, max int) (string, error) {
	icon := strings.TrimSpace(raw)
	// 用 RuneCount 限制字符数；len(string) 是字节数，中文会提前超限。
	if utf8.RuneCountInString(icon) > max {
		return "", ErrBadRequest
	}
	return icon, nil
}

func uniqueIDs(ids []uint) error {
	if len(ids) == 0 {
		return ErrBadRequest
	}
	seen := make(map[uint]struct{}, len(ids))
	for _, id := range ids {
		if id == 0 {
			return ErrBadRequest
		}
		if _, ok := seen[id]; ok {
			return ErrBadRequest
		}
		seen[id] = struct{}{}
	}
	return nil
}
