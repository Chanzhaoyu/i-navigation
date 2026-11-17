package database

import (
	"path/filepath"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
	"github.com/Chanzhaoyu/i-navigation/internal/model"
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

func TestForeignKeysForAllDSNFormats(t *testing.T) {
	for _, dsn := range []string{
		":memory:",
		"file:" + filepath.Join(t.TempDir(), "uri.db"),
		"file:" + filepath.Join(t.TempDir(), "query.db") + "?cache=shared",
	} {
		t.Run(dsn, func(t *testing.T) {
			db, err := Open(&config.Config{Env: "production", DatabasePath: dsn})
			if err != nil {
				t.Fatal(err)
			}
			sqlDB, err := db.DB()
			if err != nil {
				t.Fatal(err)
			}
			t.Cleanup(func() { _ = sqlDB.Close() })
			if err := Migrate(db); err != nil {
				t.Fatal(err)
			}
			// 实际尝试写入孤儿，而不只检查 PRAGMA 的数值。
			if err := db.Create(&model.Link{CategoryID: 999, Name: "orphan", URL: "https://example.com"}).Error; err == nil {
				t.Fatal("foreign key enforcement is disabled")
			}
		})
	}
}

func TestBackfillEventReminders(t *testing.T) {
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
	if err := db.Exec(`INSERT INTO calendar_events
		(title, kind, all_day, repeat_yearly, countdown, remind_before_minutes, calendar)
		VALUES (?, ?, ?, ?, ?, ?, ?)`,
		"旧倒计时", "todo", true, false, true, 1440, "gregorian",
	).Error; err != nil {
		t.Fatal(err)
	}
	if err := Migrate(db); err != nil {
		t.Fatal(err)
	}
	var event model.CalendarEvent
	if err := db.Where("title = ?", "旧倒计时").First(&event).Error; err != nil {
		t.Fatal(err)
	}
	if len(event.ReminderMinutes) != 1 || event.ReminderMinutes[0] != 1440 {
		t.Fatalf("legacy reminder was not backfilled: %#v", event.ReminderMinutes)
	}
}
