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
// 授权判断集中在 service.CanWrite，不要在每个 handler 里写 if role == "editor"。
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
	// Preferences 是这个用户自己的外观。整段 JSON 存在一列里，
	// 类似 Prisma 的 Json 字段，而不是为每个旋钮单独建列。
	Preferences string    `gorm:"type:text" json:"-"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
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
	OwnerID     *uint     `gorm:"index" json:"ownerId"`
	Name        string    `gorm:"size:128;not null" json:"name"`
	URL         string    `gorm:"size:1024;not null" json:"url"`
	Description string    `gorm:"size:512" json:"description"`
	Icon        string    `gorm:"type:text" json:"icon"`
	Sort        int       `gorm:"not null;default:0;index" json:"sort"`
	Enabled     bool      `gorm:"not null" json:"enabled"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}
