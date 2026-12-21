package service

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const (
	WidgetWeather = "weather"
	WidgetRSS     = "rss"
	WidgetTodo    = "todo"
	WidgetRecent  = "recent"
	WidgetRandom  = "random"
)

var widgetOrder = []string{WidgetWeather, WidgetRSS, WidgetTodo, WidgetRecent, WidgetRandom}

type WidgetPreferences struct {
	Items []WidgetPreference `json:"items"`
}

type WidgetPreference struct {
	Type     string         `json:"type"`
	Enabled  bool           `json:"enabled"`
	Settings WidgetSettings `json:"settings"`
}

type WidgetSettings struct {
	Location  string   `json:"location,omitempty"`
	Latitude  *float64 `json:"latitude,omitempty"`
	Longitude *float64 `json:"longitude,omitempty"`
	RSSURL    string   `json:"rssUrl,omitempty"`
}

type WeatherWidget struct {
	Location    string  `json:"location"`
	Condition   string  `json:"condition"`
	Temperature float64 `json:"temperature"`
	High        float64 `json:"high"`
	Low         float64 `json:"low"`
	UpdatedAt   string  `json:"updatedAt"`
}

type RSSWidget struct {
	Title string    `json:"title"`
	Items []RSSItem `json:"items"`
}

type RSSItem struct {
	Title     string `json:"title"`
	URL       string `json:"url"`
	Published string `json:"published"`
}

type WeatherPlace struct {
	Name      string  `json:"name"`
	Admin1    string  `json:"admin1"`
	Country   string  `json:"country"`
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
}

type WidgetLink struct {
	ID           uint              `json:"id"`
	Name         string            `json:"name"`
	URL          string            `json:"url"`
	Description  string            `json:"description"`
	Icon         string            `json:"icon"`
	Sort         int               `json:"sort"`
	OwnerID      *uint             `json:"ownerId"`
	CategoryName string            `json:"categoryName"`
	Envs         []model.EnvDTO    `json:"envs"`
	Params       []model.ParamDTO  `json:"params"`
	ParamValues  map[string]string `json:"paramValues"`
}

type WidgetData struct {
	Weather      *WeatherWidget        `json:"weather"`
	WeatherError string                `json:"weatherError"`
	RSS          *RSSWidget            `json:"rss"`
	RSSError     string                `json:"rssError"`
	Todos        []model.CalendarEvent `json:"todos"`
	Recent       []WidgetLink          `json:"recent"`
	Favorites    []WidgetLink          `json:"favorites"`
	Visits       []VisitStat           `json:"visits"`
}

type VisitStat struct {
	LinkID        uint      `json:"linkId"`
	LastVisitedAt time.Time `json:"lastVisitedAt"`
	Count         int       `json:"count"`
}

type WidgetService struct {
	db           *gorm.DB
	client       *http.Client
	cacheMu      sync.Mutex
	weatherCache map[string]cachedWeather
	rssCache     map[string]cachedRSS
}

type cachedWeather struct {
	at   time.Time
	data WeatherWidget
}

type cachedRSS struct {
	at   time.Time
	data RSSWidget
}

func NewWidgetService(db *gorm.DB) *WidgetService {
	return &WidgetService{
		db:           db,
		client:       newSafeHTTPClient(8 * time.Second),
		weatherCache: map[string]cachedWeather{},
		rssCache:     map[string]cachedRSS{},
	}
}

func defaultWidgetPreferences() WidgetPreferences {
	return WidgetPreferences{Items: []WidgetPreference{
		{Type: WidgetTodo, Enabled: true},
		{Type: WidgetRecent, Enabled: true},
		{Type: WidgetRandom, Enabled: true},
		{Type: WidgetWeather, Enabled: false},
		{Type: WidgetRSS, Enabled: false},
	}}
}

func (s *WidgetService) Preferences(userID uint) (WidgetPreferences, error) {
	var row struct {
		Widgets string
	}
	err := s.db.Model(&model.User{}).
		Where("id = ?", userID).
		Select("COALESCE(widgets, '') AS widgets").
		Scan(&row).Error
	if err != nil {
		return WidgetPreferences{}, err
	}
	raw := row.Widgets
	if strings.TrimSpace(raw) == "" {
		return defaultWidgetPreferences(), nil
	}
	var prefs WidgetPreferences
	if err := json.Unmarshal([]byte(raw), &prefs); err != nil {
		return defaultWidgetPreferences(), nil
	}
	normalized, err := normalizeWidgetPreferences(prefs)
	if err != nil {
		return defaultWidgetPreferences(), nil
	}
	return normalized, nil
}

