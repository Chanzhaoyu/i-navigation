package service

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

// FeedService 拉取并缓存日历订阅。
// holiday-cn 是 NateScarlet/holiday-cn：days[].isOffDay 为 true 表示放假，false 表示调休上班。
// 默认地址见 seed，形如 https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master ，同步时再拼 /2026.json。
type FeedService struct {
	db     *gorm.DB
	client *http.Client
}

const (
	BuiltinHolidayFeedName = "中国法定节假日"
	BuiltinHolidayFeedURL  = "https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master"
)

// EnsureBuiltinHolidayFeed 是运行时自愈入口：不只依赖启动 seed，
// 每次读取或同步订阅前都会确认内置项仍在且处于启用状态。
func EnsureBuiltinHolidayFeed(db *gorm.DB) error {
	var row model.CalendarFeed
	err := db.Where("kind = ?", "holiday-cn").Order("id asc").First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		row = model.CalendarFeed{
			Name:    BuiltinHolidayFeedName,
			URL:     BuiltinHolidayFeedURL,
			Kind:    "holiday-cn",
			Builtin: true,
			Enabled: true,
		}
		if err := db.Select("Name", "URL", "Kind", "Builtin", "Enabled").Create(&row).Error; err != nil {
			return err
		}
		slog.Info("已恢复默认节假日订阅", "url", row.URL)
		return nil
	}
	if err != nil {
		return err
	}
	return db.Model(&row).Updates(map[string]any{
		"builtin": true,
		"enabled": true,
	}).Error
}

func NewFeedService(db *gorm.DB) *FeedService {
	return &FeedService{
		db:     db,
		client: newSafeHTTPClient(8 * time.Second),
	}
}

// Run 先立刻同步一次，之后每 6 小时再同步。
// goroutine 类似 setInterval，但要自己听 ctx 结束，否则进程退出时它还在跑。
func (s *FeedService) Run(ctx context.Context) {
	s.SyncAll(ctx)
	ticker := time.NewTicker(6 * time.Hour)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			s.SyncAll(ctx)
		}
	}
}

func (s *FeedService) List() ([]model.CalendarFeed, error) {
	if err := EnsureBuiltinHolidayFeed(s.db); err != nil {
		return nil, err
	}
	var rows []model.CalendarFeed
	if err := s.db.Order("id asc").Find(&rows).Error; err != nil {
		return nil, err
	}
	if rows == nil {
		rows = []model.CalendarFeed{}
	}
	return rows, nil
}

func (s *FeedService) Get(id uint) (model.CalendarFeed, error) {
	var row model.CalendarFeed
	err := s.db.First(&row, id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return model.CalendarFeed{}, ErrNotFound
	}
	return row, err
}

func (s *FeedService) Create(name, rawURL, kind string) (model.CalendarFeed, error) {
	name, err := cleanName(name, 64)
	if err != nil {
		return model.CalendarFeed{}, err
	}
	if kind == "holiday-cn" {
		return model.CalendarFeed{}, fmt.Errorf("%w: 中国法定节假日由系统内置", ErrBadRequest)
	}
	if kind != "ics" && kind != "holiday-json" {
		return model.CalendarFeed{}, ErrBadRequest
	}
	if _, err := normalizeURL(rawURL); err != nil {
		return model.CalendarFeed{}, err
	}
	row := model.CalendarFeed{Name: name, URL: strings.TrimSpace(rawURL), Kind: kind, Enabled: true}
	if err := s.db.Select("Name", "URL", "Kind", "Enabled").Create(&row).Error; err != nil {
		return model.CalendarFeed{}, err
	}
	return row, nil
}

func (s *FeedService) Delete(id uint) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		var feed model.CalendarFeed
		err := tx.First(&feed, id).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		if err != nil {
			return err
		}
		if feed.Builtin {
			return ErrBuiltinFeed
		}
		if err := tx.Where("feed_id = ?", id).Delete(&model.FeedItem{}).Error; err != nil {
			return err
		}
		return tx.Delete(&feed).Error
	})
}

func (s *FeedService) Items(year int) ([]model.FeedItem, error) {
	prefix := fmt.Sprintf("%04d-", year)
	var rows []model.FeedItem
	err := s.db.Where("date LIKE ?", prefix+"%").Order("date asc, id asc").Find(&rows).Error
	if err != nil {
		return nil, err
	}
	if rows == nil {
		rows = []model.FeedItem{}
	}
	return rows, nil
}

func (s *FeedService) SyncAll(ctx context.Context) {
	if err := EnsureBuiltinHolidayFeed(s.db); err != nil {
		slog.Error("恢复内置订阅失败", "err", err)
		return
	}
	var feeds []model.CalendarFeed
	if err := s.db.Where("enabled = ?", true).Find(&feeds).Error; err != nil {
		slog.Error("读取订阅失败", "err", err)
		return
	}
	for _, feed := range feeds {
		if err := s.Sync(ctx, feed.ID); err != nil {
			slog.Warn("同步订阅失败", "id", feed.ID, "err", err)
		}
	}
}

