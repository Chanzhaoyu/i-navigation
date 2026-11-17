// Package database 打开 SQLite 并建表。
//
// 驱动用 github.com/glebarez/sqlite，底层是 modernc.org/sqlite（纯 Go 翻译的 SQLite）。
// 不需要 CGO，也就不需要在本机装 gcc。Apple Silicon 上 `CGO_ENABLED=0 go build` 可以直接出二进制。
// 官方的 gorm.io/driver/sqlite 依赖 github.com/mattn/go-sqlite3，那个是 C 绑定，交叉编译会痛苦很多。
package database

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/glebarez/sqlite"
	"github.com/redon-chen/navigation/internal/config"
	"github.com/redon-chen/navigation/internal/model"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// Open 连接数据库。*gorm.DB 可以理解成 PrismaClient：一个可复用的查询入口，本身不大，内部管着连接。
// 返回指针是 Go 数据库库的惯例。调用方不要复制这个结构体。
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
		// _pragma 是这个纯 Go 驱动的 DSN 写法，用来在每次连接时执行 PRAGMA。
		// foreign_keys：SQLite 默认不强制外键，不开的话 ON DELETE CASCADE 是摆设。
		// busy_timeout：文件被锁时最多等 5 秒，而不是立刻 SQLITE_BUSY。
		// journal_mode=WAL：读和写可以稍微重叠，个人站足够。
		dsn += "?_pragma=busy_timeout(5000)&_pragma=foreign_keys(1)&_pragma=journal_mode(WAL)"
	}

	// 开发环境把 SQL 打出来，相当于 Prisma 的 log: ['query']。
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
	// SQLite 同一个文件上并发写会互相等锁。个人导航的写入极少，
	// 把连接池收成 1，行为和 Node 里的 better-sqlite3（单连接）接近，省掉一堆「database is locked」。
	sqlDB.SetMaxOpenConns(1)

	return db, nil
}

// Migrate 按 struct 补齐表结构。已经有的列不会删，也不会改名。
// 项目还小，所以没用迁移文件；以后表稳定了再引入版本化迁移也不迟。
func Migrate(db *gorm.DB) error {
	if err := db.AutoMigrate(
		&model.User{},
		&model.UserSession{},
		&model.Category{},
		&model.Link{},
		&model.Tag{},
		&model.HiddenItem{},
		&model.Setting{},
		&model.DailyQuote{},
		&model.CalendarEvent{},
		&model.CalendarFeed{},
		&model.FeedItem{},
		&model.Favorite{},
		&model.LinkVisit{},
		&model.LinkEnv{},
		&model.LinkParam{},
		&model.LinkNote{},
		&model.LinkParamMemory{},
	); err != nil {
		return fmt.Errorf("自动迁移: %w", err)
	}
	// 老数据只有 links.url。补一行默认环境，不改原来的地址。
	if err := backfillLinkEnvs(db); err != nil {
		return err
	}
	return backfillEventReminders(db)
}

func backfillLinkEnvs(db *gorm.DB) error {
	var links []model.Link
	if err := db.
		Where("url <> ''").
		Where("NOT EXISTS (SELECT 1 FROM link_envs WHERE link_envs.link_id = links.id)").
		Find(&links).Error; err != nil {
		return err
	}
	rows := make([]model.LinkEnv, 0, len(links))
	for _, link := range links {
		rows = append(rows, model.LinkEnv{
			LinkID: link.ID, Name: "正式", URL: link.URL, Color: "#2563eb", IsDefault: true, Sort: 0,
		})
	}
	if len(rows) > 0 {
		return db.Create(&rows).Error
	}
	return nil
}

func backfillEventReminders(db *gorm.DB) error {
	var events []model.CalendarEvent
	if err := db.Where("countdown = ? AND (reminder_minutes IS NULL OR reminder_minutes = '')", true).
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
