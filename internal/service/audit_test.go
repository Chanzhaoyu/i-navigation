package service

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
	"github.com/Chanzhaoyu/i-navigation/internal/database"
	"github.com/Chanzhaoyu/i-navigation/internal/model"
)

func TestPasswordByteLimits(t *testing.T) {
	for _, password := range []string{"short", strings.Repeat("a", 73), strings.Repeat("字", 25)} {
		t.Run(fmt.Sprintf("%d_bytes", len(password)), func(t *testing.T) {
			s := &AuthService{}
			if _, err := s.CreateUser("tester", password, model.RoleUser); !errors.Is(err, ErrBadRequest) {
				t.Fatalf("create: %v", err)
			}
			if _, err := s.ChangePassword(1, "old-password", password, SessionClient{}); !errors.Is(err, ErrBadRequest) {
				t.Fatalf("change: %v", err)
			}
			if err := s.ResetPassword(1, password); !errors.Is(err, ErrBadRequest) {
				t.Fatalf("reset: %v", err)
			}
		})
	}
	for _, password := range []string{"123456", strings.Repeat("a", 72), strings.Repeat("字", 24)} {
		if err := validatePassword(password); err != nil {
			t.Fatalf("valid %d-byte password rejected: %v", len(password), err)
		}
	}
}

type auditTransport func(*http.Request) (*http.Response, error)

