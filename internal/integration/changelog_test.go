package integration

import (
	"net/http"
	"testing"
	"time"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/Chanzhaoyu/i-navigation/internal/router"
	"github.com/Chanzhaoyu/i-navigation/internal/seed"
)

func TestChangelogLifecycle(t *testing.T) {
	cfg, db := openTestDB(t)
	if err := seed.EnsureAdmin(db, cfg.AdminUsername, cfg.AdminPassword); err != nil {
		t.Fatal(err)
	}
	engine := router.New(cfg, db)

	_, _, data := do(t, engine, http.MethodPost, "/api/auth/login", "",
		`{"username":"admin","password":"admin123"}`)
	var login model.LoginResult
	mustJSON(t, data, &login)

	_, _, data = do(t, engine, http.MethodGet, "/api/changelog", "", "")
	var public []model.ChangelogEntry
	mustJSON(t, data, &public)
	if len(public) != 0 {
		t.Fatalf("public changelog should begin empty: %#v", public)
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/admin/changelog", login.Token, `{
		"version":"v1.0.0",
		"title":"第一次发布",
		"summary":"新增更新日志",
		"body":"首个草稿"
	}`)
	var draft model.ChangelogEntry
	mustJSON(t, data, &draft)
	if draft.ID == 0 || draft.Published || draft.PublishedAt != nil {
		t.Fatalf("unexpected draft: %#v", draft)
	}

	_, _, data = do(t, engine, http.MethodGet, "/api/changelog", "", "")
	mustJSON(t, data, &public)
	if len(public) != 0 {
		t.Fatalf("draft leaked into public list: %#v", public)
	}

	_, _, data = do(t, engine, http.MethodPut, "/api/admin/changelog/"+id(draft.ID), login.Token,
		`{"title":"更新日志上线","body":"支持草稿、发布、编辑和删除。"}`)
	mustJSON(t, data, &draft)
	if draft.Title != "更新日志上线" || draft.Version != "v1.0.0" {
		t.Fatalf("partial update failed: %#v", draft)
	}

	_, _, data = do(t, engine, http.MethodPut, "/api/admin/changelog/"+id(draft.ID)+"/publish", login.Token,
		`{"published":true}`)
	mustJSON(t, data, &draft)
	if !draft.Published || draft.PublishedAt == nil {
		t.Fatalf("entry did not publish: %#v", draft)
	}
	firstPublishedAt := *draft.PublishedAt

	_, _, data = do(t, engine, http.MethodGet, "/api/changelog", "", "")
	mustJSON(t, data, &public)
	if len(public) != 1 || public[0].ID != draft.ID || public[0].Body != "支持草稿、发布、编辑和删除。" {
		t.Fatalf("published entry missing: %#v", public)
	}

	// 重复发布保持幂等，不改变公开排序时间。
	_, _, data = do(t, engine, http.MethodPut, "/api/admin/changelog/"+id(draft.ID)+"/publish", login.Token,
		`{"published":true}`)
	mustJSON(t, data, &draft)
	if draft.PublishedAt == nil || !draft.PublishedAt.Equal(firstPublishedAt) {
		t.Fatalf("idempotent publish changed timestamp: first=%s now=%v", firstPublishedAt, draft.PublishedAt)
	}

	_, _, data = do(t, engine, http.MethodPut, "/api/admin/changelog/"+id(draft.ID), login.Token,
		`{"summary":"公开摘要已更新"}`)
	mustJSON(t, data, &draft)
	_, _, data = do(t, engine, http.MethodGet, "/api/changelog", "", "")
	mustJSON(t, data, &public)
	if public[0].Summary != "公开摘要已更新" {
		t.Fatalf("published edit did not reach public list: %#v", public[0])
	}

	_, _, data = do(t, engine, http.MethodPut, "/api/admin/changelog/"+id(draft.ID)+"/publish", login.Token,
		`{"published":false}`)
	mustJSON(t, data, &draft)
	if draft.Published || draft.PublishedAt != nil {
		t.Fatalf("unpublish did not clear publication: %#v", draft)
	}
	_, _, data = do(t, engine, http.MethodGet, "/api/changelog", "", "")
	mustJSON(t, data, &public)
	if len(public) != 0 {
		t.Fatalf("unpublished entry remained public: %#v", public)
	}

	// 让再次发布的时间断言不受 SQLite 时间精度截断影响。
	time.Sleep(5 * time.Millisecond)
	_, _, data = do(t, engine, http.MethodPut, "/api/admin/changelog/"+id(draft.ID)+"/publish", login.Token,
		`{"published":true}`)
	mustJSON(t, data, &draft)
	if draft.PublishedAt == nil || !draft.PublishedAt.After(firstPublishedAt) {
		t.Fatalf("re-publish should assign a new timestamp: %s", draft.PublishedAt)
	}

	unauth := request(t, engine, http.MethodGet, "/api/admin/changelog", "", "")
	if unauth.Code != http.StatusUnauthorized {
		t.Fatalf("unauthorized admin list status = %d", unauth.Code)
	}

	_, _, data = do(t, engine, http.MethodDelete, "/api/admin/changelog/"+id(draft.ID), login.Token, "")
	var deleted struct {
		ID uint `json:"id"`
	}
	mustJSON(t, data, &deleted)
	if deleted.ID != draft.ID {
		t.Fatalf("deleted id = %d, want %d", deleted.ID, draft.ID)
	}
	_, _, data = do(t, engine, http.MethodGet, "/api/admin/changelog", login.Token, "")
	var adminRows []model.ChangelogEntry
	mustJSON(t, data, &adminRows)
	if len(adminRows) != 0 {
		t.Fatalf("deleted entry remained in admin list: %#v", adminRows)
	}
}
