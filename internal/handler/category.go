package handler

import (
	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

// CategoryHandler 是管理端分类接口，路由上已经套了 JWT 中间件。
type CategoryHandler struct {
	categories *service.CategoryService
}

func NewCategoryHandler(categories *service.CategoryService) *CategoryHandler {
	return &CategoryHandler{categories: categories}
}

type CategoryCreateRequest struct {
	Name    string `json:"name" binding:"required,max=64"`
	Icon    string `json:"icon" binding:"max=100000"`
	Enabled *bool  `json:"enabled"`
}

type CategoryUpdateRequest struct {
	Name    *string `json:"name" binding:"omitempty,max=64"`
	Icon    *string `json:"icon" binding:"omitempty,max=100000"`
	Enabled *bool   `json:"enabled"`
}

// ReorderRequest 的 ids 是拖拽结束后的完整顺序。
type ReorderRequest struct {
	IDs []uint `json:"ids" binding:"required,min=1,dive,gt=0"`
}

// List 管理端分类列表，含每类的链接数量。
//
//	@Summary		分类列表
//	@Tags			admin-categories
//	@Produce		json
//	@Security		BearerAuth
//	@Success		200	{object}	response.Envelope
//	@Failure		401	{object}	response.Envelope
//	@Router			/api/admin/categories [get]
func (h *CategoryHandler) List(c *gin.Context) {
	items, err := h.categories.List()
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, items)
}

// Create 新建分类，排序号自动排到末尾。
//
//	@Summary		新建分类
//	@Tags			admin-categories
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			body	body		CategoryCreateRequest	true	"分类"
//	@Success		200		{object}	response.Envelope
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Router			/api/admin/categories [post]
func (h *CategoryHandler) Create(c *gin.Context) {
	var req CategoryCreateRequest
	if !bindJSON(c, &req) {
		return
	}
	item, err := h.categories.Create(service.CategoryInput{
		Name:    req.Name,
		Icon:    req.Icon,
		Enabled: req.Enabled,
	})
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, item)
}

// Update 局部更新。没传的字段保持原样，可以只传 {"enabled": false}。
//
//	@Summary		更新分类
//	@Tags			admin-categories
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			id		path		int						true	"分类 ID"
//	@Param			body	body		CategoryUpdateRequest	true	"要改的字段"
//	@Success		200		{object}	response.Envelope
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Failure		404		{object}	response.Envelope
//	@Router			/api/admin/categories/{id} [put]
func (h *CategoryHandler) Update(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req CategoryUpdateRequest
	if !bindJSON(c, &req) {
		return
	}
	item, err := h.categories.Update(id, service.CategoryPatch{
		Name:    req.Name,
		Icon:    req.Icon,
		Enabled: req.Enabled,
	})
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, item)
}

// Delete 删除分类及其链接。
//
//	@Summary		删除分类
//	@Tags			admin-categories
//	@Produce		json
//	@Security		BearerAuth
//	@Param			id	path		int	true	"分类 ID"
//	@Success		200	{object}	response.Envelope
//	@Failure		401	{object}	response.Envelope
//	@Failure		404	{object}	response.Envelope
//	@Router			/api/admin/categories/{id} [delete]
func (h *CategoryHandler) Delete(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.categories.Delete(id); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

// Reorder 按 ids 的顺序重写 sort。
// 路径放在 /api/admin/reorder/categories，而不是 /categories/reorder。
// Gin 使用的 httprouter 不允许同一层同时存在 /categories/:id 和 /categories/reorder，会在启动时 panic。
//
//	@Summary		分类排序
//	@Tags			admin-categories
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			body	body		ReorderRequest	true	"新顺序"
//	@Success		200		{object}	response.Envelope
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Router			/api/admin/reorder/categories [put]
func (h *CategoryHandler) Reorder(c *gin.Context) {
	var req ReorderRequest
	if !bindJSON(c, &req) {
		return
	}
	if err := h.categories.Reorder(req.IDs); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"ids": req.IDs})
}