func (s *WidgetService) SavePreferences(userID uint, prefs WidgetPreferences) (WidgetPreferences, error) {
	normalized, err := normalizeWidgetPreferences(prefs)
	if err != nil {
		return WidgetPreferences{}, err
	}
	raw, err := json.Marshal(normalized)
	if err != nil {
		return WidgetPreferences{}, err
	}
	result := s.db.Model(&model.User{}).Where("id = ?", userID).Update("widgets", string(raw))
	if result.Error != nil {
		return WidgetPreferences{}, result.Error
	}
	if result.RowsAffected == 0 {
		return WidgetPreferences{}, ErrNotFound
	}
	return normalized, nil
}

func normalizeWidgetPreferences(prefs WidgetPreferences) (WidgetPreferences, error) {
	if len(prefs.Items) > len(widgetOrder) {
		return WidgetPreferences{}, fmt.Errorf("%w: 组件数量过多", ErrBadRequest)
	}
	allowed := map[string]bool{}
	for _, kind := range widgetOrder {
		allowed[kind] = true
	}
	seen := map[string]bool{}
	items := make([]WidgetPreference, 0, len(widgetOrder))
	for _, item := range prefs.Items {
		if !allowed[item.Type] || seen[item.Type] {
			return WidgetPreferences{}, fmt.Errorf("%w: 首页组件不合法", ErrBadRequest)
		}
		seen[item.Type] = true
		item.Settings.Location = strings.TrimSpace(item.Settings.Location)
		item.Settings.RSSURL = strings.TrimSpace(item.Settings.RSSURL)
		if utf8.RuneCountInString(item.Settings.Location) > 64 {
			return WidgetPreferences{}, ErrBadRequest
		}
		if item.Settings.RSSURL != "" {
			if _, err := normalizeURL(item.Settings.RSSURL); err != nil {
				return WidgetPreferences{}, fmt.Errorf("%w: RSS 地址不合法", ErrBadRequest)
			}
		}
		if item.Settings.Latitude != nil && (*item.Settings.Latitude < -90 || *item.Settings.Latitude > 90) {
			return WidgetPreferences{}, fmt.Errorf("%w: 纬度不合法", ErrBadRequest)
		}
		if item.Settings.Longitude != nil && (*item.Settings.Longitude < -180 || *item.Settings.Longitude > 180) {
			return WidgetPreferences{}, fmt.Errorf("%w: 经度不合法", ErrBadRequest)
		}
		if item.Enabled && item.Type == WidgetWeather &&
			(item.Settings.Location == "" || item.Settings.Latitude == nil || item.Settings.Longitude == nil) {
			return WidgetPreferences{}, fmt.Errorf("%w: 请先设置天气位置", ErrBadRequest)
		}
		if item.Enabled && item.Type == WidgetRSS && item.Settings.RSSURL == "" {
			return WidgetPreferences{}, fmt.Errorf("%w: 请先填写 RSS 地址", ErrBadRequest)
		}
		items = append(items, item)
	}
	for _, kind := range widgetOrder {
		if !seen[kind] {
			items = append(items, WidgetPreference{Type: kind})
		}
	}
	return WidgetPreferences{Items: items}, nil
}

