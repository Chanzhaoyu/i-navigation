// Package model 定义数据库表对应的结构体，以及返回给前端的 DTO。
//
// 对比 Node/Prisma：Prisma 是先写 schema.prisma，再生成 TypeScript 类型。
// GORM 反过来，你手写 Go struct，启动时 AutoMigrate 把缺的表和列补上
// （接近 prisma db push，不是带版本历史的 prisma migrate）。
//
// 反引号里的 `gorm:"..."` 和 `json:"..."` 叫结构体标签（struct tag）。
// 它们只是字符串元数据，类似 class-validator 的装饰器，由库自己用反射读出来。
// Go 本身并不认识 gorm 或 json 这两个词。
package model

import "time"

// 角色先只认这两种。字段用字符串而不是布尔，是为了以后加 editor 时不用改表。
// 授权集中在 middleware 和 service，不要在每个 handler 里重复判断。
const (
	RoleAdmin = "admin" // 超级管理员：管理公开数据、用户、订阅
	RoleUser  = "user"
)

// User 是可以登录的账号。首次启动会按环境变量种一个超级管理员。
type User struct {
	// uint 是无符号整数。零值是 0，插入前表示「数据库还没分配主键」。
	// 对比 JS：数字没有 undefined，Go 每个类型都有可用的零值。
	ID           uint   `gorm:"primaryKey" json:"id"`
	Username     string `gorm:"size:64;uniqueIndex;not null" json:"username"`
	PasswordHash string `gorm:"size:255;not null" json:"-"` // json:"-"：序列化时丢掉，别把哈希返回给浏览器
	Role         string `gorm:"size:16;not null;default:user" json:"role"`
	// DisplayName 和 Icon 是用户对站点品牌的个人覆盖。空字符串表示沿用站点默认。
	DisplayName string `gorm:"size:64" json:"-"`
	Icon        string `gorm:"type:text" json:"-"`
	// Preferences 是这个用户自己的外观。整段 JSON 存在一列里，
	// 类似 Prisma 的 Json 字段，而不是为每个旋钮单独建列。
	Preferences string `gorm:"type:text" json:"-"`
	// CurrentEnv 是首页「当前环境」。空字符串表示各链接用自己的默认环境。
	CurrentEnv string `gorm:"size:32" json:"-"`
	// Widgets 是首页组件顺序和设置的 JSON。空字符串使用默认配置。
	Widgets string `gorm:"type:text;default:''" json:"-"`
	// TokenVersion 随密码变更递增。JWT 里带着签发时的版本，旧 token 会立即失效。
	TokenVersion uint      `gorm:"not null;default:0" json:"-"`
	CreatedAt    time.Time `json:"createdAt"`
	UpdatedAt    time.Time `json:"updatedAt"`
}

// UserSession 是可撤销的登录设备。JWT 里只带 SessionID，撤销后立即失效。
type UserSession struct {
	ID         uint       `gorm:"primaryKey" json:"id"`
	UserID     uint       `gorm:"not null;index" json:"userId"`
	UserAgent  string     `gorm:"size:512" json:"userAgent"`
	IP         string     `gorm:"size:64" json:"ip"`
	CreatedAt  time.Time  `json:"createdAt"`
	LastSeenAt time.Time  `gorm:"not null;index" json:"lastSeenAt"`
	ExpiresAt  time.Time  `gorm:"not null;index" json:"expiresAt"`
	RevokedAt  *time.Time `json:"revokedAt"`
}

type SessionDTO struct {
	ID         uint      `json:"id"`
	UserAgent  string    `json:"userAgent"`
	IP         string    `json:"ip"`
	CreatedAt  time.Time `json:"createdAt"`
	LastSeenAt time.Time `json:"lastSeenAt"`
	ExpiresAt  time.Time `json:"expiresAt"`
	Current    bool      `json:"current"`
}

