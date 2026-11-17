package integration

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
	"github.com/Chanzhaoyu/i-navigation/internal/database"
	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/Chanzhaoyu/i-navigation/internal/router"
	"github.com/Chanzhaoyu/i-navigation/internal/seed"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// 这组测试不听真实端口，用 httptest 把请求直接打进 Gin。
// 对比 Node：supertest(app).post('/api/auth/login')。引擎本身就是 http.Handler。

func TestNavigationFlow(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cfg, db := openTestDB(t)
	if err := seed.EnsureAdmin(db, cfg.AdminUsername, cfg.AdminPassword); err != nil {
		t.Fatal(err)
	}

	var fk int
	if err := db.Raw("PRAGMA foreign_keys").Scan(&fk).Error; err != nil {
		t.Fatal(err)
	}
	if fk != 1 {
		t.Fatalf("PRAGMA foreign_keys = %d，级联删除不会生效", fk)
	}

	engine := router.New(cfg, db)

	// 公开列表在种示例数据前应是空数组，而不是 null。
	code, _, data := do(t, engine, http.MethodGet, "/api/navigation", "", "")
	if code != 0 {
		t.Fatalf("public code %d", code)
	}
	var empty []model.NavCategory
	mustJSON(t, data, &empty)
	if len(empty) != 0 {
		t.Fatalf("expected empty nav, got %d", len(empty))
	}

	w := request(t, engine, http.MethodPost, "/api/auth/login", "", `{"username":"admin","password":"nope"}`)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("bad password status %d body %s", w.Code, w.Body.String())
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/auth/login", "", `{"username":"admin","password":"admin123"}`)
	var login model.LoginResult
	mustJSON(t, data, &login)
	if login.Token == "" || login.User.Username != "admin" {
		t.Fatalf("login result %#v", login)
	}
	token := login.Token

	_, _, data = do(t, engine, http.MethodGet, "/api/auth/me", token, "")
	var me model.UserDTO
	mustJSON(t, data, &me)
	if me.Username != "admin" || me.ID == 0 {
		t.Fatalf("me %#v", me)
	}

	unauth := request(t, engine, http.MethodGet, "/api/admin/categories", "", "")
	if unauth.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", unauth.Code)
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/admin/categories", token, `{"name":"工具","icon":"✎","enabled":true}`)
	var tools model.CategoryDTO
	mustJSON(t, data, &tools)
	_, _, data = do(t, engine, http.MethodPost, "/api/admin/categories", token, `{"name":"草稿","icon":"·","enabled":false}`)
	var draft model.CategoryDTO
	mustJSON(t, data, &draft)
	if draft.Enabled {
		t.Fatal("创建时 enabled=false 被写成了 true")
	}

	bad := request(t, engine, http.MethodPost, "/api/admin/links", token, `{"categoryId":`+id(tools.ID)+`,"name":"x","url":"javascript:alert(1)"}`)
	if bad.Code != http.StatusBadRequest {
		t.Fatalf("bad url status %d body %s", bad.Code, bad.Body.String())
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/admin/links", token, `{
		"categoryId": `+id(tools.ID)+`,
		"name": "Go 官网",
		"url": "https://go.dev",
		"description": "语言官网",
		"enabled": true
	}`)
	var goDev model.LinkDTO
	mustJSON(t, data, &goDev)
	_, _, data = do(t, engine, http.MethodPost, "/api/admin/links", token, `{
		"categoryId": `+id(tools.ID)+`,
		"name": "Gin",
		"url": "https://gin-gonic.com",
		"description": "HTTP 框架"
	}`)
	var ginLink model.LinkDTO
	mustJSON(t, data, &ginLink)

	// 把 Gin 拖到 Go 前面。
	do(t, engine, http.MethodPut, "/api/admin/reorder/links", token,
		`{"ids":[`+id(ginLink.ID)+`,`+id(goDev.ID)+`]}`)
	_, _, data = do(t, engine, http.MethodGet, "/api/admin/links?categoryId="+id(tools.ID), token, "")
	var listed []model.LinkDTO
	mustJSON(t, data, &listed)
	if len(listed) != 2 || listed[0].ID != ginLink.ID || listed[0].Sort != 0 || listed[1].Sort != 1 {
		t.Fatalf("link order %#v", listed)
	}

	do(t, engine, http.MethodPut, "/api/admin/reorder/categories", token,
		`{"ids":[`+id(draft.ID)+`,`+id(tools.ID)+`]}`)

	// 关掉 Gin。公开接口不应再返回它，也不应返回未启用的分类。
	do(t, engine, http.MethodPut, "/api/admin/links/"+id(ginLink.ID), token, `{"enabled":false}`)
	_, _, data = do(t, engine, http.MethodGet, "/api/navigation", "", "")
	var nav []model.NavCategory
	mustJSON(t, data, &nav)
	if len(nav) != 1 || nav[0].ID != tools.ID || len(nav[0].Links) != 1 || nav[0].Links[0].ID != goDev.ID {
		t.Fatalf("public nav %#v", nav)
	}
	if nav[0].Sort != 1 {
		t.Fatalf("tools should be second after reorder, sort=%d", nav[0].Sort)
	}

	// 改名，并确认分类不存在时是 400 而不是 500。
	_, _, data = do(t, engine, http.MethodPut, "/api/admin/links/"+id(goDev.ID), token, `{"name":"Go.dev","description":"从这里开始"}`)
	var renamed model.LinkDTO
	mustJSON(t, data, &renamed)
	if renamed.Name != "Go.dev" || renamed.Description != "从这里开始" {
		t.Fatalf("rename %#v", renamed)
	}
	missingCat := request(t, engine, http.MethodPut, "/api/admin/links/"+id(goDev.ID), token, `{"categoryId":99999}`)
	if missingCat.Code != http.StatusBadRequest {
		t.Fatalf("missing category status %d", missingCat.Code)
	}

	badShape := request(t, engine, http.MethodPost, "/api/admin/links", token, `{
		"categoryId": `+id(tools.ID)+`,
		"name": "坏环境",
		"url": "https://invalid-env.example",
		"envs": [
			{"name": "正式", "url": "https://invalid-env.example", "isDefault": true},
			{"name": "正式", "url": "https://duplicate.example"}
		]
	}`)
	if badShape.Code != http.StatusBadRequest {
		t.Fatalf("invalid shape create status %d body %s", badShape.Code, badShape.Body.String())
	}
	_, _, data = do(t, engine, http.MethodGet, "/api/admin/links?categoryId="+id(tools.ID), token, "")
	mustJSON(t, data, &listed)
	if len(listed) != 2 {
		t.Fatalf("invalid shape create left a partial link: %#v", listed)
	}

	badShape = request(t, engine, http.MethodPut, "/api/admin/links/"+id(goDev.ID), token, `{
		"name": "不该保存",
		"envs": [
			{"name": "正式", "url": "https://invalid-env.example", "isDefault": true},
			{"name": "正式", "url": "https://duplicate.example"}
		]
	}`)
	if badShape.Code != http.StatusBadRequest {
		t.Fatalf("invalid shape update status %d body %s", badShape.Code, badShape.Body.String())
	}
	_, _, data = do(t, engine, http.MethodGet, "/api/admin/links?categoryId="+id(tools.ID), token, "")
	mustJSON(t, data, &listed)
	for _, item := range listed {
		if item.ID == goDev.ID && item.Name != "Go.dev" {
			t.Fatalf("invalid shape update partially saved the name: %#v", item)
		}
	}

	do(t, engine, http.MethodDelete, "/api/admin/categories/"+id(tools.ID), token, "")
	gone := request(t, engine, http.MethodGet, "/api/admin/links?categoryId="+id(tools.ID), token, "")
	_, _, data = decode(t, gone)
	var after []model.LinkDTO
	mustJSON(t, data, &after)
	if len(after) != 0 {
		t.Fatalf("links should cascade with the category, got %#v", after)
	}
	notFound := request(t, engine, http.MethodDelete, "/api/admin/categories/"+id(tools.ID), token, "")
	if notFound.Code != http.StatusNotFound {
		t.Fatalf("second delete status %d", notFound.Code)
	}
}

func TestSeedDemoOnce(t *testing.T) {
	_, db := openTestDB(t)
	if err := seed.EnsureDemo(db); err != nil {
		t.Fatal(err)
	}
	var first int64
	if err := db.Model(&model.Category{}).Count(&first).Error; err != nil {
		t.Fatal(err)
	}
	if first < 3 {
		t.Fatalf("demo categories = %d", first)
	}
	if err := seed.EnsureDemo(db); err != nil {
		t.Fatal(err)
	}
	var second int64
	if err := db.Model(&model.Category{}).Count(&second).Error; err != nil {
		t.Fatal(err)
	}
	if first != second {
		t.Fatalf("demo seed ran twice: %d -> %d", first, second)
	}
}

func TestBuiltinHolidayFeed(t *testing.T) {
	_, db := openTestDB(t)
	if err := seed.EnsureFeed(db); err != nil {
		t.Fatal(err)
	}
	feeds := service.NewFeedService(db)
	rows, err := feeds.List()
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 1 || !rows[0].Builtin || rows[0].Kind != "holiday-cn" {
		t.Fatalf("builtin feed %#v", rows)
	}
	if err := feeds.Delete(rows[0].ID); !errors.Is(err, service.ErrBuiltinFeed) {
		t.Fatalf("delete builtin feed: %v", err)
	}
	if _, err := feeds.Create("重复内置", "https://example.com", "holiday-cn"); !errors.Is(err, service.ErrBadRequest) {
		t.Fatalf("create holiday-cn should fail: %v", err)
	}
	if err := db.Delete(&model.CalendarFeed{}, rows[0].ID).Error; err != nil {
		t.Fatal(err)
	}
	rows, err = feeds.List()
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 1 || !rows[0].Builtin {
		t.Fatalf("deleted builtin feed was not restored: %#v", rows)
	}
	rows, err = feeds.List()
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 1 {
		t.Fatalf("runtime restore created duplicates: %#v", rows)
	}
}

func TestLinkOwnershipAndUserCleanup(t *testing.T) {
	cfg, db := openTestDB(t)
	if err := seed.EnsureAdmin(db, cfg.AdminUsername, cfg.AdminPassword); err != nil {
		t.Fatal(err)
	}
	engine := router.New(cfg, db)

	_, _, data := do(t, engine, http.MethodPost, "/api/auth/login", "", `{"username":"admin","password":"admin123"}`)
	var adminLogin model.LoginResult
	mustJSON(t, data, &adminLogin)

	_, _, data = do(t, engine, http.MethodPost, "/api/admin/categories", adminLogin.Token, `{"name":"公开分类"}`)
	var publicCategory model.CategoryDTO
	mustJSON(t, data, &publicCategory)

	_, _, data = do(t, engine, http.MethodPost, "/api/admin/links", adminLogin.Token,
		`{"categoryId":`+id(publicCategory.ID)+`,"name":"公开链接","url":"https://example.com"}`)
	var publicLink model.LinkDTO
	mustJSON(t, data, &publicLink)

	_, _, data = do(t, engine, http.MethodPost, "/api/admin/users", adminLogin.Token,
		`{"username":"reader","password":"reader123","role":"user"}`)
	var createdUser model.UserDTO
	mustJSON(t, data, &createdUser)

	_, _, data = do(t, engine, http.MethodPost, "/api/auth/login", "", `{"username":"reader","password":"reader123"}`)
	var readerLogin model.LoginResult
	mustJSON(t, data, &readerLogin)
	readerToken := readerLogin.Token
	_, _, data = do(t, engine, http.MethodPut, "/api/me/password", readerToken,
		`{"current":"reader123","next":"reader456"}`)
	var changedPassword model.LoginResult
	mustJSON(t, data, &changedPassword)
	if expired := request(t, engine, http.MethodGet, "/api/auth/me", readerToken, ""); expired.Code != http.StatusUnauthorized {
		t.Fatalf("old token should be invalid after password change: %d", expired.Code)
	}
	readerToken = changedPassword.Token

	_, _, data = do(t, engine, http.MethodPost, "/api/me/categories", readerToken, `{"name":"私人分类"}`)
	var privateCategory model.CategoryDTO
	mustJSON(t, data, &privateCategory)

	createdWithPrivate := request(t, engine, http.MethodPost, "/api/admin/links", adminLogin.Token,
		`{"categoryId":`+id(privateCategory.ID)+`,"name":"越权链接","url":"https://example.com/private"}`)
	if createdWithPrivate.Code != http.StatusBadRequest {
		t.Fatalf("admin used private category: http %d body %s", createdWithPrivate.Code, createdWithPrivate.Body.String())
	}
	movedToPrivate := request(t, engine, http.MethodPut, "/api/admin/links/"+id(publicLink.ID), adminLogin.Token,
		`{"categoryId":`+id(privateCategory.ID)+`}`)
	if movedToPrivate.Code != http.StatusBadRequest {
		t.Fatalf("admin moved link to private category: http %d body %s", movedToPrivate.Code, movedToPrivate.Body.String())
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/me/links", readerToken,
		`{"categoryId":`+id(publicCategory.ID)+`,"name":"私人链接","url":"https://example.com/private"}`)
	var privateLink model.LinkDTO
	mustJSON(t, data, &privateLink)
	do(t, engine, http.MethodPost, "/api/me/favorites", readerToken, `{"linkId":`+id(privateLink.ID)+`}`)
	do(t, engine, http.MethodPut, "/api/me/links/"+id(privateLink.ID)+"/note", readerToken, `{"body":"私人备注"}`)
	do(t, engine, http.MethodPut, "/api/me/links/"+id(privateLink.ID)+"/params", readerToken, `{"values":{"env":"test"}}`)
	do(t, engine, http.MethodPost, "/api/me/tags", readerToken,
		`{"name":"私人标签","url":"https://example.com/tag"}`)
	do(t, engine, http.MethodPost, "/api/me/events", readerToken,
		`{"title":"私人日程","kind":"event","eventDate":"2026-12-01","calendar":"gregorian"}`)

	protected := request(t, engine, http.MethodDelete, "/api/admin/categories/"+id(publicCategory.ID), adminLogin.Token, "")
	if protected.Code != http.StatusConflict {
		t.Fatalf("category with personal links should be protected: http %d body %s", protected.Code, protected.Body.String())
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/admin/categories", adminLogin.Token, `{"name":"临时公开分类"}`)
	var temporaryCategory model.CategoryDTO
	mustJSON(t, data, &temporaryCategory)
	do(t, engine, http.MethodPost, "/api/me/hidden", readerToken,
		`{"kind":"category","itemId":`+id(temporaryCategory.ID)+`}`)
	do(t, engine, http.MethodDelete, "/api/admin/categories/"+id(temporaryCategory.ID), adminLogin.Token, "")
	assertCount(t, db, &model.HiddenItem{}, "item_id = ?", temporaryCategory.ID, 0)

	do(t, engine, http.MethodDelete, "/api/me/links/"+id(privateLink.ID), readerToken, "")
	assertCount(t, db, &model.Favorite{}, "link_id = ?", privateLink.ID, 0)
	assertCount(t, db, &model.LinkNote{}, "link_id = ?", privateLink.ID, 0)
	assertCount(t, db, &model.LinkParamMemory{}, "link_id = ?", privateLink.ID, 0)

	_, _, data = do(t, engine, http.MethodPost, "/api/me/links", readerToken,
		`{"categoryId":`+id(publicCategory.ID)+`,"name":"待清理链接","url":"https://example.com/cleanup"}`)
	var cleanupLink model.LinkDTO
	mustJSON(t, data, &cleanupLink)
	do(t, engine, http.MethodPost, "/api/me/favorites", readerToken, `{"linkId":`+id(cleanupLink.ID)+`}`)
	do(t, engine, http.MethodPut, "/api/me/links/"+id(cleanupLink.ID)+"/note", readerToken, `{"body":"待清理备注"}`)

	do(t, engine, http.MethodPut, "/api/admin/users/"+id(createdUser.ID)+"/password", adminLogin.Token,
		`{"password":"reader789"}`)
	if expired := request(t, engine, http.MethodGet, "/api/auth/me", readerToken, ""); expired.Code != http.StatusUnauthorized {
		t.Fatalf("token should be invalid after admin password reset: %d", expired.Code)
	}
	do(t, engine, http.MethodDelete, "/api/admin/users/"+id(createdUser.ID), adminLogin.Token, "")
	do(t, engine, http.MethodPost, "/api/admin/users", adminLogin.Token,
		`{"username":"second-admin","password":"admin456","role":"admin"}`)
	var secondAdmin model.UserDTO
	_, _, data = do(t, engine, http.MethodGet, "/api/admin/users", adminLogin.Token, "")
	var users []model.UserDTO
	mustJSON(t, data, &users)
	for _, user := range users {
		if user.Username == "second-admin" {
			secondAdmin = user
		}
	}
	protectedAdmin := request(t, engine, http.MethodDelete, "/api/admin/users/"+id(secondAdmin.ID), adminLogin.Token, "")
	if protectedAdmin.Code != http.StatusForbidden {
		t.Fatalf("admin account deletion should be forbidden: %d body %s", protectedAdmin.Code, protectedAdmin.Body.String())
	}
	for modelRef, query := range map[any]string{
		&model.Link{}:            "owner_id = ?",
		&model.Category{}:        "owner_id = ?",
		&model.Tag{}:             "owner_id = ?",
		&model.CalendarEvent{}:   "owner_id = ?",
		&model.Favorite{}:        "user_id = ?",
		&model.LinkNote{}:        "user_id = ?",
		&model.LinkParamMemory{}: "user_id = ?",
	} {
		assertCount(t, db, modelRef, query, createdUser.ID, 0)
	}
	assertCount(t, db, &model.Link{}, "id = ?", publicLink.ID, 1)
}

func TestSQLCascade(t *testing.T) {
	cfg, db := openTestDB(t)
	engine := router.New(cfg, db)
	if err := seed.EnsureAdmin(db, cfg.AdminUsername, cfg.AdminPassword); err != nil {
		t.Fatal(err)
	}
	_, _, data := do(t, engine, http.MethodPost, "/api/auth/login", "", `{"username":"admin","password":"admin123"}`)
	var login model.LoginResult
	mustJSON(t, data, &login)
	_, _, data = do(t, engine, http.MethodPost, "/api/admin/categories", login.Token, `{"name":"临时","icon":"x"}`)
	var cat model.CategoryDTO
	mustJSON(t, data, &cat)
	do(t, engine, http.MethodPost, "/api/admin/links", login.Token, `{
		"categoryId": `+id(cat.ID)+`,
		"name": "Example",
		"url": "https://example.com",
		"description": "cascade"
	}`)

	// 绕过 service，直接删父行，确认建表时的 ON DELETE CASCADE 真的生效。
	if err := db.Exec("DELETE FROM categories WHERE id = ?", cat.ID).Error; err != nil {
		t.Fatal(err)
	}
	var n int64
	if err := db.Model(&model.Link{}).Where("category_id = ?", cat.ID).Count(&n).Error; err != nil {
		t.Fatal(err)
	}
	if n != 0 {
		t.Fatalf("fk cascade left %d links", n)
	}
}

func assertCount(t *testing.T, db *gorm.DB, modelRef any, query string, value any, want int64) {
	t.Helper()
	var got int64
	if err := db.Model(modelRef).Where(query, value).Count(&got).Error; err != nil {
		t.Fatal(err)
	}
	if got != want {
		t.Fatalf("%T count for %v = %d, want %d", modelRef, value, got, want)
	}
}

func openTestDB(t *testing.T) (*config.Config, *gorm.DB) {
	t.Helper()
	cfg := &config.Config{
		Port:           "0",
		Env:            "production",
		DatabasePath:   filepath.Join(t.TempDir(), "test.db"),
		JWTSecret:      "test-secret-test-secret",
		JWTExpireHours: 1,
		AdminUsername:  "admin",
		AdminPassword:  "admin123",
		CORSOrigins:    []string{"http://127.0.0.1:4317"},
	}
	db, err := database.Open(cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		sqlDB, err := db.DB()
		if err == nil {
			_ = sqlDB.Close()
		}
	})
	if err := database.Migrate(db); err != nil {
		t.Fatal(err)
	}
	return cfg, db
}

func request(t *testing.T, h http.Handler, method, path, token, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	return w
}

func decode(t *testing.T, w *httptest.ResponseRecorder) (int, string, json.RawMessage) {
	t.Helper()
	var env struct {
		Code    int             `json:"code"`
		Message string          `json:"message"`
		Data    json.RawMessage `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &env); err != nil {
		t.Fatalf("json: %v body=%s", err, w.Body.String())
	}
	return env.Code, env.Message, env.Data
}

func do(t *testing.T, h http.Handler, method, path, token, body string) (int, string, json.RawMessage) {
	t.Helper()
	w := request(t, h, method, path, token, body)
	code, message, data := decode(t, w)
	if w.Code >= 400 || code != 0 {
		t.Fatalf("%s %s -> http %d code %d message %s body %s", method, path, w.Code, code, message, w.Body.String())
	}
	return code, message, data
}

func mustJSON(t *testing.T, raw json.RawMessage, dst any) {
	t.Helper()
	if err := json.Unmarshal(raw, dst); err != nil {
		t.Fatalf("unmarshal %s: %v", raw, err)
	}
}

func id(n uint) string {
	return strconv.FormatUint(uint64(n), 10)
}
