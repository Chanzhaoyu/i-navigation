package model

import "time"

// HideCategory / HideTag 是 HiddenItem.Kind 的取值。
const (
	HideCategory = "category"
	HideTag      = "tag"
)

const SettingRegistration = "registration_enabled"
const SettingTheme = "theme_default"
const SettingBranding = "site_branding"

// Tag 是顶栏上的短链接，和分类里的书签不是同一张表。
type Tag struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	OwnerID   *uint     `gorm:"index" json:"ownerId"`
	Name      string    `gorm:"size:32;not null" json:"name"`
	URL       string    `gorm:"size:1024;not null" json:"url"`
	Icon      string    `gorm:"type:text" json:"icon"`
	Sort      int       `gorm:"not null;default:0;index" json:"sort"`
	Enabled   bool      `gorm:"not null" json:"enabled"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// HiddenItem 记录某个用户不想在自己的首页看到的公开分类或公开标签。
type HiddenItem struct {
	UserID uint   `gorm:"primaryKey"`
	Kind   string `gorm:"primaryKey;size:16"`
	ItemID uint   `gorm:"primaryKey"`
}

// EventDismissal 记录用户从自己首页手动关闭的倒计时日程，不影响其他用户。
// 日程被修改或删除时会清掉对应记录，让更新后的内容重新出现。
type EventDismissal struct {
	UserID      uint      `gorm:"primaryKey"`
	EventID     uint      `gorm:"primaryKey"`
	DismissedAt time.Time `gorm:"not null"`
}

// LinkNote 是某个用户写在一条链接上的私人备注。别人看不到，包括管理员。
type LinkNote struct {
	UserID uint   `gorm:"primaryKey"`
	LinkID uint   `gorm:"primaryKey"`
	Body   string `gorm:"type:text"`
}

// LinkParamMemory 记住这个用户上次打开某条链接时填的变量。
type LinkParamMemory struct {
	UserID uint   `gorm:"primaryKey"`
	LinkID uint   `gorm:"primaryKey"`
	Values string `gorm:"type:text"`
}

// Favorite 是用户收藏的一条链接。
type Favorite struct {
	UserID    uint `gorm:"primaryKey"`
	LinkID    uint `gorm:"primaryKey"`
	CreatedAt time.Time
}

// LinkVisit 记录用户最近打开的链接，供首页“最近访问”组件使用。
type LinkVisit struct {
	UserID        uint      `gorm:"primaryKey"`
	LinkID        uint      `gorm:"primaryKey"`
	LastVisitedAt time.Time `gorm:"not null;index"`
	Count         int       `gorm:"not null;default:1"`
}

// Setting 是站点开关的键值行。Value 用 text：外观默认值是一整段 JSON，放不进 255 个字符。
type Setting struct {
	Key   string `gorm:"primaryKey;size:64"`
	Value string `gorm:"type:text;not null"`
}

// CalendarEvent 是日程。公开事件 OwnerID 为空。
// 生日用 Month/Day 加 RepeatYearly，农历生日的月日是农历。
type CalendarEvent struct {
	ID           uint   `gorm:"primaryKey" json:"id"`
	OwnerID      *uint  `gorm:"index" json:"ownerId"`
	Title        string `gorm:"size:128;not null" json:"title"`
	Notes        string `gorm:"size:512" json:"notes"`
	Kind         string `gorm:"size:16;not null" json:"kind"` // birthday, todo, event
	AllDay       bool   `gorm:"not null" json:"allDay"`
	EventDate    string `gorm:"size:10;index" json:"eventDate"` // 非重复事件的公历日期
	StartTime    string `gorm:"size:5" json:"startTime"`        // HH:MM，可空
	EndTime      string `gorm:"size:5" json:"endTime"`
	RepeatYearly bool   `gorm:"not null" json:"repeatYearly"`
	// Countdown 把条目显示在首页。CountdownType 标记展示类型：festival、todo、reminder。
	Countdown     bool   `gorm:"not null;default:false" json:"countdown"`
	CountdownType string `gorm:"size:16;not null;default:''" json:"countdownType"`
	CountdownTone string `gorm:"size:16;not null;default:''" json:"countdownTone"`
	// RemindBeforeMinutes 是旧版单档提醒，保留列兼容旧客户端；保存时同步为 ReminderMinutes 的第一档。
	RemindBeforeMinutes int `gorm:"not null;default:0" json:"remindBeforeMinutes"`
	// ReminderMinutes 按分钟保存多档提醒，从大到小排列。serializer:json 让 SQLite 里仍是一列 TEXT。
	ReminderMinutes []int     `gorm:"serializer:json;type:text" json:"reminderMinutes"`
	Calendar        string    `gorm:"size:16;not null" json:"calendar"` // gregorian, lunar
	Month           int       `json:"month"`
	Day             int       `json:"day"`
	CreatedAt       time.Time `json:"createdAt"`
	UpdatedAt       time.Time `json:"updatedAt"`
}

// CalendarFeed 是管理员添加的订阅。Kind 为 holiday-cn、holiday-json 或 ics。
// Builtin 的内置订阅由 seed.EnsureFeed 维护，不能通过接口删除。
type CalendarFeed struct {
	ID            uint       `gorm:"primaryKey" json:"id"`
	Name          string     `gorm:"size:64;not null" json:"name"`
	URL           string     `gorm:"size:1024;not null" json:"url"`
	Kind          string     `gorm:"size:16;not null" json:"kind"`
	Builtin       bool       `gorm:"not null;default:false" json:"builtin"`
	Enabled       bool       `gorm:"not null" json:"enabled"`
	LastFetchedAt *time.Time `json:"lastFetchedAt"`
	LastError     string     `gorm:"size:512" json:"lastError"`
	CreatedAt     time.Time  `json:"createdAt"`
	UpdatedAt     time.Time  `json:"updatedAt"`
}

// FeedItem 是订阅拉下来的缓存。IsOff 为空表示普通 ICS 事件；
// true 是放假（休），false 是调休上班（班）。
type FeedItem struct {
	ID     uint   `gorm:"primaryKey" json:"id"`
	FeedID uint   `gorm:"index;not null" json:"feedId"`
	Date   string `gorm:"size:10;index;not null" json:"date"`
	Title  string `gorm:"size:128;not null" json:"title"`
	IsOff  *bool  `json:"isOff"`
}

// ChangelogEntry 是站点更新日志。ReleaseAt 可覆盖公开页所显示的发布时间，
// PublishedAt 仍记录实际发布操作；草稿仅管理员可见。
type ChangelogEntry struct {
	ID          uint       `gorm:"primaryKey" json:"id"`
	Version     string     `gorm:"size:32;not null" json:"version"`
	Title       string     `gorm:"size:160;not null" json:"title"`
	Summary     string     `gorm:"size:500" json:"summary"`
	Body        string     `gorm:"type:text;not null" json:"body"`
	Published   bool       `gorm:"not null;index" json:"published"`
	ReleaseAt   *time.Time `json:"releaseAt"`
	PublishedAt *time.Time `gorm:"index" json:"publishedAt"`
	CreatedAt   time.Time  `json:"createdAt"`
	UpdatedAt   time.Time  `json:"updatedAt"`
}