func (s *WidgetService) Data(ctx context.Context, userID uint) (WidgetData, error) {
	prefs, err := s.Preferences(userID)
	if err != nil {
		return WidgetData{}, err
	}
	byType := map[string]WidgetPreference{}
	for _, item := range prefs.Items {
		byType[item.Type] = item
	}
	data := WidgetData{
		Todos:     []model.CalendarEvent{},
		Recent:    []WidgetLink{},
		Favorites: []WidgetLink{},
		Visits:    []VisitStat{},
	}

	categories, err := NewCategoryService(s.db).ListVisible(&userID)
	if err != nil {
		return WidgetData{}, err
	}
	visible := map[uint]WidgetLink{}
	for _, category := range categories {
		for _, link := range category.Links {
			visible[link.ID] = WidgetLink{
				ID: link.ID, Name: link.Name, URL: link.URL, Description: link.Description,
				Icon: link.Icon, Sort: link.Sort, OwnerID: link.OwnerID, CategoryName: category.Name,
				Envs: link.Envs, Params: link.Params, ParamValues: link.ParamValues,
			}
		}
	}

	today := time.Now().Format("2006-01-02")
	events, err := NewCalendarService(s.db).List(&userID)
	if err != nil {
		return WidgetData{}, err
	}
	for _, event := range events {
		if event.Kind != "todo" || event.EventDate == "" || event.EventDate < today {
			continue
		}
		data.Todos = append(data.Todos, event)
	}
	sort.Slice(data.Todos, func(i, j int) bool {
		if data.Todos[i].EventDate == data.Todos[j].EventDate {
			return data.Todos[i].StartTime < data.Todos[j].StartTime
		}
		return data.Todos[i].EventDate < data.Todos[j].EventDate
	})
	if len(data.Todos) > 6 {
		data.Todos = data.Todos[:6]
	}

	var visits []model.LinkVisit
	if err := s.db.Where("user_id = ?", userID).Order("last_visited_at desc, link_id asc").Find(&visits).Error; err != nil {
		return WidgetData{}, err
	}
	for _, visit := range visits {
		if link, ok := visible[visit.LinkID]; ok {
			data.Visits = append(data.Visits, VisitStat{LinkID: visit.LinkID, LastVisitedAt: visit.LastVisitedAt, Count: visit.Count})
			if len(data.Recent) < 8 {
				data.Recent = append(data.Recent, link)
			}
		}
	}

	favoriteIDs, err := NewLinkService(s.db).ListFavoriteIDs(userID)
	if err != nil {
		return WidgetData{}, err
	}
	for _, id := range favoriteIDs {
		if link, ok := visible[id]; ok {
			data.Favorites = append(data.Favorites, link)
		}
	}

	var wg sync.WaitGroup
	if item := byType[WidgetWeather]; item.Enabled {
		wg.Add(1)
		go func() {
			defer wg.Done()
			weather, err := s.weather(ctx, item)
			if err != nil {
				slog.Warn("天气组件请求失败", "err", err)
				data.WeatherError = "天气服务暂时不可用，请稍后重试。"
				return
			}
			data.Weather = weather
		}()
	}
	if item := byType[WidgetRSS]; item.Enabled {
		wg.Add(1)
		go func() {
			defer wg.Done()
			rss, err := s.rss(ctx, item.Settings.RSSURL)
			if err != nil {
				slog.Warn("RSS 组件请求失败", "err", err)
				data.RSSError = "RSS 拉取失败，请检查地址或稍后重试。"
				return
			}
			data.RSS = rss
		}()
	}
	wg.Wait()
	return data, nil
}

func (s *WidgetService) Visit(userID, linkID uint) error {
	var link model.Link
	err := s.db.First(&link, linkID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if !link.Enabled || (link.OwnerID != nil && *link.OwnerID != userID) {
		return ErrNotFound
	}
	now := time.Now()
	row := model.LinkVisit{UserID: userID, LinkID: linkID, LastVisitedAt: now, Count: 1}
	return s.db.Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "user_id"}, {Name: "link_id"}},
		DoUpdates: clause.Assignments(map[string]any{
			"last_visited_at": now,
			"count":           gorm.Expr("count + 1"),
		}),
	}).Create(&row).Error
}

// ClearVisits 清空当前用户的全部最近访问记录，不影响链接和收藏。
func (s *WidgetService) ClearVisits(userID uint) (int64, error) {
	result := s.db.Where("user_id = ?", userID).Delete(&model.LinkVisit{})
	return result.RowsAffected, result.Error
}

