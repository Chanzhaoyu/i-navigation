package integration

import (
	"net/http"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/Chanzhaoyu/i-navigation/internal/router"
	"github.com/Chanzhaoyu/i-navigation/internal/seed"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

func TestWidgetPreferencesAndRecentVisit(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cfg, db := openTestDB(t)
	if err := seed.EnsureAdmin(db, cfg.AdminUsername, cfg.AdminPassword); err != nil {
		t.Fatal(err)
	}
	engine := router.New(cfg, db)
	_, _, data := do(t, engine, http.MethodPost, "/api/auth/login", "", `{"username":"admin","password":"admin123"}`)
	var login model.LoginResult
	mustJSON(t, data, &login)
	if err := db.Exec("UPDATE users SET widgets = NULL WHERE id = ?", login.User.ID).Error; err != nil {
		t.Fatal(err)
	}

	_, _, data = do(t, engine, http.MethodGet, "/api/me/widgets", login.Token, "")
	var prefs service.WidgetPreferences
	mustJSON(t, data, &prefs)
	if len(prefs.Items) != 5 || !prefs.Items[0].Enabled {
		t.Fatalf("unexpected default widgets: %#v", prefs)
	}

	_, _, data = do(t, engine, http.MethodPut, "/api/me/widgets", login.Token, `{
		"items": [
			{"type":"recent","enabled":true},
			{"type":"todo","enabled":false},
			{"type":"random","enabled":true},
			{"type":"weather","enabled":false},
			{"type":"rss","enabled":false,"settings":{"rssUrl":"https://example.com/feed.xml"}}
		]
	}`)
	mustJSON(t, data, &prefs)
	if prefs.Items[0].Type != "recent" || prefs.Items[1].Type != "todo" {
		t.Fatalf("widget order was not saved: %#v", prefs)
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/admin/categories", login.Token, `{"name":"工具"}`)
	var category model.CategoryDTO
	mustJSON(t, data, &category)
	_, _, data = do(t, engine, http.MethodPost, "/api/admin/links", login.Token, `{
		"categoryId": `+id(category.ID)+`,
		"name": "Example",
		"url": "https://example.com"
	}`)
	var link model.LinkDTO
	mustJSON(t, data, &link)
	do(t, engine, http.MethodPost, "/api/me/visits", login.Token, `{"linkId":`+id(link.ID)+`}`)
	do(t, engine, http.MethodPost, "/api/me/visits", login.Token, `{"linkId":`+id(link.ID)+`}`)

	_, _, data = do(t, engine, http.MethodGet, "/api/me/widgets/data", login.Token, "")
	var widgetData struct {
		Recent    []service.WidgetLink `json:"recent"`
		Favorites []service.WidgetLink `json:"favorites"`
		Visits    []service.VisitStat  `json:"visits"`
	}
	mustJSON(t, data, &widgetData)
	if len(widgetData.Recent) != 1 || widgetData.Recent[0].ID != link.ID {
		t.Fatalf("recent widget data %#v", widgetData.Recent)
	}
	if len(widgetData.Visits) != 1 || widgetData.Visits[0].LinkID != link.ID || widgetData.Visits[0].Count != 2 || widgetData.Visits[0].LastVisitedAt.IsZero() {
		t.Fatalf("visit stats %#v", widgetData.Visits)
	}

	do(t, engine, http.MethodDelete, "/api/me/visits/"+id(link.ID), login.Token, "")
	_, _, data = do(t, engine, http.MethodGet, "/api/me/widgets/data", login.Token, "")
	mustJSON(t, data, &widgetData)
	if len(widgetData.Visits) != 0 || len(widgetData.Recent) != 0 {
		t.Fatalf("single visit was not removed: %#v", widgetData)
	}

	do(t, engine, http.MethodPost, "/api/me/visits", login.Token, `{"linkId":`+id(link.ID)+`}`)
	_, _, data = do(t, engine, http.MethodPost, "/api/auth/register", "", `{"username":"reader","password":"secret1"}`)
	var reader model.LoginResult
	mustJSON(t, data, &reader)
	do(t, engine, http.MethodPost, "/api/me/visits", reader.Token, `{"linkId":`+id(link.ID)+`}`)
	_, _, data = do(t, engine, http.MethodDelete, "/api/me/visits", login.Token, "")
	var cleared struct {
		Deleted int64 `json:"deleted"`
	}
	mustJSON(t, data, &cleared)
	if cleared.Deleted != 1 {
		t.Fatalf("cleared visits = %d, want 1", cleared.Deleted)
	}
	_, _, data = do(t, engine, http.MethodGet, "/api/me/widgets/data", login.Token, "")
	mustJSON(t, data, &widgetData)
	if len(widgetData.Visits) != 0 || len(widgetData.Recent) != 0 {
		t.Fatalf("visits were not cleared: %#v", widgetData)
	}
	_, _, data = do(t, engine, http.MethodGet, "/api/me/widgets/data", reader.Token, "")
	mustJSON(t, data, &widgetData)
	if len(widgetData.Visits) != 1 || widgetData.Visits[0].LinkID != link.ID {
		t.Fatalf("clearing admin visits removed another user's visit: %#v", widgetData.Visits)
	}
	if missing := request(t, engine, http.MethodDelete, "/api/me/visits/"+id(link.ID), login.Token, ""); missing.Code != http.StatusNotFound {
		t.Fatalf("removing an absent visit should return 404: %d %s", missing.Code, missing.Body.String())
	}

	bad := request(t, engine, http.MethodPut, "/api/me/widgets", login.Token, `{
		"items": [{"type":"weather","enabled":true}]
	}`)
	if bad.Code != http.StatusBadRequest {
		t.Fatalf("weather without coordinates should fail: %d %s", bad.Code, bad.Body.String())
	}
}
