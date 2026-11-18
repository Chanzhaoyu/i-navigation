package service

import (
	"bytes"
	"encoding/json"
	"fmt"
	"html/template"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"golang.org/x/net/html"
	"gorm.io/gorm"
)

const transferVersion = 1

// TransferService 导入导出公开导航数据。用户、密码、私人备注和私人链接不在备份范围内，
// 避免一次“导出全部”把凭据和个人数据带进普通文件。
type TransferService struct {
	db *gorm.DB
}

func NewTransferService(db *gorm.DB) *TransferService {
	return &TransferService{db: db}
}

type TransferDocument struct {
	Version    int                `json:"version"`
	ExportedAt time.Time          `json:"exportedAt"`
	Categories []TransferCategory `json:"categories"`
	Tags       []TransferTag      `json:"tags"`
}

type TransferCategory struct {
	Name    string         `json:"name"`
	Icon    string         `json:"icon"`
	Enabled bool           `json:"enabled"`
	Links   []TransferLink `json:"links"`
}

type TransferLink struct {
	Name        string          `json:"name"`
	URL         string          `json:"url"`
	Label       *string         `json:"label,omitempty"`
	Description string          `json:"description"`
	PublicNote  string          `json:"publicNote"`
	Icon        string          `json:"icon"`
	Enabled     bool            `json:"enabled"`
	Envs        []TransferEnv   `json:"envs"`
	Params      []TransferParam `json:"params"`
}

type TransferEnv struct {
	Name      string `json:"name"`
	URL       string `json:"url"`
	Color     string `json:"color"`
	IsDefault bool   `json:"isDefault"`
}

type TransferParam struct {
	Key          string   `json:"key"`
	Label        string   `json:"label"`
	DefaultValue string   `json:"defaultValue"`
	Type         string   `json:"type"`
	Options      []string `json:"options"`
	Required     bool     `json:"required"`
}

type TransferTag struct {
	Name    string `json:"name"`
	URL     string `json:"url"`
	Icon    string `json:"icon"`
	Enabled bool   `json:"enabled"`
}

type ImportResult struct {
	CategoriesCreated int `json:"categoriesCreated"`
	CategoriesReused  int `json:"categoriesReused"`
	LinksCreated      int `json:"linksCreated"`
	LinksSkipped      int `json:"linksSkipped"`
	TagsCreated       int `json:"tagsCreated"`
	TagsSkipped       int `json:"tagsSkipped"`
}

type normalizedTransfer struct {
	categories []normalizedCategory
	tags       []model.Tag
}

type normalizedCategory struct {
	name    string
	icon    string
	enabled bool
	links   []normalizedLink
}

type normalizedLink struct {
	link   model.Link
	envs   []model.LinkEnv
	params []model.LinkParam
}

func (s *TransferService) Export() (TransferDocument, error) {
	var categories []model.Category
	if err := s.db.Where("owner_id IS NULL").
		Preload("Links", func(db *gorm.DB) *gorm.DB {
			return db.Where("owner_id IS NULL").Order("sort asc, id asc")
		}).
		Preload("Links.Envs", orderShape).
		Preload("Links.Params", orderShape).
		Order("sort asc, id asc").
		Find(&categories).Error; err != nil {
		return TransferDocument{}, err
	}
	var tags []model.Tag
	if err := s.db.Where("owner_id IS NULL").Order("sort asc, id asc").Find(&tags).Error; err != nil {
		return TransferDocument{}, err
	}

	doc := TransferDocument{
		Version:    transferVersion,
		ExportedAt: time.Now(),
		Categories: make([]TransferCategory, 0, len(categories)),
		Tags:       make([]TransferTag, 0, len(tags)),
	}
	for _, category := range categories {
		item := TransferCategory{
			Name: category.Name, Icon: category.Icon, Enabled: category.Enabled,
			Links: make([]TransferLink, 0, len(category.Links)),
		}
		for _, link := range category.Links {
			item.Links = append(item.Links, TransferLink{
				Name: link.Name, URL: link.URL, Label: link.Label, Description: link.Description,
				PublicNote: link.PublicNote, Icon: link.Icon, Enabled: link.Enabled,
				Envs: transferEnvs(link.Envs), Params: transferParams(link.Params),
			})
		}
		doc.Categories = append(doc.Categories, item)
	}
	for _, tag := range tags {
		doc.Tags = append(doc.Tags, TransferTag{
			Name: tag.Name, URL: tag.URL, Icon: tag.Icon, Enabled: tag.Enabled,
		})
	}
	return doc, nil
}