// DeleteVisit 从当前用户的最近访问中移除一条链接。
func (s *WidgetService) DeleteVisit(userID, linkID uint) error {
	result := s.db.Where("user_id = ? AND link_id = ?", userID, linkID).Delete(&model.LinkVisit{})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *WidgetService) SearchWeather(ctx context.Context, query string) ([]WeatherPlace, error) {
	query = strings.TrimSpace(query)
	if query == "" || utf8.RuneCountInString(query) > 64 {
		return nil, ErrBadRequest
	}
	values := url.Values{}
	values.Set("name", query)
	values.Set("count", "6")
	values.Set("language", "zh")
	values.Set("format", "json")
	endpoint := "https://geocoding-api.open-meteo.com/v1/search?" + values.Encode()
	var payload struct {
		Results []WeatherPlace `json:"results"`
	}
	if err := s.getJSON(ctx, endpoint, &payload); err != nil {
		return nil, err
	}
	if payload.Results == nil {
		payload.Results = []WeatherPlace{}
	}
	return payload.Results, nil
}

func (s *WidgetService) weather(ctx context.Context, item WidgetPreference) (*WeatherWidget, error) {
	if item.Settings.Latitude == nil || item.Settings.Longitude == nil {
		return nil, fmt.Errorf("天气位置不完整")
	}
	key := fmt.Sprintf("%.4f,%.4f", *item.Settings.Latitude, *item.Settings.Longitude)
	s.cacheMu.Lock()
	if row, ok := s.weatherCache[key]; ok && time.Since(row.at) < 15*time.Minute {
		s.cacheMu.Unlock()
		value := row.data
		value.Location = item.Settings.Location
		return &value, nil
	}
	s.cacheMu.Unlock()

	endpoint := fmt.Sprintf(
		"https://wttr.in/%.4f,%.4f?format=j1&lang=zh",
		*item.Settings.Latitude,
		*item.Settings.Longitude,
	)
	var payload struct {
		Current []struct {
			Temperature string `json:"temp_C"`
			Code        string `json:"weatherCode"`
		} `json:"current_condition"`
		Weather []struct {
			High string `json:"maxtempC"`
			Low  string `json:"mintempC"`
		} `json:"weather"`
	}
	if err := s.getJSON(ctx, endpoint, &payload); err != nil {
		return nil, err
	}
	if len(payload.Current) == 0 {
		return nil, fmt.Errorf("天气响应为空")
	}
	temperature, err := strconv.ParseFloat(payload.Current[0].Temperature, 64)
	if err != nil {
		return nil, fmt.Errorf("天气温度格式不正确")
	}
	row := WeatherWidget{
		Location: item.Settings.Location, Condition: wttrCondition(payload.Current[0].Code),
		Temperature: temperature,
		UpdatedAt:   time.Now().Format(time.RFC3339),
	}
	if len(payload.Weather) > 0 {
		row.High, _ = strconv.ParseFloat(payload.Weather[0].High, 64)
		row.Low, _ = strconv.ParseFloat(payload.Weather[0].Low, 64)
	}
	s.cacheMu.Lock()
	if len(s.weatherCache) >= 64 {
		for cacheKey, cached := range s.weatherCache {
			if time.Since(cached.at) >= 15*time.Minute {
				delete(s.weatherCache, cacheKey)
			}
		}
		if len(s.weatherCache) >= 64 {
			s.weatherCache = map[string]cachedWeather{}
		}
	}
	s.weatherCache[key] = cachedWeather{at: time.Now(), data: row}
	s.cacheMu.Unlock()
	return &row, nil
}

func (s *WidgetService) rss(ctx context.Context, rawURL string) (*RSSWidget, error) {
	s.cacheMu.Lock()
	if row, ok := s.rssCache[rawURL]; ok && time.Since(row.at) < 10*time.Minute {
		s.cacheMu.Unlock()
		value := row.data
		return &value, nil
	}
	s.cacheMu.Unlock()

	body, err := s.get(ctx, rawURL)
	if err != nil {
		return nil, err
	}
	feed, err := parseRSSFeed(body)
	if err != nil {
		return nil, err
	}
	s.cacheMu.Lock()
	if len(s.rssCache) >= 64 {
		for cacheKey, cached := range s.rssCache {
			if time.Since(cached.at) >= 10*time.Minute {
				delete(s.rssCache, cacheKey)
			}
		}
		if len(s.rssCache) >= 64 {
			s.rssCache = map[string]cachedRSS{}
		}
	}
	s.rssCache[rawURL] = cachedRSS{at: time.Now(), data: *feed}
	s.cacheMu.Unlock()
	return feed, nil
}

