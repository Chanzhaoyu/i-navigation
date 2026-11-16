// Package seed 在首次启动时放进管理员和示例导航，并补齐角色、设置和内置订阅。
//
// 它不是迁移。已经有用户或分类之后不会覆盖现有内容，也不会把密码重置回环境变量。
// EnsureFeed 每次启动都会确认中国节假日订阅存在且启用，防止被误删后永久消失。
package seed

import (
	"errors"
	"fmt"
	"log/slog"

	"github.com/redon-chen/navigation/internal/config"
	"github.com/redon-chen/navigation/internal/model"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// Run 依次保证管理员和示例数据。main 在 AutoMigrate 之后调用。
func Run(db *gorm.DB, cfg *config.Config) error {
	if err := EnsureAdmin(db, cfg.AdminUsername, cfg.AdminPassword); err != nil {
		return err
	}
	if err := EnsureRoles(db, cfg.AdminUsername); err != nil {
		return err
	}
	if err := EnsureSettings(db); err != nil {
		return err
	}
	if err := EnsureDemo(db); err != nil {
		return err
	}
	if err := EnsureTags(db); err != nil {
		return err
	}
	return EnsureFeed(db)
}

// EnsureAdmin 只在用户表为空时创建一个人。
// bcrypt.DefaultCost 目前是 10，和 Node 里 bcrypt.hash(password, 10) 的 cost 相同。
// 哈希结果每次都不一样（盐是随机的），校验时用 CompareHashAndPassword，不要自己比字符串。
func EnsureAdmin(db *gorm.DB, username, password string) error {
	var count int64
	if err := db.Model(&model.User{}).Count(&count).Error; err != nil {
		return fmt.Errorf("统计用户: %w", err)
	}
	if count > 0 {
		return nil
	}
	if username == "" || password == "" {
		return fmt.Errorf("用户表是空的，但 ADMIN_USERNAME / ADMIN_PASSWORD 也是空的")
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("哈希密码: %w", err)
	}
	user := model.User{
		Username:     username,
		PasswordHash: string(hash),
		Role:         model.RoleAdmin,
	}
	if err := db.Create(&user).Error; err != nil {
		return fmt.Errorf("创建管理员: %w", err)
	}
	// 只打用户名。密码留在环境变量和 README 里，不要进日志。
	slog.Info("已创建初始管理员（仅首次启动）", "username", username)
	return nil
}

type demoLink struct {
	Name        string
	URL         string
	Description string
}

type demoCategory struct {
	Name  string
	Icon  string
	Links []demoLink
}

// EnsureDemo 在没有任何分类时放一份可以马上看的导航。
// 链接的 icon 留空，前端会退回站点 favicon，再不行就用首字。
func EnsureDemo(db *gorm.DB) error {
	var count int64
	if err := db.Model(&model.Category{}).Count(&count).Error; err != nil {
		return fmt.Errorf("统计分类: %w", err)
	}
	if count > 0 {
		return nil
	}

	demos := []demoCategory{
		{
			Name: "日常", Icon: "✦",
			Links: []demoLink{
				{"Google", "https://www.google.com", "先搜一下"},
				{"Gmail", "https://mail.google.com", "邮件"},
				{"GitHub", "https://github.com", "代码和协作"},
				{"YouTube", "https://www.youtube.com", "视频"},
				{"Wikipedia", "https://www.wikipedia.org", "百科"},
			},
		},
		{
			Name: "前端", Icon: "◈",
			Links: []demoLink{
				{"MDN", "https://developer.mozilla.org", "Web 平台文档"},
				{"React", "https://react.dev", "界面库"},
				{"TypeScript", "https://www.typescriptlang.org", "给 JavaScript 加类型"},
				{"Vite", "https://vite.dev", "开发服务器和构建"},
				{"Tailwind CSS", "https://tailwindcss.com", "用类名写样式"},
				{"Can I use", "https://caniuse.com", "浏览器兼容性"},
			},
		},
		{
			Name: "Go", Icon: "▣",
			Links: []demoLink{
				{"Go 官网", "https://go.dev", "语言、标准库和博客"},
				{"A Tour of Go", "https://go.dev/tour/", "交互式语法教程"},
				{"Effective Go", "https://go.dev/doc/effective_go", "惯用法，读完 Tour 再看"},
				{"Gin", "https://gin-gonic.com/docs/", "这个项目用的 HTTP 框架"},
				{"GORM", "https://gorm.io/docs/", "这个项目用的 ORM"},
			},
		},
		{
			Name: "设计", Icon: "◌",
			Links: []demoLink{
				{"Figma", "https://www.figma.com", "界面稿"},
				{"Lucide", "https://lucide.dev", "本站用的图标集"},
				{"Coolors", "https://coolors.co", "配色"},
				{"Unsplash", "https://unsplash.com", "图片"},
			},
		},
		{
			Name: "阅读", Icon: "✎",
			Links: []demoLink{
				{"Hacker News", "https://news.ycombinator.com", "技术社区"},
				{"V2EX", "https://www.v2ex.com", "中文技术讨论"},
				{"少数派", "https://sspai.com", "应用和数字生活"},
				{"Lobsters", "https://lobste.rs", "更安静的技术链接"},
			},
		},
	}

	// 一个事务里种完。中途失败就整批回滚，避免留下半截分类。
	err := db.Transaction(func(tx *gorm.DB) error {
		for ci, cat := range demos {
			row := model.Category{
				Name:    cat.Name,
				Icon:    cat.Icon,
				Sort:    ci,
				Enabled: true,
			}
			if err := tx.Create(&row).Error; err != nil {
				return err
			}
			for li, link := range cat.Links {
				item := model.Link{
					CategoryID:  row.ID,
					Name:        link.Name,
					URL:         link.URL,
					Description: link.Description,
					Sort:        li,
					Enabled:     true,
				}
				if err := tx.Create(&item).Error; err != nil {
					return err
				}
			}
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("写入示例导航: %w", err)
	}
	slog.Info("已写入示例导航（仅分类表为空时）", "categories", len(demos))
	return nil
}

// EnsureRoles 补上旧库里还没有 role 的账号，并保证环境变量里的管理员一直是超级管理员。
func EnsureRoles(db *gorm.DB, adminUsername string) error {
	if err := db.Model(&model.User{}).Where("username = ?", adminUsername).Update("role", model.RoleAdmin).Error; err != nil {
		return err
	}
	return db.Model(&model.User{}).Where("role IS NULL OR role = ''").Update("role", model.RoleUser).Error
}

func EnsureSettings(db *gorm.DB) error {
	var count int64
	if err := db.Model(&model.Setting{}).Where("key = ?", model.SettingRegistration).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	return db.Create(&model.Setting{Key: model.SettingRegistration, Value: "true"}).Error
}

func EnsureTags(db *gorm.DB) error {
	var count int64
	if err := db.Model(&model.Tag{}).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	tags := []model.Tag{
		{Name: "GitHub", URL: "https://github.com", Icon: "lucide:github", Sort: 0, Enabled: true},
		{Name: "MDN", URL: "https://developer.mozilla.org", Icon: "favicon", Sort: 1, Enabled: true},
		{Name: "Go", URL: "https://go.dev", Icon: "lucide:box", Sort: 2, Enabled: true},
	}
	for _, tag := range tags {
		if err := db.Select("Name", "URL", "Icon", "Sort", "Enabled", "OwnerID").Create(&tag).Error; err != nil {
			return err
		}
	}
	slog.Info("已写入示例快捷标签")
	return nil
}

func EnsureFeed(db *gorm.DB) error {
	const name = "中国法定节假日"
	const rawURL = "https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master"

	var row model.CalendarFeed
	err := db.Where("kind = ?", "holiday-cn").Order("id asc").First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		row = model.CalendarFeed{
			Name:    name,
			URL:     rawURL,
			Kind:    "holiday-cn",
			Builtin: true,
			Enabled: true,
		}
		if err := db.Select("Name", "URL", "Kind", "Builtin", "Enabled").Create(&row).Error; err != nil {
			return err
		}
		slog.Info("已写入默认节假日订阅", "url", row.URL)
		return nil
	}
	if err != nil {
		return err
	}
	// 老库没有 builtin 列，启动时补标记；误删的内置项由上面的分支重建。
	return db.Model(&row).Updates(map[string]any{
		"builtin": true,
		"enabled": true,
	}).Error
}