func (f auditTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestHolidayPartialSyncPreservesFailedYear(t *testing.T) {
	db, err := database.Open(&config.Config{Env: "production", DatabasePath: filepath.Join(t.TempDir(), "feeds.db")})
	if err != nil {
		t.Fatal(err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = sqlDB.Close() })
	if err := database.Migrate(db); err != nil {
		t.Fatal(err)
	}
	feed := model.CalendarFeed{Name: "holiday", URL: "https://example.com", Kind: "holiday-cn", Enabled: true}
	if err := db.Create(&feed).Error; err != nil {
		t.Fatal(err)
	}
	year := time.Now().Year()
	for _, y := range []int{year - 1, year, year + 1} {
		if err := db.Create(&model.FeedItem{FeedID: feed.ID, Date: fmt.Sprintf("%d-01-01", y), Title: "cached"}).Error; err != nil {
			t.Fatal(err)
		}
	}
	s := NewFeedService(db)
	s.client = &http.Client{Transport: auditTransport(func(r *http.Request) (*http.Response, error) {
		status, body := http.StatusServiceUnavailable, "unavailable"
		if strings.HasSuffix(r.URL.Path, fmt.Sprintf("/%d.json", year)) {
			status, body = http.StatusOK, fmt.Sprintf(`{"days":[{"name":"updated","date":"%d-01-01","isOffDay":true}]}`, year)
		}
		return &http.Response{StatusCode: status, Body: io.NopCloser(strings.NewReader(body)), Header: make(http.Header)}, nil
	})}
	if err := s.Sync(context.Background(), feed.ID); err != nil {
		t.Fatal(err)
	}
	var items []model.FeedItem
	if err := db.Where("feed_id = ?", feed.ID).Order("date").Find(&items).Error; err != nil {
		t.Fatal(err)
	}
	if len(items) != 3 || items[0].Title != "cached" || items[1].Title != "updated" || items[2].Title != "cached" {
		t.Fatalf("cached year was lost or successful year duplicated: %#v", items)
	}
	if err := db.First(&feed, feed.ID).Error; err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(feed.LastError, fmt.Sprint(year+1)) {
		t.Fatalf("partial failure was hidden: %q", feed.LastError)
	}
}

func TestExternalBodyLimit(t *testing.T) {
	for _, n := range []int{2 << 20, (2 << 20) + 1} {
		body, err := readExternalBody(strings.NewReader(strings.Repeat("x", n)))
		if n == 2<<20 {
			if err != nil || len(body) != n {
				t.Fatalf("at limit: %d %v", len(body), err)
			}
		} else if err == nil {
			t.Fatal("oversized response was silently truncated")
		}
	}
}

func TestFeedRejectsInvalidPayloads(t *testing.T) {
	for _, body := range []string{`{}`, `{"days":null}`, `{"days":[{"date":"bad"}]}`} {
		if _, err := parseHolidayJSON([]byte(body)); err == nil {
			t.Fatalf("invalid holiday payload accepted: %s", body)
		}
	}
	for _, body := range []string{"<html>unavailable</html>", "BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20260101\n"} {
		if _, err := parseICS(body); err == nil {
			t.Fatal("incomplete ICS accepted")
		}
	}
	items, err := parseICS("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Hello\\,\r\n world\r\nDTSTART;VALUE=DATE:20260101\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n")
	if err != nil || len(items) != 1 || items[0].Title != "Hello,world" {
		t.Fatalf("folded ICS: %#v %v", items, err)
	}
}

func TestClockRequiresDigits(t *testing.T) {
	for _, input := range []string{"+1:00", "01:+1", "-0:00", "24:00", "12:60"} {
		if validClock(input) {
			t.Fatalf("invalid clock accepted: %q", input)
		}
	}
	for _, input := range []string{"00:00", "23:59"} {
		if !validClock(input) {
			t.Fatalf("valid clock rejected: %q", input)
		}
	}
}

func TestSelectParameterRejectsUnrenderableOptions(t *testing.T) {
	for _, options := range [][]string{{""}, {"   "}, {"a", "a"}} {
		_, err := checkParams([]string{"https://example.com?q={{q}}"}, []ParamInput{{Key: "q", Type: "select", Options: options}})
		if !errors.Is(err, ErrBadRequest) {
			t.Fatalf("invalid options accepted: %#v, %v", options, err)
		}
	}
}

func TestAtomArticleLinkAndDate(t *testing.T) {
	feed, err := parseRSSFeed([]byte(`<feed xmlns="http://www.w3.org/2005/Atom"><title>Feed</title>
<entry><title>Article</title>
<link rel="self" href="https://example.com/feed/entry.xml"/>
<link rel="alternate" type="text/html" href="https://example.com/article"/>
<link rel="alternate" type="application/json" href="https://example.com/article.json"/>
<published>2026-11-16T08:00:00Z</published><updated>2026-11-17T09:00:00Z</updated></entry>
<entry><title>Updated only</title><link href="https://example.com/updated"/>
<updated>2026-11-17T09:00:00Z</updated></entry></feed>`))
	if err != nil {
		t.Fatal(err)
	}
	if len(feed.Items) != 2 || feed.Items[0].URL != "https://example.com/article" ||
		feed.Items[0].Published != "2026-11-16 08:00" || feed.Items[1].Published != "2026-11-17 09:00" {
		t.Fatalf("unexpected Atom items: %#v", feed.Items)
	}
}

func TestWeatherCacheUsesCurrentLocationLabel(t *testing.T) {
	s := NewWidgetService(nil)
	s.weatherCache["31.2300,121.4700"] = cachedWeather{
		at: time.Now(), data: WeatherWidget{Location: "另一个人的地点", Temperature: 20},
	}
	lat, lon := 31.23, 121.47
	weather, err := s.weather(context.Background(), WidgetPreference{Settings: WidgetSettings{
		Location: "我的地点", Latitude: &lat, Longitude: &lon,
	}})
	if err != nil {
		t.Fatal(err)
	}
	if weather.Location != "我的地点" || weather.Temperature != 20 {
		t.Fatalf("unexpected cached weather: %#v", weather)
	}
	if s.weatherCache["31.2300,121.4700"].data.Location != "另一个人的地点" {
		t.Fatal("cache was mutated by a reader")
	}
}

func TestBookmarkFolderStackIncludesIgnoredFolders(t *testing.T) {
	doc, err := parseBookmarksHTML([]byte(`<DL><p>
<DT><H3>Work</H3><DL><p>
  <DT><H3>Bookmarks Bar</H3><DL><p>
    <DT><A HREF="https://example.com/a">A</A>
  </DL><p>
  <DT><A HREF="https://example.com/b">B</A>
</DL><p>
<DT><A HREF="https://example.com/c">C</A>
</DL><p>`))
	if err != nil {
		t.Fatal(err)
	}
	if len(doc.Categories) != 2 || doc.Categories[0].Name != "Work" ||
		len(doc.Categories[0].Links) != 2 || doc.Categories[1].Name != "导入的书签" ||
		doc.Categories[1].Links[0].Name != "C" {
		t.Fatalf("folder hierarchy was lost: %#v", doc.Categories)
	}
}
