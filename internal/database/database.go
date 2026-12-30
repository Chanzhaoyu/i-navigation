// Package database 打开 SQLite 并建表。
//
// 驱动用 glebarez/sqlite（纯 Go 的 modernc SQLite），不需要 CGO 和 gcc，
// 交叉编译和 Apple Silicon 构建都更省事。
package database

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// Open 连接数据库，返回可复用的查询入口。调用方不要复制 *gorm.DB。
func Open(cfg *config.Config) (*gorm.DB, error) {
	dsn := cfg.DatabasePath

	// :memory: 只在测试里偶尔用。普通路径要先确保目录存在，否则 SQLite 不会替你 mkdir。
	if dsn != ":memory:" && !strings.HasPrefix(dsn, "file:") {
		dir := filepath.Dir(dsn)
		if dir != "" && dir != "." {
			if err := os.MkdirAll(dir, 0o755); err != nil {
				return nil, fmt.Errorf("创建数据库目录: %w", err)
			}
		}
	}
	// URI 和内存数据库也需要外键检查；已有查询参数时用 & 继续追加。
	separator := "?"
	if strings.Contains(dsn, "?") {
		separator = "&"
	}
	dsn += separator + "_pragma=busy_timeout(5000)&_pragma=foreign_keys(1)&_pragma=journal_mode(WAL)"

	// 开发环境把 SQL 打出来，方便排查。
	level := logger.Warn
	if cfg.Env != "production" {
		level = logger.Info
	}

	db, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{
		Logger: logger.Default.LogMode(level),
	})
	if err != nil {
		return nil, fmt.Errorf("打开 sqlite: %w", err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("取出 sql.DB: %w", err)
	}
	// SQLite 同一文件上的并发写会互相等锁。个人导航写入极少，
	// 连接池收成 1，避免一堆「database is locked」。
	sqlDB.SetMaxOpenConns(1)

	return db, nil
}

// Migrate 按 struct 补齐表结构，已有的列不会删或改名。
// 项目还小，暂不用版本化迁移文件。
func Migrate(db *gorm.DB) error {
	if err := db.AutoMigrate(
		&model.User{},
		&model.UserSession{},
		&model.Category{},
		&model.Link{},
		&model.Tag{},
		&model.HiddenItem{},
		&model.Setting{},
		&model.CalendarEvent{},
		&model.EventDismissal{},
		&model.CalendarFeed{},
		&model.FeedItem{},
		&model.Favorite{},
		&model.LinkVisit{},
		&model.LinkEnv{},
		&model.LinkParam{},
		&model.LinkNote{},
		&model.LinkParamMemory{},
		&model.ChangelogEntry{},
	); err != nil {
		return fmt.Errorf("自动迁移: %w", err)
	}
	if err := backfillEventCountdown(db); err != nil {
		return err
	}
	return backfillEventReminders(db)
}

// backfillEventCountdown 给旧版本开启过倒计时的记录补上明确类型。
// 旧版本只允许待办倒计时，因此待办记为 todo，其余历史数据记为 reminder。
func backfillEventCountdown(db *gorm.DB) error {
	return db.Model(&model.CalendarEvent{}).
		Where("countdown = ? AND (countdown_type IS NULL OR countdown_type = '')", true).
		Update("countdown_type", gorm.Expr("CASE WHEN kind = ? THEN ? ELSE ? END", "todo", "todo", "reminder")).Error
}

func backfillEventReminders(db *gorm.DB) error {
	var events []model.CalendarEvent
	if err := db.Where("countdown = ? AND countdown_type <> ? AND (reminder_minutes IS NULL OR reminder_minutes = '')", true, "festival").
		Find(&events).Error; err != nil {
		return err
	}
	for _, event := range events {
		minutes := event.RemindBeforeMinutes
		if minutes <= 0 {
			minutes = 1440
		}
		event.ReminderMinutes = []int{minutes}
		if err := db.Model(&event).Select("ReminderMinutes").Updates(&event).Error; err != nil {
			return err
		}
	}
	return nil
}
