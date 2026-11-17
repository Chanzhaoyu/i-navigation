package integration

import (
	"net/http"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/Chanzhaoyu/i-navigation/internal/router"
	"github.com/Chanzhaoyu/i-navigation/internal/seed"
	"github.com/gin-gonic/gin"
)

func TestBulkLinkOperations(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cfg, db := openTestDB(t)
	if err := seed.EnsureAdmin(db, cfg.AdminUsername, cfg.AdminPassword); err != nil {
		t.Fatal(err)
	}
	engine := router.New(cfg, db)
	_, _, data := do(t, engine, http.MethodPost, "/api/auth/login", "", `{"username":"admin","password":"admin123"}`)
	var admin model.LoginResult
	mustJSON(t, data, &admin)

	_, _, data = do(t, engine, http.MethodPost, "/api/admin/categories", admin.Token, `{"name":"来源"}`)
	var source model.CategoryDTO
	mustJSON(t, data, &source)
	_, _, data = do(t, engine, http.MethodPost, "/api/admin/categories", admin.Token, `{"name":"目标"}`)
	var target model.CategoryDTO
	mustJSON(t, data, &target)
	var links []model.LinkDTO
	for _, name := range []string{"一", "二", "三"} {
		_, _, data = do(t, engine, http.MethodPost, "/api/admin/links", admin.Token, `{
			"categoryId": `+id(source.ID)+`,
			"name": "`+name+`",
			"url": "https://example.com/`+name+`"
		}`)
		var link model.LinkDTO
		mustJSON(t, data, &link)
		links = append(links, link)
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/admin/links/bulk", admin.Token, `{
		"ids": [`+id(links[0].ID)+`,`+id(links[1].ID)+`],
		"action": "disable"
	}`)
	var result struct {
		Updated int `json:"updated"`
		Deleted int `json:"deleted"`
	}
	mustJSON(t, data, &result)
	if result.Updated != 2 {
		t.Fatalf("disable result %#v", result)
	}
	var disabled int64
	if err := db.Model(&model.Link{}).Where("id IN ? AND enabled = ?", []uint{links[0].ID, links[1].ID}, false).Count(&disabled).Error; err != nil {
		t.Fatal(err)
	}
	if disabled != 2 {
		t.Fatalf("expected 2 disabled links, got %d", disabled)
	}

	do(t, engine, http.MethodPost, "/api/admin/links/bulk", admin.Token, `{
		"ids": [`+id(links[0].ID)+`,`+id(links[1].ID)+`],
		"action": "move",
		"categoryId": `+id(target.ID)+`
	}`)
	var moved int64
	if err := db.Model(&model.Link{}).Where("id IN ? AND category_id = ?", []uint{links[0].ID, links[1].ID}, target.ID).Count(&moved).Error; err != nil {
		t.Fatal(err)
	}
	if moved != 2 {
		t.Fatalf("expected 2 moved links, got %d", moved)
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/auth/register", "", `{"username":"reader","password":"secret1"}`)
	var reader model.LoginResult
	mustJSON(t, data, &reader)
	forbidden := request(t, engine, http.MethodPost, "/api/admin/links/bulk", reader.Token,
		`{"ids":[`+id(links[0].ID)+`],"action":"delete"}`)
	if forbidden.Code != http.StatusForbidden {
		t.Fatalf("user bulk public status %d body %s", forbidden.Code, forbidden.Body.String())
	}
	_, _, data = do(t, engine, http.MethodPost, "/api/me/categories", reader.Token, `{"name":"私人"}`)
	var privateCategory model.CategoryDTO
	mustJSON(t, data, &privateCategory)
	_, _, data = do(t, engine, http.MethodPost, "/api/me/links", reader.Token, `{
		"categoryId": `+id(privateCategory.ID)+`,
		"name": "私人链接",
		"url": "https://private.example.com"
	}`)
	var privateLink model.LinkDTO
	mustJSON(t, data, &privateLink)
	_, _, data = do(t, engine, http.MethodPost, "/api/me/links/bulk", reader.Token, `{
		"ids": [`+id(privateLink.ID)+`],
		"action": "disable"
	}`)
	mustJSON(t, data, &result)
	if result.Updated != 1 {
		t.Fatalf("personal bulk result %#v", result)
	}

	do(t, engine, http.MethodDelete, "/api/admin/links/"+id(links[2].ID), admin.Token, "")
	do(t, engine, http.MethodPost, "/api/admin/links/bulk", admin.Token, `{
		"ids": [`+id(links[0].ID)+`,`+id(links[1].ID)+`],
		"action": "delete"
	}`)
	var remaining int64
	if err := db.Model(&model.Link{}).Where("owner_id IS NULL").Count(&remaining).Error; err != nil {
		t.Fatal(err)
	}
	if remaining != 0 {
		t.Fatalf("bulk delete left %d links", remaining)
	}
}
