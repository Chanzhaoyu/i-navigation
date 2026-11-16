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

// User 是管理员账号。没有公开注册，首次启动时按环境变量种一个。
type User struct {
	// uint 是无符号整数。零值是 0，插入前表示「数据库还没分配主键」。
	// 对比 JS：数字没有 undefined，Go 每个类型都有可用的零值。
	ID           uint      `gorm:"primaryKey" json:"id"`
	Username     string    `gorm:"size:64;uniqueIndex;not null" json:"username"`
	PasswordHash string    `gorm:"size:255;not null" json:"-"` // json:"-"：序列化时丢掉，别把哈希返回给浏览器
	CreatedAt    time.Time `json:"createdAt"`
	UpdatedAt    time.Time `json:"updatedAt"`
}

// Category 是导航分类。Sort 越小越靠前，拖拽排序只改这一列。
type Category struct {
	ID   uint   `gorm:"primaryKey" json:"id"`
	Name string `gorm:"size:64;not null" json:"name"`
	Icon string `gorm:"size:64" json:"icon"`
	Sort int    `gorm:"not null;default:0;index" json:"sort"`
	// 不要写 default:true。GORM 会把 false 当成「没填」，然后套上默认值，
	// 创建「关闭的分类」会变成打开。启用与否由 service 显式赋值。
	Enabled bool `gorm:"not null" json:"enabled"`
	// 级联删除写在「一」这边。GORM 根据这个标签给 links.category_id 建外键，
	// 并带上 ON DELETE CASCADE。json:"-" 避免和 Link 来回嵌套时编码死循环。
	Links     []Link    `gorm:"constraint:OnUpdate:CASCADE,OnDelete:CASCADE" json:"-"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// Link 是一条书签。CategoryID 上的级联删除见 service 和数据库约束：
// 删分类时，属于它的链接一起删。
type Link struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	CategoryID  uint      `gorm:"not null;index" json:"categoryId"`
	Category    Category  `json:"-"`
	Name        string    `gorm:"size:128;not null" json:"name"`
	URL         string    `gorm:"size:1024;not null" json:"url"`
	Description string    `gorm:"size:512" json:"description"`
	Icon        string    `gorm:"size:1024" json:"icon"`
	Sort        int       `gorm:"not null;default:0;index" json:"sort"`
	Enabled     bool      `gorm:"not null" json:"enabled"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}