func (s *TransferService) ExportJSON() ([]byte, error) {
	doc, err := s.Export()
	if err != nil {
		return nil, err
	}
	return json.MarshalIndent(doc, "", "  ")
}

func (s *TransferService) ExportHTML() ([]byte, error) {
	doc, err := s.Export()
	if err != nil {
		return nil, err
	}
	var out bytes.Buffer
	if err := bookmarksTemplate.Execute(&out, doc); err != nil {
		return nil, err
	}
	return out.Bytes(), nil
}

func (s *TransferService) ImportJSON(data []byte) (ImportResult, error) {
	var doc TransferDocument
	if err := json.Unmarshal(data, &doc); err != nil {
		return ImportResult{}, fmt.Errorf("%w: JSON 格式不正确", ErrBadRequest)
	}
	if doc.Version != 0 && doc.Version != transferVersion {
		return ImportResult{}, fmt.Errorf("%w: 不支持的备份版本", ErrBadRequest)
	}
	return s.ImportDocument(doc)
}

func (s *TransferService) ImportHTML(data []byte) (ImportResult, error) {
	doc, err := parseBookmarksHTML(data)
	if err != nil {
		return ImportResult{}, err
	}
	return s.ImportDocument(doc)
}

func (s *TransferService) ImportDocument(doc TransferDocument) (ImportResult, error) {
	normalized, err := normalizeTransfer(doc)
	if err != nil {
		return ImportResult{}, err
	}
	var result ImportResult
	err = s.db.Transaction(func(tx *gorm.DB) error {
		existingCategories := map[string]model.Category{}
		var categories []model.Category
		if err := tx.Where("owner_id IS NULL").Order("sort asc, id asc").Find(&categories).Error; err != nil {
			return err
		}
		for _, category := range categories {
			existingCategories[category.Name] = category
		}
		nextCategorySort, err := nextSort(tx, &model.Category{}, "owner_id IS NULL")
		if err != nil {
			return err
		}

		existingLinks := map[string]struct{}{}
		var links []model.Link
		if err := tx.Where("owner_id IS NULL").Find(&links).Error; err != nil {
			return err
		}
		for _, link := range links {
			existingLinks[linkKey(link.CategoryID, link.URL)] = struct{}{}
		}
		nextLinkSorts := map[uint]int{}
		for _, category := range categories {
			next, err := nextLinkSort(tx, category.ID)
			if err != nil {
				return err
			}
			nextLinkSorts[category.ID] = next
		}

		for _, source := range normalized.categories {
			category, ok := existingCategories[source.name]
			if ok {
				result.CategoriesReused++
			} else {
				category = model.Category{
					Name: source.name, Icon: source.icon, Enabled: source.enabled,
					Sort: nextCategorySort,
				}
				if err := tx.Select("Name", "Icon", "Sort", "Enabled").Create(&category).Error; err != nil {
					return err
				}
				existingCategories[category.Name] = category
				nextCategorySort++
				result.CategoriesCreated++
			}

			sort := nextLinkSorts[category.ID]
			for _, sourceLink := range source.links {
				key := linkKey(category.ID, sourceLink.link.URL)
				if _, exists := existingLinks[key]; exists {
					result.LinksSkipped++
					continue
				}
				link := sourceLink.link
				link.CategoryID = category.ID
				link.Sort = sort
				if err := tx.Select(
					"CategoryID", "Name", "URL", "Label", "Description", "PublicNote", "Icon", "Sort", "Enabled",
				).Create(&link).Error; err != nil {
					return err
				}
				if err := replaceShape(tx, link.ID, sourceLink.envs, sourceLink.params); err != nil {
					return err
				}
				existingLinks[key] = struct{}{}
				sort++
				result.LinksCreated++
			}
			nextLinkSorts[category.ID] = sort
		}

		existingTags := map[string]struct{}{}
		var tags []model.Tag
		if err := tx.Where("owner_id IS NULL").Find(&tags).Error; err != nil {
			return err
		}
		for _, tag := range tags {
			existingTags[tag.URL] = struct{}{}
		}
		nextTagSort, err := nextSort(tx, &model.Tag{}, "owner_id IS NULL")
		if err != nil {
			return err
		}
		for _, tag := range normalized.tags {
			if _, exists := existingTags[tag.URL]; exists {
				result.TagsSkipped++
				continue
			}
			tag.Sort = nextTagSort
			if err := tx.Select("Name", "URL", "Icon", "Sort", "Enabled").Create(&tag).Error; err != nil {
				return err
			}
			existingTags[tag.URL] = struct{}{}
			nextTagSort++
			result.TagsCreated++
		}
		return nil
	})
	return result, err
}

