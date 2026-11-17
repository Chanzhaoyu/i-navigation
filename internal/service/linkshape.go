package service

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strings"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

// EnvInput / ParamInput 是创建和更新时前端交上来的形状。
// 对比 Node：这不是数据库表，只是函数参数，类似一个没有 class 的 DTO。
type EnvInput struct {
	Name      string
	URL       string
	Color     string
	IsDefault bool
}

type ParamInput struct {
	Key      string
	Label    string
	Default  string
	Type     string
	Options  []string
	Required bool
}

var templateVar = regexp.MustCompile(`\{\{([A-Za-z_][A-Za-z0-9_]*)\}\}`)
var paramKey = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*$`)

// prepareShape 检查环境和参数能不能一起用。
// 模板里出现的 {{变量}} 必须有定义，定义了的参数也必须至少出现一次。
func prepareShape(rawURL string, envs []EnvInput, params []ParamInput) (string, []model.LinkEnv, []model.LinkParam, error) {
	if len(envs) == 0 {
		url, err := normalizeTemplate(rawURL)
		if err != nil {
			return "", nil, nil, err
		}
		storedParams, err := checkParams([]string{url}, params)
		return url, nil, storedParams, err
	}
	cleaned := make([]model.LinkEnv, 0, len(envs))
	names := map[string]struct{}{}
	defaults := 0
	urls := make([]string, 0, len(envs))
	for i, env := range envs {
		name := strings.TrimSpace(env.Name)
		if len([]rune(name)) > 32 {
			return "", nil, nil, fmt.Errorf("%w: 环境名称最多 32 个字", ErrBadRequest)
		}
		if name != "" {
			if _, ok := names[name]; ok {
				return "", nil, nil, fmt.Errorf("%w: 环境名重复", ErrBadRequest)
			}
			names[name] = struct{}{}
		}
		url, err := normalizeTemplate(env.URL)
		if err != nil {
			return "", nil, nil, err
		}
		color := strings.TrimSpace(env.Color)
		if color == "" {
			color = defaultEnvColor(name)
		}
		if !hexColor(color) {
			return "", nil, nil, fmt.Errorf("%w: 环境颜色需要是 #RRGGBB", ErrBadRequest)
		}
		if env.IsDefault {
			defaults++
		}
		cleaned = append(cleaned, model.LinkEnv{
			Name: name, URL: url, Color: color, IsDefault: env.IsDefault, Sort: i,
		})
		urls = append(urls, url)
	}
	if defaults == 0 {
		cleaned[0].IsDefault = true
		defaults = 1
	}
	if defaults != 1 {
		return "", nil, nil, fmt.Errorf("%w: 只能有一个默认环境", ErrBadRequest)
	}
	storedParams, err := checkParams(urls, params)
	if err != nil {
		return "", nil, nil, err
	}
	defaultURL := cleaned[0].URL
	for _, env := range cleaned {
		if env.IsDefault {
			defaultURL = env.URL
		}
	}
	return defaultURL, cleaned, storedParams, nil
}

func checkParams(urls []string, params []ParamInput) ([]model.LinkParam, error) {
	used := map[string]struct{}{}
	for _, raw := range urls {
		for _, match := range templateVar.FindAllStringSubmatch(raw, -1) {
			used[match[1]] = struct{}{}
		}
	}
	out := make([]model.LinkParam, 0, len(params))
	defined := map[string]struct{}{}
	for i, param := range params {
		key := strings.TrimSpace(param.Key)
		if !paramKey.MatchString(key) {
			return nil, fmt.Errorf("%w: 参数名不合法", ErrBadRequest)
		}
		if _, ok := defined[key]; ok {
			return nil, fmt.Errorf("%w: 参数 %s 重复", ErrBadRequest, key)
		}
		defined[key] = struct{}{}
		if _, ok := used[key]; !ok {
			return nil, fmt.Errorf("%w: 参数 %s 没有出现在任何环境地址里", ErrBadRequest, key)
		}
		kind := param.Type
		if kind == "" {
			kind = "text"
		}
		if kind != "text" && kind != "number" && kind != "select" {
			return nil, fmt.Errorf("%w: 参数类型不支持", ErrBadRequest)
		}
		options := param.Options
		if kind == "select" && len(options) == 0 {
			return nil, fmt.Errorf("%w: 下拉参数需要选项", ErrBadRequest)
		}
		if kind == "select" {
			seen := map[string]struct{}{}
			for _, option := range options {
				if strings.TrimSpace(option) == "" {
					return nil, fmt.Errorf("%w: 下拉选项不能为空", ErrBadRequest)
				}
				if _, ok := seen[option]; ok {
					return nil, fmt.Errorf("%w: 下拉选项不能重复", ErrBadRequest)
				}
				seen[option] = struct{}{}
			}
		}
		if kind != "select" {
			options = nil
		}
		encoded, _ := json.Marshal(options)
		label := strings.TrimSpace(param.Label)
		if label == "" {
			label = key
		}
		out = append(out, model.LinkParam{
			Key: key, Label: label, DefaultValue: strings.TrimSpace(param.Default),
			Type: kind, Options: string(encoded), Required: param.Required, Sort: i,
		})
	}
	for key := range used {
		if _, ok := defined[key]; !ok {
			return nil, fmt.Errorf("%w: 模板变量 %s 没有定义", ErrBadRequest, key)
		}
	}
	return out, nil
}

func normalizeTemplate(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if strings.Count(raw, "{{") != strings.Count(raw, "}}") {
		return "", fmt.Errorf("%w: 模板括号不成对", ErrBadRequest)
	}
	substituted := templateVar.ReplaceAllString(raw, "x")
	if strings.Contains(substituted, "{{") || strings.Contains(substituted, "}}") {
		return "", fmt.Errorf("%w: 模板变量名不合法", ErrBadRequest)
	}
	if _, err := normalizeURL(substituted); err != nil {
		return "", err
	}
	return raw, nil
}

func replaceShape(tx *gorm.DB, linkID uint, envs []model.LinkEnv, params []model.LinkParam) error {
	if err := tx.Where("link_id = ?", linkID).Delete(&model.LinkEnv{}).Error; err != nil {
		return err
	}
	if err := tx.Where("link_id = ?", linkID).Delete(&model.LinkParam{}).Error; err != nil {
		return err
	}
	for i := range envs {
		envs[i].LinkID = linkID
		envs[i].ID = 0
	}
	for i := range params {
		params[i].LinkID = linkID
		params[i].ID = 0
	}
	if len(envs) > 0 {
		if err := tx.Create(&envs).Error; err != nil {
			return err
		}
	}
	if len(params) > 0 {
		if err := tx.Create(&params).Error; err != nil {
			return err
		}
	}
	return nil
}

func defaultEnvColor(name string) string {
	switch name {
	case "测试":
		return "#d97706"
	case "预发":
		return "#7c3aed"
	case "开发":
		return "#059669"
	default:
		return "#2563eb"
	}
}

func envDTOs(rows []model.LinkEnv) []model.EnvDTO {
	out := make([]model.EnvDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, model.EnvDTO{
			ID: row.ID, Name: row.Name, URL: row.URL, Color: row.Color, IsDefault: row.IsDefault, Sort: row.Sort,
		})
	}
	return out
}

func paramDTOs(rows []model.LinkParam) []model.ParamDTO {
	out := make([]model.ParamDTO, 0, len(rows))
	for _, row := range rows {
		var options []string
		_ = json.Unmarshal([]byte(row.Options), &options)
		if options == nil {
			options = []string{}
		}
		out = append(out, model.ParamDTO{
			Key: row.Key, Label: row.Label, DefaultValue: row.DefaultValue,
			Type: row.Type, Options: options, Required: row.Required, Sort: row.Sort,
		})
	}
	return out
}

func (s *LinkService) visibleLink(userID, linkID uint) (model.Link, error) {
	var link model.Link
	err := s.db.First(&link, linkID).Error
	if err == gorm.ErrRecordNotFound {
		return model.Link{}, ErrNotFound
	}
	if err != nil {
		return model.Link{}, err
	}
	if link.OwnerID != nil && *link.OwnerID != userID {
		return model.Link{}, ErrNotFound
	}
	return link, nil
}

func (s *LinkService) SavePrivateNote(userID, linkID uint, body string) error {
	if _, err := s.visibleLink(userID, linkID); err != nil {
		return err
	}
	body = strings.TrimSpace(body)
	if len([]rune(body)) > 4000 {
		return ErrBadRequest
	}
	if body == "" {
		return s.db.Where("user_id = ? AND link_id = ?", userID, linkID).Delete(&model.LinkNote{}).Error
	}
	var row model.LinkNote
	err := s.db.Where("user_id = ? AND link_id = ?", userID, linkID).First(&row).Error
	if err == gorm.ErrRecordNotFound {
		return s.db.Create(&model.LinkNote{UserID: userID, LinkID: linkID, Body: body}).Error
	}
	if err != nil {
		return err
	}
	return s.db.Model(&row).Update("body", body).Error
}

func (s *LinkService) SaveParamMemory(userID, linkID uint, values map[string]string) error {
	link, err := s.visibleLink(userID, linkID)
	if err != nil {
		return err
	}
	var params []model.LinkParam
	if err := s.db.Where("link_id = ?", link.ID).Find(&params).Error; err != nil {
		return err
	}
	allowed := map[string]struct{}{}
	for _, param := range params {
		allowed[param.Key] = struct{}{}
	}
	clean := map[string]string{}
	for key, value := range values {
		if _, ok := allowed[key]; !ok {
			continue
		}
		if len(value) > 500 {
			return ErrBadRequest
		}
		clean[key] = value
	}
	encoded, err := json.Marshal(clean)
	if err != nil {
		return err
	}
	var row model.LinkParamMemory
	err = s.db.Where("user_id = ? AND link_id = ?", userID, linkID).First(&row).Error
	if err == gorm.ErrRecordNotFound {
		return s.db.Create(&model.LinkParamMemory{UserID: userID, LinkID: linkID, Values: string(encoded)}).Error
	}
	if err != nil {
		return err
	}
	return s.db.Model(&row).Update("values", string(encoded)).Error
}

func attachPersonal(db *gorm.DB, userID uint, cats []model.NavCategory) error {
	ids := make([]uint, 0)
	for _, cat := range cats {
		for _, link := range cat.Links {
			ids = append(ids, link.ID)
		}
	}
	if len(ids) == 0 {
		return nil
	}
	var notes []model.LinkNote
	if err := db.Where("user_id = ? AND link_id IN ?", userID, ids).Find(&notes).Error; err != nil {
		return err
	}
	var memories []model.LinkParamMemory
	if err := db.Where("user_id = ? AND link_id IN ?", userID, ids).Find(&memories).Error; err != nil {
		return err
	}
	noteOf := map[uint]string{}
	for _, note := range notes {
		noteOf[note.LinkID] = note.Body
	}
	valueOf := map[uint]map[string]string{}
	for _, memory := range memories {
		values := map[string]string{}
		_ = json.Unmarshal([]byte(memory.Values), &values)
		valueOf[memory.LinkID] = values
	}
	for i := range cats {
		for j := range cats[i].Links {
			id := cats[i].Links[j].ID
			cats[i].Links[j].PrivateNote = noteOf[id]
			if values, ok := valueOf[id]; ok {
				cats[i].Links[j].ParamValues = values
			}
		}
	}
	return nil
}

func (s *AuthService) CurrentEnv(id uint) (string, error) {
	user, err := s.UserByID(id)
	if err != nil {
		return "", err
	}
	return user.CurrentEnv, nil
}

func (s *AuthService) SetCurrentEnv(id uint, name string) error {
	name = strings.TrimSpace(name)
	if len([]rune(name)) > 32 {
		return ErrBadRequest
	}
	return s.db.Model(&model.User{}).Where("id = ?", id).Update("current_env", name).Error
}
