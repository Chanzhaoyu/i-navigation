package service

import (
	"github.com/redon-chen/navigation/internal/model"
	"gorm.io/gorm"
)

// TagService 管顶栏短链接。公开和私人的查询规则与分类相同。
type TagService struct {
	db *gorm.DB
}

func NewTagService(db *gorm.DB) *TagService {
	return &TagService{db: db}
}

type TagInput struct {
	Name    string
	URL     string
	Icon    string
	Enabled *bool
	OwnerID *uint
}

func (s *TagService) ListPublic() ([]model.Tag, error) {
	return s.list(nil)
}

func (s *TagService) ListVisible(viewerID *uint) ([]model.Tag, error) {
	return s.list(viewerID)
}

func (s *TagService) list(viewerID *uint) ([]model.Tag, error) {
	q := s.db.Where("enabled = ?", true).Order("sort asc, id asc")
	if viewerID == nil {
		q = q.Where("owner_id IS NULL")
	} else {
		hidden, err := (&CategoryService{db: s.db}).hiddenIDs(viewerID, model.HideTag)
		if err != nil {
			return nil, err
		}
		q = q.Where("owner_id IS NULL OR owner_id = ?", *viewerID)
		if len(hidden) > 0 {
			q = q.Where("NOT (owner_id IS NULL AND id IN ?)", hidden)
		}
	}
	var tags []model.Tag
	if err := q.Find(&tags).Error; err != nil {
		return nil, err
	}
	if tags == nil {
		tags = []model.Tag{}
	}
	return tags, nil
}

func (s *TagService) ListManaged(ownerID *uint) ([]model.Tag, error) {
	q := s.db.Order("sort asc, id asc")
	if ownerID == nil {
		q = q.Where("owner_id IS NULL")
	} else {
		q = q.Where("owner_id = ?", *ownerID)
	}
	var tags []model.Tag
	if err := q.Find(&tags).Error; err != nil {
		return nil, err
	}
	if tags == nil {
		tags = []model.Tag{}
	}
	return tags, nil
}

func (s *TagService) Create(in TagInput) (model.Tag, error) {
	name, err := cleanName(in.Name, 32)
	if err != nil {
		return model.Tag{}, err
	}
	rawURL, err := normalizeURL(in.URL)
	if err != nil {
		return model.Tag{}, err
	}
	enabled := true
	if in.Enabled != nil {
		enabled = *in.Enabled
	}
	icon, err := cleanIcon(in.Icon, iconMax)
	if err != nil {
		return model.Tag{}, err
	}
	if icon == "" {
		icon = "favicon"
	}
	clause := "owner_id IS NULL"
	var args []any
	if in.OwnerID != nil {
		clause = "owner_id = ?"
		args = []any{*in.OwnerID}
	}
	sort, err := nextSort(s.db, &model.Tag{}, clause, args...)
	if err != nil {
		return model.Tag{}, err
	}
	tag := model.Tag{Name: name, URL: rawURL, Icon: icon, Sort: sort, Enabled: enabled, OwnerID: in.OwnerID}
	if err := s.db.Select("Name", "URL", "Icon", "Sort", "Enabled", "OwnerID").Create(&tag).Error; err != nil {
		return model.Tag{}, err
	}
	return tag, nil
}

func (s *TagService) Update(id uint, ownerID *uint, name, rawURL, icon *string, enabled *bool) (model.Tag, error) {
	tag, err := s.load(id, ownerID)
	if err != nil {
		return model.Tag{}, err
	}
	updates := map[string]any{}
	if name != nil {
		cleaned, err := cleanName(*name, 32)
		if err != nil {
			return model.Tag{}, err
		}
		updates["name"] = cleaned
	}
	if rawURL != nil {
		parsed, err := normalizeURL(*rawURL)
		if err != nil {
			return model.Tag{}, err
		}
		updates["url"] = parsed
	}
	if icon != nil {
		cleaned, err := cleanIcon(*icon, iconMax)
		if err != nil {
			return model.Tag{}, err
		}
		if cleaned == "" {
			cleaned = "favicon"
		}
		updates["icon"] = cleaned
	}
	if enabled != nil {
		updates["enabled"] = *enabled
	}
	if len(updates) > 0 {
		if err := s.db.Model(&tag).Updates(updates).Error; err != nil {
			return model.Tag{}, err
		}
	}
	return s.load(id, ownerID)
}

func (s *TagService) Delete(id uint, ownerID *uint) error {
	tag, err := s.load(id, ownerID)
	if err != nil {
		return err
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("kind = ? AND item_id = ?", model.HideTag, id).Delete(&model.HiddenItem{}).Error; err != nil {
			return err
		}
		return tx.Delete(&tag).Error
	})
}

func (s *TagService) Reorder(ids []uint, ownerID *uint) error {
	if err := uniqueIDs(ids); err != nil {
		return err
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		q := tx.Model(&model.Tag{}).Where("id IN ?", ids)
		if ownerID == nil {
			q = q.Where("owner_id IS NULL")
		} else {
			q = q.Where("owner_id = ?", *ownerID)
		}
		var count int64
		if err := q.Count(&count).Error; err != nil {
			return err
		}
		if count != int64(len(ids)) {
			return ErrNotFound
		}
		for i, id := range ids {
			if err := tx.Model(&model.Tag{}).Where("id = ?", id).UpdateColumn("sort", i).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (s *TagService) load(id uint, ownerID *uint) (model.Tag, error) {
	var tag model.Tag
	err := s.db.First(&tag, id).Error
	if err == gorm.ErrRecordNotFound {
		return model.Tag{}, ErrNotFound
	}
	if err != nil {
		return model.Tag{}, err
	}
	if tag.OwnerID == nil {
		if ownerID != nil {
			return model.Tag{}, ErrForbidden
		}
		return tag, nil
	}
	if ownerID == nil || *tag.OwnerID != *ownerID {
		return model.Tag{}, ErrNotFound
	}
	return tag, nil
}