func normalizeTransfer(doc TransferDocument) (normalizedTransfer, error) {
	if len(doc.Categories) > 300 || len(doc.Tags) > 1000 {
		return normalizedTransfer{}, fmt.Errorf("%w: 导入内容过多", ErrBadRequest)
	}
	seenCategories := map[string]int{}
	out := normalizedTransfer{
		categories: make([]normalizedCategory, 0, len(doc.Categories)),
		tags:       make([]model.Tag, 0, len(doc.Tags)),
	}
	totalLinks := 0
	for _, sourceCategory := range doc.Categories {
		name, err := cleanName(sourceCategory.Name, 64)
		if err != nil {
			return normalizedTransfer{}, fmt.Errorf("%w: 分类名称不合法", ErrBadRequest)
		}
		icon, err := cleanIcon(sourceCategory.Icon, iconMax)
		if err != nil {
			return normalizedTransfer{}, err
		}
		index, exists := seenCategories[name]
		if !exists {
			index = len(out.categories)
			seenCategories[name] = index
			out.categories = append(out.categories, normalizedCategory{
				name: name, icon: icon, enabled: sourceCategory.Enabled,
			})
		}
		for _, sourceLink := range sourceCategory.Links {
			totalLinks++
			if totalLinks > 5000 {
				return normalizedTransfer{}, fmt.Errorf("%w: 链接数量过多", ErrBadRequest)
			}
			link, envs, params, err := normalizeTransferLink(sourceLink)
			if err != nil {
				return normalizedTransfer{}, err
			}
			out.categories[index].links = append(out.categories[index].links, normalizedLink{
				link: link, envs: envs, params: params,
			})
		}
	}
	for _, sourceTag := range doc.Tags {
		name, err := cleanName(sourceTag.Name, 32)
		if err != nil {
			return normalizedTransfer{}, fmt.Errorf("%w: 标签名称不合法", ErrBadRequest)
		}
		rawURL, err := normalizeURL(sourceTag.URL)
		if err != nil {
			return normalizedTransfer{}, err
		}
		icon, err := cleanIcon(sourceTag.Icon, iconMax)
		if err != nil {
			return normalizedTransfer{}, err
		}
		if icon == "" {
			icon = "favicon"
		}
		out.tags = append(out.tags, model.Tag{
			Name: name, URL: rawURL, Icon: icon, Enabled: sourceTag.Enabled,
		})
	}
	return out, nil
}

func normalizeTransferLink(source TransferLink) (model.Link, []model.LinkEnv, []model.LinkParam, error) {
	name, err := cleanName(source.Name, 128)
	if err != nil {
		return model.Link{}, nil, nil, fmt.Errorf("%w: 链接名称不合法", ErrBadRequest)
	}
	label, err := cleanLinkLabel(source.Label)
	if err != nil {
		return model.Link{}, nil, nil, err
	}
	description := strings.TrimSpace(source.Description)
	if utf8.RuneCountInString(description) > 512 {
		return model.Link{}, nil, nil, ErrBadRequest
	}
	publicNote := strings.TrimSpace(source.PublicNote)
	if utf8.RuneCountInString(publicNote) > 4000 {
		return model.Link{}, nil, nil, ErrBadRequest
	}
	icon, err := cleanIcon(source.Icon, iconMax)
	if err != nil {
		return model.Link{}, nil, nil, err
	}
	envs := make([]EnvInput, 0, len(source.Envs))
	for _, env := range source.Envs {
		envs = append(envs, EnvInput{Name: env.Name, URL: env.URL, Color: env.Color, IsDefault: env.IsDefault})
	}
	params := make([]ParamInput, 0, len(source.Params))
	for _, param := range source.Params {
		params = append(params, ParamInput{
			Key: param.Key, Label: param.Label, Default: param.DefaultValue,
			Type: param.Type, Options: param.Options, Required: param.Required,
		})
	}
	defaultURL, storedEnvs, storedParams, err := prepareShape(source.URL, envs, params)
	if err != nil {
		return model.Link{}, nil, nil, err
	}
	return model.Link{
		Name: name, URL: defaultURL, Label: label, Description: description, PublicNote: publicNote,
		Icon: icon, Enabled: source.Enabled,
	}, storedEnvs, storedParams, nil
}

func linkKey(categoryID uint, rawURL string) string {
	return fmt.Sprintf("%d\x00%s", categoryID, rawURL)
}

func transferEnvs(rows []model.LinkEnv) []TransferEnv {
	out := make([]TransferEnv, 0, len(rows))
	for _, row := range rows {
		out = append(out, TransferEnv{
			Name: row.Name, URL: row.URL, Color: row.Color, IsDefault: row.IsDefault,
		})
	}
	return out
}