// Category 是导航分类。Sort 越小越靠前，拖拽排序只改这一列。
type Category struct {
	ID   uint   `gorm:"primaryKey" json:"id"`
	Name string `gorm:"size:64;not null" json:"name"`
	// 图标是一段带前缀的文本：lucide:github、emoji:✦、favicon、url:https://...
	// 自定义图片可以是 data URL，不能再用 size:64，否则地址会被截断。
	Icon string `gorm:"type:text" json:"icon"`
	Sort int    `gorm:"not null;default:0;index" json:"sort"`
	// 不要写 default:true。GORM 会把 false 当成「没填」，然后套上默认值，
	// 创建「关闭的分类」会变成打开。启用与否由 service 显式赋值。
	Enabled bool `gorm:"not null" json:"enabled"`
	// OwnerID 为空表示公开数据，只有超级管理员能改。
	// *uint 才能表示 NULL：uint 的零值是 0，分不出「没主人」和「用户 0」。
	// 这和 JS 里 ownerId: number | null 是一回事。
	OwnerID *uint `gorm:"index" json:"ownerId"`
	// 级联删除写在「一」这边。GORM 根据这个标签给 links.category_id 建外键，
	// 并带上 ON DELETE CASCADE。json:"-" 避免和 Link 来回嵌套时编码死循环。
	Links     []Link    `gorm:"constraint:OnUpdate:CASCADE,OnDelete:CASCADE" json:"-"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// Link 是一条书签。CategoryID 上的级联删除见 service 和数据库约束：
// 删分类时，属于它的链接一起删。
type Link struct {
	ID         uint     `gorm:"primaryKey" json:"id"`
	CategoryID uint     `gorm:"not null;index" json:"categoryId"`
	Category   Category `json:"-"`
	// 公开链接 OwnerID 为空。普通用户加在自己名下的链接 OwnerID 是他自己，可以挂在公开分类下。
	OwnerID *uint  `gorm:"index" json:"ownerId"`
	Name    string `gorm:"size:128;not null" json:"name"`
	URL     string `gorm:"size:2048;not null" json:"url"`
	// nil 表示旧记录，可从旧环境读取标识；空字符串表示明确不显示标识。
	Label       *string `gorm:"size:32" json:"label"`
	Description string  `gorm:"size:512" json:"description"`
	// PublicNote 所有能看到这条链接的人都能读。只有主人能改（公开链接的主人是管理员）。
	PublicNote string      `gorm:"type:text" json:"publicNote"`
	Icon       string      `gorm:"type:text" json:"icon"`
	Sort       int         `gorm:"not null;default:0;index" json:"sort"`
	Enabled    bool        `gorm:"not null" json:"enabled"`
	Envs       []LinkEnv   `gorm:"constraint:OnUpdate:CASCADE,OnDelete:CASCADE" json:"-"`
	Params     []LinkParam `gorm:"constraint:OnUpdate:CASCADE,OnDelete:CASCADE" json:"-"`
	CreatedAt  time.Time   `json:"createdAt"`
	UpdatedAt  time.Time   `json:"updatedAt"`
}

// LinkEnv 是同一条链接在不同环境的地址。正式、测试、预发可以各有一个。
// URL 可以带 {{变量}}，打开时再填。
type LinkEnv struct {
	ID        uint   `gorm:"primaryKey" json:"id"`
	LinkID    uint   `gorm:"not null;index" json:"linkId"`
	Name      string `gorm:"size:32;not null" json:"name"`
	URL       string `gorm:"size:2048;not null" json:"url"`
	Color     string `gorm:"size:16" json:"color"`
	IsDefault bool   `gorm:"not null" json:"isDefault"`
	Sort      int    `gorm:"not null;default:0" json:"sort"`
}

// LinkParam 描述模板里的一个变量。Type 为 text、number 或 select。
type LinkParam struct {
	ID           uint   `gorm:"primaryKey" json:"id"`
	LinkID       uint   `gorm:"not null;index" json:"linkId"`
	Key          string `gorm:"size:32;not null" json:"key"`
	Label        string `gorm:"size:64" json:"label"`
	DefaultValue string `gorm:"size:256" json:"defaultValue"`
	Type         string `gorm:"size:16;not null" json:"type"`
	Options      string `gorm:"type:text" json:"options"`
	Required     bool   `gorm:"not null" json:"required"`
	Sort         int    `gorm:"not null;default:0" json:"sort"`
}
