package database

import (
	"path/filepath"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
	"github.com/Chanzhaoyu/i-navigation/internal/model"
)

func TestMigrateKeepsPlainLinksPlain(t *testing.T) {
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
	if len(envs) != 0 {
		t.Fatalf("migration added environments to a plain link: %#v", envs)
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
			// 实际写入孤儿行，确认外键真的生效，而不只是 PRAGMA 数值正确。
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
	if err := db.Exec(`INSERT INTO calendar_events
		(title, kind, all_day, repeat_yearly, countdown, remind_before_minutes, calendar)
		VALUES (?, ?, ?, ?, ?, ?, ?)`,
		"旧提醒", "event", false, false, true, 60, "gregorian",
	).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Exec(`INSERT INTO calendar_events
		(title, kind, all_day, repeat_yearly, countdown, countdown_type, countdown_tone, calendar)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"节日", "event", true, false, true, "festival", "red", "gregorian",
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
	if event.CountdownType != "todo" {
		t.Fatalf("legacy todo countdown type = %q", event.CountdownType)
	}
	var reminder model.CalendarEvent
	if err := db.Where("title = ?", "旧提醒").First(&reminder).Error; err != nil {
		t.Fatal(err)
	}
	if reminder.CountdownType != "reminder" || len(reminder.ReminderMinutes) != 1 || reminder.ReminderMinutes[0] != 60 {
		t.Fatalf("legacy event backfill = %#v", reminder)
	}
	var festival model.CalendarEvent
	if err := db.Where("title = ?", "节日").First(&festival).Error; err != nil {
		t.Fatal(err)
	}
	if festival.CountdownType != "festival" || festival.CountdownTone != "red" || len(festival.ReminderMinutes) != 0 {
		t.Fatalf("festival should keep its marker without reminders: %#v", festival)
	}
}