func (s *WidgetService) getJSON(ctx context.Context, endpoint string, target any) error {
	body, err := s.get(ctx, endpoint)
	if err != nil {
		return err
	}
	if err := json.Unmarshal(body, target); err != nil {
		return fmt.Errorf("解析外部数据失败")
	}
	return nil
}

func (s *WidgetService) get(ctx context.Context, endpoint string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/json, application/rss+xml, application/atom+xml, application/xml, text/xml")
	res, err := s.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("外部服务返回 %d", res.StatusCode)
	}
	return readExternalBody(res.Body)
}

func parseRSSFeed(body []byte) (*RSSWidget, error) {
	var doc struct {
		Channel struct {
			Title string `xml:"title"`
			Items []struct {
				Title   string `xml:"title"`
				Link    string `xml:"link"`
				PubDate string `xml:"pubDate"`
			} `xml:"item"`
		} `xml:"channel"`
		Title   string `xml:"title"`
		Entries []struct {
			Title string `xml:"title"`
			Links []struct {
				Href string `xml:"href,attr"`
				Rel  string `xml:"rel,attr"`
				Type string `xml:"type,attr"`
			} `xml:"link"`
			Published string `xml:"published"`
			Updated   string `xml:"updated"`
		} `xml:"entry"`
	}
	if err := xml.Unmarshal(body, &doc); err != nil {
		return nil, fmt.Errorf("RSS 格式不正确")
	}
	feed := RSSWidget{Items: []RSSItem{}}
	if strings.TrimSpace(doc.Channel.Title) != "" || len(doc.Channel.Items) > 0 {
		feed.Title = strings.TrimSpace(doc.Channel.Title)
		for _, item := range doc.Channel.Items {
			addRSSItem(&feed, item.Title, item.Link, item.PubDate)
		}
	} else {
		feed.Title = strings.TrimSpace(doc.Title)
		for _, entry := range doc.Entries {
			link := ""
			for _, candidate := range entry.Links {
				if candidate.Rel == "" || candidate.Rel == "alternate" {
					link = candidate.Href
					if candidate.Type == "text/html" {
						break
					}
				}
			}
			published := entry.Published
			if strings.TrimSpace(published) == "" {
				published = entry.Updated
			}
			addRSSItem(&feed, entry.Title, link, published)
		}
	}
	if feed.Title == "" {
		feed.Title = "RSS"
	}
	if len(feed.Items) == 0 {
		return nil, fmt.Errorf("RSS 没有条目")
	}
	return &feed, nil
}

func addRSSItem(feed *RSSWidget, title, rawURL, published string) {
	if len(feed.Items) >= 6 {
		return
	}
	title = strings.TrimSpace(title)
	safeURL, err := normalizeURL(rawURL)
	if title == "" || err != nil {
		return
	}
	feed.Items = append(feed.Items, RSSItem{
		Title: title, URL: safeURL, Published: normalizeRSSDate(published),
	})
}

func normalizeRSSDate(raw string) string {
	raw = strings.TrimSpace(raw)
	for _, layout := range []string{time.RFC3339, time.RFC1123Z, time.RFC1123} {
		if parsed, err := time.Parse(layout, raw); err == nil {
			return parsed.Format("2006-01-02 15:04")
		}
	}
	if runes := []rune(raw); len(runes) > 32 {
		return string(runes[:32])
	}
	return raw
}

func wttrCondition(code string) string {
	value, _ := strconv.Atoi(code)
	switch value {
	case 113:
		return "晴"
	case 116:
		return "局部多云"
	case 119, 122:
		return "多云"
	case 143, 248, 260:
		return "雾"
	case 176, 263, 266, 293, 296, 353:
		return "小雨"
	case 299, 302, 305, 308, 356, 359:
		return "雨"
	case 179, 182, 185, 281, 284, 311, 314, 317, 320, 362, 365, 374, 377:
		return "雨夹雪"
	case 200, 386, 389:
		return "雷雨"
	case 227, 230, 323, 326, 329, 332, 335, 338, 368, 371, 392, 395:
		return "雪"
	default:
		return "天气"
	}
}
