package service

import (
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

type ChangelogService struct {
	db *gorm.DB
}

type ChangelogInput struct {
	Version   string
	Title     string
	Summary   string
	Body      string
	ReleaseAt string
}

type ChangelogPatch struct {
	Version   *string
	Title     *string
	Summary   *string
	Body      *string
	ReleaseAt *string
}

func NewChangelogService(db *gorm.DB) *ChangelogService {
	return &ChangelogService{db: db}
}

func (s *ChangelogService) ListPublished() ([]model.ChangelogEntry, error) {
	var rows []model.ChangelogEntry
	if err := s.db.
		Where("published = ?", true).
		Order("julianday(coalesce(release_at, published_at)) desc, id desc").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	if rows == nil {
		rows = []model.ChangelogEntry{}
	}
	return rows, nil
}

func (s *ChangelogService) ListAdmin() ([]model.ChangelogEntry, error) {
	var rows []model.ChangelogEntry
	if err := s.db.
		Order("CASE WHEN published = 0 THEN 0 ELSE 1 END, julianday(coalesce(release_at, published_at)) desc, updated_at desc, id desc").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	if rows == nil {
		rows = []model.ChangelogEntry{}
	}
	return rows, nil
}

func (s *ChangelogService) Create(in ChangelogInput) (model.ChangelogEntry, error) {
	clean, err := normalizeChangelog(in)
	if err != nil {
		return model.ChangelogEntry{}, err
	}
	releaseAt, err := parseChangelogReleaseAt(in.ReleaseAt)
	if err != nil {
		return model.ChangelogEntry{}, err
	}
	row := model.ChangelogEntry{
		Version:   clean.Version,
		Title:     clean.Title,
		Summary:   clean.Summary,
		Body:      clean.Body,
		ReleaseAt: releaseAt,
	}
	if err := s.db.Select("Version", "Title", "Summary", "Body", "Published", "ReleaseAt").Create(&row).Error; err != nil {
		return model.ChangelogEntry{}, err
	}
	return row, nil
}

func (s *ChangelogService) Update(id uint, patch ChangelogPatch) (model.ChangelogEntry, error) {
	row, err := s.get(id)
	if err != nil {
		return model.ChangelogEntry{}, err
	}
	in := ChangelogInput{Version: row.Version, Title: row.Title, Summary: row.Summary, Body: row.Body}
	if patch.Version != nil {
		in.Version = *patch.Version
	}
	if patch.Title != nil {
		in.Title = *patch.Title
	}
	if patch.Summary != nil {
		in.Summary = *patch.Summary
	}
	if patch.Body != nil {
		in.Body = *patch.Body
	}
	clean, err := normalizeChangelog(in)
	if err != nil {
		return model.ChangelogEntry{}, err
	}
	updates := map[string]any{
		"version": clean.Version,
		"title":   clean.Title,
		"summary": clean.Summary,
		"body":    clean.Body,
	}
	if patch.ReleaseAt != nil {
		releaseAt, err := parseChangelogReleaseAt(*patch.ReleaseAt)
		if err != nil {
			return model.ChangelogEntry{}, err
		}
		updates["release_at"] = releaseAt
	}
	if err := s.db.Model(&row).Updates(updates).Error; err != nil {
		return model.ChangelogEntry{}, err
	}
	return s.get(id)
}

// SetPublished 发布已有草稿，或撤回已发布日志。重复请求保持幂等；
// 只有从未发布或撤回后再次发布时才写入新的发布时间。
func (s *ChangelogService) SetPublished(id uint, published bool) (model.ChangelogEntry, error) {
	row, err := s.get(id)
	if err != nil {
		return model.ChangelogEntry{}, err
	}
	updates := map[string]any{"published": published}
	if published {
		if row.PublishedAt == nil {
			now := time.Now()
			updates["published_at"] = now
		}
	} else {
		updates["published_at"] = nil
	}
	if err := s.db.Model(&row).Updates(updates).Error; err != nil {
		return model.ChangelogEntry{}, err
	}
	return s.get(id)
}

func (s *ChangelogService) Delete(id uint) error {
	row, err := s.get(id)
	if err != nil {
		return err
	}
	return s.db.Delete(&row).Error
}

func (s *ChangelogService) get(id uint) (model.ChangelogEntry, error) {
	var row model.ChangelogEntry
	err := s.db.First(&row, id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return model.ChangelogEntry{}, ErrNotFound
	}
	return row, err
}

func parseChangelogReleaseAt(value string) (*time.Time, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return nil, nil
	}
	parsed, err := time.Parse(time.RFC3339, value)
	utc := parsed.UTC()
	if err != nil || utc.Year() < 1 || utc.Year() > 9999 {
		return nil, fmt.Errorf("%w: 请选择有效的发布时间", ErrBadRequest)
	}
	return &utc, nil
}

func normalizeChangelog(in ChangelogInput) (ChangelogInput, error) {
	in.Version = strings.TrimSpace(in.Version)
	in.Title = strings.TrimSpace(in.Title)
	in.Summary = strings.TrimSpace(in.Summary)
	in.Body = strings.TrimSpace(in.Body)
	switch {
	case in.Version == "":
		return ChangelogInput{}, fmt.Errorf("%w: 版本号不能为空", ErrBadRequest)
	case utf8.RuneCountInString(in.Version) > 32:
		return ChangelogInput{}, fmt.Errorf("%w: 版本号最多 32 个字", ErrBadRequest)
	case in.Title == "":
		return ChangelogInput{}, fmt.Errorf("%w: 标题不能为空", ErrBadRequest)
	case utf8.RuneCountInString(in.Title) > 160:
		return ChangelogInput{}, fmt.Errorf("%w: 标题最多 160 个字", ErrBadRequest)
	case utf8.RuneCountInString(in.Summary) > 500:
		return ChangelogInput{}, fmt.Errorf("%w: 摘要最多 500 个字", ErrBadRequest)
	case in.Body == "":
		return ChangelogInput{}, fmt.Errorf("%w: 更新内容不能为空", ErrBadRequest)
	case utf8.RuneCountInString(in.Body) > 20000:
		return ChangelogInput{}, fmt.Errorf("%w: 更新内容最多 20000 个字", ErrBadRequest)
	}
	return in, nil
}
