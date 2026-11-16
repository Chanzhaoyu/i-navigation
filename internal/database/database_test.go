package database

import (
	"path/filepath"
	"testing"

	"github.com/redon-chen/navigation/internal/config"
	"github.com/redon-chen/navigation/internal/model"
)

func TestBackfillLinkEnvs(t *testing.T) {
	cfg := &config.Config{
		Env:          "production",
		DatabasePath: filepath.Join(t.TempDir(), "test.db"),
	}
	db, err := Open(cfg)
	if err != nil {
		t.Fatal(err)
	}
	if err := Migrate(db); err != nil {
		t.Fatal(err)
	}

	category := model.Category{Name: "测试", Enabled: true}
	if err := db.Create(&category).Error; err != nil {
		t.Fatal(err)
	}
	link := model.Link{CategoryID: category.ID, Name: "旧链接", URL: "https://example.com", Enabled: true}
	if err := db.Create(&link).Error; err != nil {
		t.Fatal(err)
	}

	for range 2 {
		if err := Migrate(db); err != nil {
			t.Fatal(err)
		}
	}
	var envs []model.LinkEnv
	if err := db.Where("link_id = ?", link.ID).Find(&envs).Error; err != nil {
		t.Fatal(err)
	}
	if len(envs) != 1 || envs[0].URL != link.URL || !envs[0].IsDefault {
		t.Fatalf("unexpected backfilled envs: %#v", envs)
	}
}
