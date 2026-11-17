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
		Paths map[string]map[string]json.RawMessage `json:"paths"`
	}
	if err := json.Unmarshal(raw, &doc); err != nil {
		t.Fatal(err)
	}

	for _, route := range engine.Routes() {
		if !strings.HasPrefix(route.Path, "/api/") {
			continue
		}
		swaggerPath := strings.ReplaceAll(route.Path, ":id", "{id}")
		if _, ok := doc.Paths[swaggerPath][strings.ToLower(route.Method)]; !ok {
			t.Errorf("%s %s missing from docs/swagger.json", route.Method, route.Path)
		}
	}
}
