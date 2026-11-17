package handler

import (
	"strconv"

	"github.com/Chanzhaoyu/i-navigation/internal/middleware"
	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

// LinkHandler 是管理端书签接口。
type LinkHandler struct {
	links *service.LinkService
}

func NewLinkHandler(links *service.LinkService) *LinkHandler {
	return &LinkHandler{links: links}
}

type LinkCreateRequest struct {
	CategoryID  uint           `json:"categoryId" binding:"required,gt=0"`
	Name        string         `json:"name" binding:"required,max=128"`
	URL         string         `json:"url" binding:"required,max=2048"`
	Label       *string        `json:"label"`
	Description string         `json:"description" binding:"max=512"`
	PublicNote  string         `json:"publicNote" binding:"max=4000"`
	Icon        string         `json:"icon" binding:"max=100000"`
	Enabled     *bool          `json:"enabled"`
	Envs        []envRequest   `json:"envs"`
	Params      []paramRequest `json:"params"`
}

type LinkUpdateRequest struct {
	CategoryID  *uint           `json:"categoryId" binding:"omitempty,gt=0"`
	Name        *string         `json:"name" binding:"omitempty,max=128"`
	URL         *string         `json:"url" binding:"omitempty,max=2048"`
	Label       *string         `json:"label"`
	Description *string         `json:"description" binding:"omitempty,max=512"`
	PublicNote  *string         `json:"publicNote" binding:"omitempty,max=4000"`
	Icon        *string         `json:"icon" binding:"omitempty,max=100000"`
	Enabled     *bool           `json:"enabled"`
	Envs        *[]envRequest   `json:"envs"`
	Params      *[]paramRequest `json:"params"`
}

type BulkLinksRequest struct {
	IDs        []uint `json:"ids" binding:"required,min=1,max=500,dive,gt=0"`
	Action     string `json:"action" binding:"required"`
	CategoryID *uint  `json:"categoryId"`
}

type envRequest struct {
	Name      string `json:"name"`
	URL       string `json:"url"`
	Color     string `json:"color"`
	IsDefault bool   `json:"isDefault"`
}

type paramRequest struct {
	Key      string   `json:"key"`
	Label    string   `json:"label"`
	Default  string   `json:"defaultValue"`
	Type     string   `json:"type"`
	Options  []string `json:"options"`
	Required bool     `json:"required"`
}

// List 管理端链接。可以用 ?categoryId= 过滤。
//
//	@Summary		链接列表
//	@Tags			admin-links
//	@Produce		json
//	@Security		BearerAuth
//	@Param			categoryId	query		int	false	"按分类过滤"
//	@Success		200			{object}	response.Envelope
//	@Failure		401			{object}	response.Envelope
//	@Router			/api/admin/links [get]
func (h *LinkHandler) List(c *gin.Context) {
	var categoryID uint
	if raw := c.Query("categoryId"); raw != "" {
		id64, err := strconv.ParseUint(raw, 10, 64)
		if err != nil || id64 == 0 {
			response.Fail(c, 400, "请求参数不合法")
			return
		}
		categoryID = uint(id64)
	}
	items, err := h.links.List(categoryID)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, items)
}

// Create 新建链接，sort 排到该分类末尾。
//
//	@Summary		新建链接
//	@Tags			admin-links
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			body	body		LinkCreateRequest	true	"链接"
//	@Success		200		{object}	response.Envelope
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Router			/api/admin/links [post]
func (h *LinkHandler) Create(c *gin.Context) {
	var req LinkCreateRequest
	if !bindJSON(c, &req) {
		return
	}
	item, err := h.links.Create(service.LinkInput{
		CategoryID:  req.CategoryID,
		Name:        req.Name,
		URL:         req.URL,
		Label:       req.Label,
		Description: req.Description,
		PublicNote:  req.PublicNote,
		Icon:        req.Icon,
		Enabled:     req.Enabled,
		Envs:        toEnvInputs(req.Envs),
		Params:      toParamInputs(req.Params),
	})
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, item)
}

