package service

import (
	"encoding/json"
	"io"
	"net/http"
	"time"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

// 外部接口失败时用这些句子，保证首页不是空白。
var fallbackQuotes = []struct{ Text, From string }{
	{"青箬笠，绿蓑衣，斜风细雨不须归。", "张志和"},
	{"纸上得来终觉浅，绝知此事要躬行。", "陆游"},
	{"慢慢来，比较快。", "拾贰"},
	{"把常去的地方，放在顺手的位置。", "拾贰"},
}

// QuoteService 按自然日缓存一句文案。
// client 和 endpoint 可以在测试里换掉，避免单测打到公网。这不是一套插件框架，只是两个字段。
type QuoteService struct {
	db       *gorm.DB
	client   *http.Client
	endpoint string
	now      func() time.Time
}

func NewQuoteService(db *gorm.DB) *QuoteService {
	return &QuoteService{
		db:       db,
		client:   &http.Client{Timeout: 3 * time.Second},
		endpoint: "https://v1.hitokoto.cn/?encode=json",
		now:      time.Now,
	}
}

type Quote struct {
	Text   string `json:"text"`
	From   string `json:"from"`
	Source string `json:"source"`
	Date   string `json:"date"`
}

func (s *QuoteService) Today() (Quote, error) {
	day := s.now().Format("2006-01-02")
	var cached model.DailyQuote
	err := s.db.First(&cached, "date = ?", day).Error
	if err == nil {
		return Quote{Text: cached.Text, From: cached.From, Source: cached.Source, Date: day}, nil
	}
	if err != gorm.ErrRecordNotFound {
		return Quote{}, err
	}
	quote := s.fetchOrFallback(day)
	row := model.DailyQuote{Date: day, Text: quote.Text, From: quote.From, Source: quote.Source}
	if err := s.db.Create(&row).Error; err != nil {
		// 并发下两个请求可能同时插入。查到已有的就用已有的。
		if err2 := s.db.First(&cached, "date = ?", day).Error; err2 == nil {
			return Quote{Text: cached.Text, From: cached.From, Source: cached.Source, Date: day}, nil
		}
		return Quote{}, err
	}
	return quote, nil
}

func (s *QuoteService) fetchOrFallback(day string) Quote {
	req, err := http.NewRequest(http.MethodGet, s.endpoint, nil)
	if err != nil {
		return s.fallback(day)
	}
	res, err := s.client.Do(req)
	if err != nil {
		return s.fallback(day)
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil || res.StatusCode != http.StatusOK {
		return s.fallback(day)
	}
	var payload struct {
		Hitokoto string `json:"hitokoto"`
		From     string `json:"from"`
	}
	if err := json.Unmarshal(body, &payload); err != nil || payload.Hitokoto == "" {
		return s.fallback(day)
	}
	return Quote{Text: payload.Hitokoto, From: payload.From, Source: "hitokoto", Date: day}
}

func (s *QuoteService) fallback(day string) Quote {
	// 用日期挑一句，同一天刷新页面不会变。
	index := int(s.now().YearDay()) % len(fallbackQuotes)
	item := fallbackQuotes[index]
	return Quote{Text: item.Text, From: item.From, Source: "fallback", Date: day}
}
