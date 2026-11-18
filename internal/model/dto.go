package model

import "time"

// DTO 是 API 的返回形状，和表结构分开，避免把密码哈希或循环关联直接序列化出去。
// json 标签用 camelCase，前端不必跟着 Go 的字段名走。

// UserDTO 是登录后能看到的用户信息，没有密码哈希。
type UserDTO struct {
	ID          uint      `json:"id"`
	Username    string    `json:"username"`
	DisplayName string    `json:"displayName"`
	Icon        string    `json:"icon"`
	Role        string    `json:"role"`
	CreatedAt   time.Time `json:"createdAt"`
}

// BrandingDTO 是站点默认品牌。用户自己的覆盖值放在 UserDTO 上。
type BrandingDTO struct {
	Name string `json:"name"`
	Icon string `json:"icon"`
}

// LoginResult 是 POST /api/auth/login 的 data。
type LoginResult struct {
	Token string  `json:"token"`
	User  UserDTO `json:"user"`
}

// CategoryDTO 是管理端的分类。LinkCount 不是表字段，查询时另外算。
type CategoryDTO struct {
	ID        uint      `json:"id"`
	Name      string    `json:"name"`
	Icon      string    `json:"icon"`
	Sort      int       `json:"sort"`
	Enabled   bool      `json:"enabled"`
	OwnerID   *uint     `json:"ownerId"`
	LinkCount int64     `json:"linkCount"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// LinkDTO 是管理端的链接，带上分类名，表格不用再查一遍。
type LinkDTO struct {
	ID           uint       `json:"id"`
	CategoryID   uint       `json:"categoryId"`
	CategoryName string     `json:"categoryName"`
	Name         string     `json:"name"`
	URL          string     `json:"url"`
	Label        string     `json:"label"`
	LabelColor   string     `json:"labelColor"`
	Description  string     `json:"description"`
	PublicNote   string     `json:"publicNote"`
	Icon         string     `json:"icon"`
	Envs         []EnvDTO   `json:"envs"`
	Params       []ParamDTO `json:"params"`
	Sort         int        `json:"sort"`
	Enabled      bool       `json:"enabled"`
	OwnerID      *uint      `json:"ownerId"`
	CreatedAt    time.Time  `json:"createdAt"`
	UpdatedAt    time.Time  `json:"updatedAt"`
}

type EnvDTO struct {
	ID        uint   `json:"id"`
	Name      string `json:"name"`
	URL       string `json:"url"`
	Color     string `json:"color"`
	IsDefault bool   `json:"isDefault"`
	Sort      int    `json:"sort"`
}

type ParamDTO struct {
	Key          string   `json:"key"`
	Label        string   `json:"label"`
	DefaultValue string   `json:"defaultValue"`
	Type         string   `json:"type"`
	Options      []string `json:"options"`
	Required     bool     `json:"required"`
	Sort         int      `json:"sort"`
}

// NavLink 是公开页上的一条链接。不返回 enabled（公开接口已经滤掉关闭的）。
type NavLink struct {
	ID          uint              `json:"id"`
	Name        string            `json:"name"`
	URL         string            `json:"url"`
	Label       string            `json:"label"`
	LabelColor  string            `json:"labelColor"`
	Description string            `json:"description"`
	PublicNote  string            `json:"publicNote"`
	PrivateNote string            `json:"privateNote"`
	Icon        string            `json:"icon"`
	Sort        int               `json:"sort"`
	OwnerID     *uint             `json:"ownerId"`
	Envs        []EnvDTO          `json:"envs"`
	Params      []ParamDTO        `json:"params"`
	ParamValues map[string]string `json:"paramValues"`
}

// NavCategory 是公开页的一个分类，里面只有启用的链接。
type NavCategory struct {
	ID      uint      `json:"id"`
	Name    string    `json:"name"`
	Icon    string    `json:"icon"`
	Sort    int       `json:"sort"`
	OwnerID *uint     `json:"ownerId"`
	Links   []NavLink `json:"links"`
}