// Update 局部更新链接。改分类时 sort 会移到新分类的末尾。
//
//	@Summary		更新链接
//	@Tags			admin-links
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			id		path		int					true	"链接 ID"
//	@Param			body	body		LinkUpdateRequest	true	"要改的字段"
//	@Success		200		{object}	response.Envelope
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Failure		404		{object}	response.Envelope
//	@Router			/api/admin/links/{id} [put]
func (h *LinkHandler) Update(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req LinkUpdateRequest
	if !bindJSON(c, &req) {
		return
	}
	item, err := h.links.Update(id, service.LinkPatch{
		CategoryID:  req.CategoryID,
		Name:        req.Name,
		URL:         req.URL,
		Label:       req.Label,
		Description: req.Description,
		PublicNote:  req.PublicNote,
		Icon:        req.Icon,
		Enabled:     req.Enabled,
		Envs:        toEnvInputsPtr(req.Envs),
		Params:      toParamInputsPtr(req.Params),
	})
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, item)
}

// Delete 删除一条链接。
//
//	@Summary		删除链接
//	@Tags			admin-links
//	@Produce		json
//	@Security		BearerAuth
//	@Param			id	path		int	true	"链接 ID"
//	@Success		200	{object}	response.Envelope
//	@Failure		401	{object}	response.Envelope
//	@Failure		404	{object}	response.Envelope
//	@Router			/api/admin/links/{id} [delete]
func (h *LinkHandler) Delete(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.links.Delete(id); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func toEnvInputs(rows []envRequest) []service.EnvInput {
	out := make([]service.EnvInput, 0, len(rows))
	for _, row := range rows {
		out = append(out, service.EnvInput{Name: row.Name, URL: row.URL, Color: row.Color, IsDefault: row.IsDefault})
	}
	return out
}

func toEnvInputsPtr(rows *[]envRequest) *[]service.EnvInput {
	if rows == nil {
		return nil
	}
	out := toEnvInputs(*rows)
	return &out
}

func toParamInputs(rows []paramRequest) []service.ParamInput {
	out := make([]service.ParamInput, 0, len(rows))
	for _, row := range rows {
		out = append(out, service.ParamInput{
			Key: row.Key, Label: row.Label, Default: row.Default, Type: row.Type, Options: row.Options, Required: row.Required,
		})
	}
	return out
}

func toParamInputsPtr(rows *[]paramRequest) *[]service.ParamInput {
	if rows == nil {
		return nil
	}
	out := toParamInputs(*rows)
	return &out
}

// Reorder 按 ids 重写链接的 sort。
//
//	@Summary		链接排序
//	@Tags			admin-links
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			body	body		ReorderRequest	true	"新顺序"
//	@Success		200		{object}	response.Envelope
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Router			/api/admin/reorder/links [put]
func (h *LinkHandler) Reorder(c *gin.Context) {
	var req ReorderRequest
	if !bindJSON(c, &req) {
		return
	}
	if err := h.links.Reorder(req.IDs); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"ids": req.IDs})
}

// Bulk 批量启停、移动或删除公开链接。
//
//	@Summary		批量操作公开链接
//	@Tags			admin-links
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			body	body		BulkLinksRequest	true	"链接和操作"
//	@Success		200		{object}	response.Envelope
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Failure		404		{object}	response.Envelope
//	@Router			/api/admin/links/bulk [post]
func (h *LinkHandler) Bulk(c *gin.Context) {
	h.bulk(c, nil)
}

// BulkMine 批量操作当前用户自己的链接。
//
//	@Summary		批量操作我的链接
//	@Tags			me-links
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			body	body		BulkLinksRequest	true	"链接和操作"
//	@Success		200		{object}	response.Envelope
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Failure		404		{object}	response.Envelope
//	@Router			/api/me/links/bulk [post]
func (h *LinkHandler) BulkMine(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	h.bulk(c, &user.ID)
}

func (h *LinkHandler) bulk(c *gin.Context, ownerID *uint) {
	var req BulkLinksRequest
	if !bindJSON(c, &req) {
		return
	}
	result, err := h.links.Bulk(ownerID, req.IDs, req.Action, req.CategoryID)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, result)
}
