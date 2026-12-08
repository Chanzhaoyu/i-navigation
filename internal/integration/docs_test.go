package integration

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/router"
)

func TestSwaggerCoversRegisteredAPIRoutes(t *testing.T) {
	cfg, db := openTestDB(t)
	engine := router.New(cfg, db)

	raw, err := os.ReadFile(filepath.Join("..", "..", "docs", "swagger.json"))
	if err != nil {
		t.Fatal(err)
	}
	var doc struct {
		Paths map[string]map[string]struct {
			Security  []map[string][]string  `json:"security"`
			Responses map[string]interface{} `json:"responses"`
		} `json:"paths"`
	}
	if err := json.Unmarshal(raw, &doc); err != nil {
		t.Fatal(err)
	}

	for _, route := range engine.Routes() {
		if !strings.HasPrefix(route.Path, "/api/") {
			continue
		}
		swaggerPath := strings.ReplaceAll(route.Path, ":id", "{id}")
		spec, ok := doc.Paths[swaggerPath][strings.ToLower(route.Method)]
		if !ok {
			t.Errorf("%s %s missing from docs/swagger.json", route.Method, route.Path)
			continue
		}
		if _, has200 := spec.Responses["200"]; !has200 {
			t.Errorf("%s %s missing 200 response in docs/swagger.json", route.Method, route.Path)
		}
		if strings.HasPrefix(route.Path, "/api/admin/") || strings.HasPrefix(route.Path, "/api/me/") {
			if len(spec.Security) == 0 {
				t.Errorf("%s %s missing BearerAuth security in docs/swagger.json", route.Method, route.Path)
			}
		}
	}
}
