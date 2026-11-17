package integration

import (
	"net/http"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/Chanzhaoyu/i-navigation/internal/router"
	"github.com/Chanzhaoyu/i-navigation/internal/seed"
	"github.com/gin-gonic/gin"
)

func TestLinkEnvironmentNamesAreOptional(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cfg, db := openTestDB(t)
	if err := seed.EnsureAdmin(db, cfg.AdminUsername, cfg.AdminPassword); err != nil {
		t.Fatal(err)
	}
	engine := router.New(cfg, db)
	token := loginWithUserAgent(t, engine, "test").Token
	_, _, data := do(t, engine, http.MethodPost, "/api/admin/categories", token, `{"name":"测试分类"}`)
	var category model.CategoryDTO
	mustJSON(t, data, &category)

	_, _, data = do(t, engine, http.MethodPost, "/api/admin/links", token, `{
		"categoryId": `+id(category.ID)+`,
		"name": "未命名环境",
		"url": "https://example.com/default",
		"envs": [
			{"url": "https://example.com/other"},
			{"name": "  ", "url": "https://example.com/default", "isDefault": true}
		]
	}`)
	var link model.LinkDTO
	mustJSON(t, data, &link)
	if len(link.Envs) != 2 || link.Envs[0].Name != "" || link.Envs[1].Name != "" || !link.Envs[1].IsDefault || link.URL != "https://example.com/default" {
		t.Fatalf("unnamed environments were not preserved: %+v", link)
	}

	do(t, engine, http.MethodPut, "/api/admin/links/"+id(link.ID), token, `{
		"envs": [
			{"name": "", "url": "https://example.com/updated", "isDefault": true}
		]
	}`)
	_, _, data = do(t, engine, http.MethodGet, "/api/navigation", "", "")
	var nav []model.NavCategory
	mustJSON(t, data, &nav)
	if len(nav) != 1 || len(nav[0].Links) != 1 {
		t.Fatalf("unexpected navigation: %+v", nav)
	}
	updated := nav[0].Links[0]
	if len(updated.Envs) != 1 || updated.Envs[0].Name != "" || updated.URL != "https://example.com/updated" {
		t.Fatalf("updated unnamed environment was not published: %+v", updated)
	}
}

func TestLinkLabelDoesNotChangeAddress(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cfg, db := openTestDB(t)
	if err := seed.EnsureAdmin(db, cfg.AdminUsername, cfg.AdminPassword); err != nil {
		t.Fatal(err)
	}
	engine := router.New(cfg, db)
	token := loginWithUserAgent(t, engine, "test").Token
	_, _, data := do(t, engine, http.MethodPost, "/api/admin/categories", token, `{"name":"测试分类"}`)
	var category model.CategoryDTO
	mustJSON(t, data, &category)
	_, _, data = do(t, engine, http.MethodPost, "/api/admin/links", token, `{
		"categoryId": `+id(category.ID)+`, "name": "基础链接", "url": "https://example.com/plain"
	}`)
	var plain model.LinkDTO
	mustJSON(t, data, &plain)
	if plain.Label != "" || len(plain.Envs) != 0 {
		t.Fatalf("plain link received a label or an environment: %+v", plain)
	}
	_, _, data = do(t, engine, http.MethodPost, "/api/admin/links", token, `{
		"categoryId": `+id(category.ID)+`, "name": "旧环境链接", "url": "https://example.com/main",
		"envs": [
			{"name":"测试","url":"https://example.com/main","color":"#ff3f80","isDefault":true},
			{"name":"正式","url":"https://example.com/other"}
		]
	}`)
	var legacy model.LinkDTO
	mustJSON(t, data, &legacy)
	if legacy.Label != "测试" || legacy.LabelColor != "#ff3f80" {
		t.Fatalf("old label/color not shown: %+v", legacy)
	}
	do(t, engine, http.MethodPut, "/api/admin/links/"+id(plain.ID), token, `{"label":" 测试版 "}`)
	do(t, engine, http.MethodPut, "/api/admin/links/"+id(legacy.ID), token, `{"label":""}`)

	_, _, data = do(t, engine, http.MethodGet, "/api/navigation", "", "")
	var nav []model.NavCategory
	mustJSON(t, data, &nav)
	if len(nav) != 1 || len(nav[0].Links) != 2 {
		t.Fatalf("unexpected navigation: %+v", nav)
	}
	gotPlain, gotLegacy := nav[0].Links[0], nav[0].Links[1]
	if gotPlain.URL != plain.URL || gotPlain.Label != "测试版" || len(gotPlain.Envs) != 0 {
		t.Fatalf("label changed the plain link: %+v", gotPlain)
	}
	if gotLegacy.URL != legacy.URL || gotLegacy.Label != "" || len(gotLegacy.Envs) != 2 || gotLegacy.Envs[1].URL != legacy.Envs[1].URL {
		t.Fatalf("clearing the label altered legacy addresses or didn't clear the label: %+v", gotLegacy)
	}
}