func (s *FeedService) Sync(ctx context.Context, id uint) error {
	var feed model.CalendarFeed
	if err := s.db.First(&feed, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return err
	}
	items, years, err := s.fetch(ctx, feed)
	now := time.Now()
	updates := map[string]any{"last_fetched_at": now, "last_error": ""}
	if err != nil {
		updates["last_error"] = err.Error()
		if len(years) == 0 {
			_ = s.db.Model(&feed).Updates(updates).Error
			return err
		}
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		q := tx.Where("feed_id = ?", feed.ID)
		if len(years) > 0 {
			// 按成功拉取的年份替换，保留网络失败年份及往年的缓存。
			prefixes := make([]string, 0, len(years))
			for _, year := range years {
				prefixes = append(prefixes, fmt.Sprintf("%04d", year))
			}
			q = q.Where("substr(date, 1, 4) IN ?", prefixes)
		}
		if err := q.Delete(&model.FeedItem{}).Error; err != nil {
			return err
		}
		for i := range items {
			items[i].FeedID = feed.ID
		}
		if len(items) > 0 {
			if err := tx.CreateInBatches(&items, 100).Error; err != nil {
				return err
			}
		}
		return tx.Model(&feed).Updates(updates).Error
	})
}

func (s *FeedService) fetch(ctx context.Context, feed model.CalendarFeed) ([]model.FeedItem, []int, error) {
	switch feed.Kind {
	case "ics":
		body, err := s.get(ctx, feed.URL)
		if err != nil {
			return nil, nil, err
		}
		items, err := parseICS(string(body))
		return items, nil, err
	case "holiday-json":
		body, err := s.get(ctx, feed.URL)
		if err != nil {
			return nil, nil, err
		}
		items, err := parseHolidayJSON(body)
		return items, nil, err
	case "holiday-cn":
		year := time.Now().Year()
		var all []model.FeedItem
		var years []int
		var failures []error
		for _, y := range []int{year, year + 1} {
			body, err := s.get(ctx, strings.TrimRight(feed.URL, "/")+"/"+fmt.Sprintf("%d.json", y))
			if err != nil {
				failures = append(failures, fmt.Errorf("%d: %w", y, err))
				continue
			}
			items, err := parseHolidayJSON(body)
			if err != nil {
				failures = append(failures, fmt.Errorf("%d: %w", y, err))
				continue
			}
			all = append(all, items...)
			years = append(years, y)
		}
		return all, years, errors.Join(failures...)
	default:
		return nil, nil, ErrBadRequest
	}
}

func (s *FeedService) get(ctx context.Context, rawURL string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, err
	}
	res, err := s.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	body, err := readExternalBody(res.Body)
	if err != nil {
		return nil, err
	}
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("订阅返回 %d", res.StatusCode)
	}
	return body, nil
}

func parseHolidayJSON(body []byte) ([]model.FeedItem, error) {
	var payload struct {
		Days *[]struct {
			Name     string `json:"name"`
			Date     string `json:"date"`
			IsOffDay bool   `json:"isOffDay"`
		} `json:"days"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, err
	}
	if payload.Days == nil {
		return nil, fmt.Errorf("节假日响应缺少 days 数组")
	}
	out := make([]model.FeedItem, 0, len(*payload.Days))
	for _, day := range *payload.Days {
		if _, err := time.Parse("2006-01-02", day.Date); err != nil {
			return nil, fmt.Errorf("节假日日期不合法: %s", day.Date)
		}
		off := day.IsOffDay
		out = append(out, model.FeedItem{Date: day.Date, Title: day.Name, IsOff: &off})
	}
	return out, nil
}

// parseICS 只取全天或带时间的 VEVENT 的开始日和摘要，够节假日和简单订阅用。
func parseICS(text string) ([]model.FeedItem, error) {
	var out []model.FeedItem
	text = strings.ReplaceAll(text, "\r\n", "\n")
	text = strings.ReplaceAll(strings.ReplaceAll(text, "\n ", ""), "\n\t", "")
	scanner := bufio.NewScanner(strings.NewReader(text))
	scanner.Buffer(make([]byte, 4096), 2<<20)
	var summary, start string
	inEvent := false
	calendarSeen, calendarEnded := false, false
	flush := func() {
		if start == "" {
			summary, start = "", ""
			return
		}
		date := start
		if len(date) >= 8 && !strings.Contains(date, "-") {
			date = date[0:4] + "-" + date[4:6] + "-" + date[6:8]
		}
		if len(date) >= 10 {
			date = date[:10]
		}
		if _, err := time.Parse("2006-01-02", date); err == nil {
			title := summary
			if title == "" {
				title = "日程"
			}
			out = append(out, model.FeedItem{Date: date, Title: title})
		}
		summary, start = "", ""
	}
	for scanner.Scan() {
		line := strings.TrimRight(scanner.Text(), "\r")
		switch {
		case line == "BEGIN:VCALENDAR":
			calendarSeen = true
		case line == "END:VCALENDAR":
			calendarEnded = true
		case line == "BEGIN:VEVENT":
			inEvent = true
			summary, start = "", ""
		case line == "END:VEVENT":
			if inEvent {
				flush()
			}
			inEvent = false
		case inEvent && strings.HasPrefix(line, "SUMMARY:"):
			summary = strings.NewReplacer(`\\`, `\`, `\n`, "\n", `\N`, "\n", `\,`, ",", `\;`, ";").Replace(line[len("SUMMARY:"):])
		case inEvent && strings.HasPrefix(line, "DTSTART"):
			if idx := strings.LastIndex(line, ":"); idx >= 0 {
				start = line[idx+1:]
			}
		}
	}
	if err := scanner.Err(); err != nil {
		return nil, err
	}
	if !calendarSeen || !calendarEnded || inEvent {
		return nil, fmt.Errorf("ICS 日历不完整")
	}
	return out, nil
}