func transferParams(rows []model.LinkParam) []TransferParam {
	out := make([]TransferParam, 0, len(rows))
	for _, row := range rows {
		var options []string
		_ = json.Unmarshal([]byte(row.Options), &options)
		out = append(out, TransferParam{
			Key: row.Key, Label: row.Label, DefaultValue: row.DefaultValue,
			Type: row.Type, Options: options, Required: row.Required,
		})
	}
	return out
}

var bookmarksTemplate = template.Must(template.New("bookmarks").Parse(`<!DOCTYPE NETSCAPE-Bookmark-file-1>
<!-- This is an automatically generated file. -->
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>拾贰导航书签</TITLE>
<H1>拾贰导航书签</H1>
<DL><p>
{{- range .Categories}}
  <DT><H3>{{.Name}}</H3>
  <DL><p>
  {{- range .Links}}
    <DT><A HREF="{{.URL}}">{{.Name}}</A>
    {{- if .Description}}
    <DD>{{.Description}}
    {{- end}}
  {{- end}}
  </DL><p>
{{- end}}
</DL><p>
`))

func parseBookmarksHTML(data []byte) (TransferDocument, error) {
	if len(data) == 0 {
		return TransferDocument{}, fmt.Errorf("%w: HTML 文件为空", ErrBadRequest)
	}
	z := html.NewTokenizer(bytes.NewReader(data))
	type bookmark struct {
		href, title, category string
	}
	var folders []string
	var pendingFolder string
	var currentH3 strings.Builder
	var inH3 bool
	var currentA strings.Builder
	var currentHref string
	var inA bool
	var bookmarks []bookmark

	for {
		kind := z.Next()
		if kind == html.ErrorToken {
			break
		}
		token := z.Token()
		switch kind {
		case html.StartTagToken:
			switch strings.ToLower(token.Data) {
			case "h3":
				inH3 = true
				currentH3.Reset()
			case "dl":
				// 每一层 DL 都占一层栈，包括被忽略的浏览器书签根目录。
				folders = append(folders, pendingFolder)
				pendingFolder = ""
			case "a":
				if inA {
					continue
				}
				inA = true
				currentA.Reset()
				currentHref = ""
				for _, attr := range token.Attr {
					if strings.EqualFold(attr.Key, "href") {
						currentHref = strings.TrimSpace(attr.Val)
						break
					}
				}
			}
		case html.TextToken:
			if inH3 {
				currentH3.WriteString(token.Data)
			} else if inA {
				currentA.WriteString(token.Data)
			}
		case html.EndTagToken:
			switch strings.ToLower(token.Data) {
			case "h3":
				inH3 = false
				pendingFolder = cleanFolderName(currentH3.String())
			case "dl":
				if len(folders) > 0 {
					folders = folders[:len(folders)-1]
				}
			case "a":
				if !inA {
					continue
				}
				inA = false
				title := strings.TrimSpace(currentA.String())
				if currentHref == "" || title == "" {
					continue
				}
				path := make([]string, 0, len(folders))
				for _, folder := range folders {
					if folder != "" {
						path = append(path, folder)
					}
				}
				bookmarks = append(bookmarks, bookmark{
					href: currentHref, title: title, category: strings.Join(path, " / "),
				})
			}
		}
	}

	byCategory := map[string][]TransferLink{}
	order := []string{}
	for _, item := range bookmarks {
		category := item.category
		if category == "" {
			category = "导入的书签"
		}
		if _, exists := byCategory[category]; !exists {
			order = append(order, category)
		}
		byCategory[category] = append(byCategory[category], TransferLink{
			Name: item.title, URL: item.href, Enabled: true,
		})
	}
	doc := TransferDocument{
		Version: transferVersion, ExportedAt: time.Now(),
		Categories: make([]TransferCategory, 0, len(order)),
		Tags:       []TransferTag{},
	}
	for _, name := range order {
		links := byCategory[name]
		if len(links) == 0 {
			continue
		}
		doc.Categories = append(doc.Categories, TransferCategory{
			Name: name, Icon: "lucide:bookmark", Enabled: true, Links: links,
		})
	}
	if len(doc.Categories) == 0 {
		return TransferDocument{}, fmt.Errorf("%w: 没有找到可导入的书签", ErrBadRequest)
	}
	return doc, nil
}

func cleanFolderName(raw string) string {
	name := strings.TrimSpace(raw)
	switch strings.ToLower(name) {
	case "bookmarks bar", "bookmarks toolbar", "bookmarks menu", "favorites", "favorites bar",
		"书签栏", "书签工具栏", "收藏夹", "收藏夹栏":
		return ""
	default:
		return name
	}
}
