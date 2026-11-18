package handler

import (
	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

type ChangelogHandler struct {
	changelog *service.ChangelogService
}

type ChangelogCreateRequest struct {
	Version   string `json:"version" binding:"required,max=32"`
	Title     string `json:"title" binding:"required,max=160"`
	Summary   string `json:"summary" binding:"max=500"`
	Body      string `json:"body" binding:"required"`
	ReleaseAt string `json:"releaseAt" binding:"max=64"` // RFC3339，留空使用实际发布时间。
}

type ChangelogUpdateRequest struct {
	Version   *string `json:"version" binding:"omitempty,max=32"`
	Title     *string `json:"title" binding:"omitempty,max=160"`
	Summary   *string `json:"summary" binding:"omitempty,max=500"`
	Body      *string `json:"body" binding:"omitempty"`
	ReleaseAt *string `json:"releaseAt" binding:"omitempty,max=64"` // 传空字符串清除手动时间。
}

type ChangelogPublishRequest struct {
	Published *bool `json:"published" binding:"required"`
}

func NewChangelogHandler(changelog *service.ChangelogService) *ChangelogHandler {
	return &ChangelogHandler{changelog: changelog}
}

// PublicList 只返回已发布记录，草稿不会暴露。
//
//	@Summary		公开更新日志
//	@Tags			changelog
//	@Produce		json
//	@Success		200	{object}	response.Envelope
//	@Router			/api/changelog [get]
func (h *ChangelogHandler) PublicList(c *gin.Context) {
	rows, err := h.changelog.ListPublished()
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, rows)
}

// AdminList 管理端列表包含草稿和已发布记录。
//
//	@Summary		更新日志列表
//	@Tags			admin-changelog
//	@Produce		json
//	@Security		BearerAuth
//	@Success		200	{object}	response.Envelope
//	@Failure		401	{object}	response.Envelope
//	@Router			/api/admin/changelog [get]
func (h *ChangelogHandler) AdminList(c *gin.Context) {
	rows, err := h.changelog.ListAdmin()
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, rows)
}

// Create 新建草稿。
//
//	@Summary		新建更新日志
//	@Tags			admin-changelog
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			body	body		ChangelogCreateRequest	true	"更新日志"
//	@Success		200		{object}	response.Envelope
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Router			/api/admin/changelog [post]
func (h *ChangelogHandler) Create(c *gin.Context) {
	var req ChangelogCreateRequest
	if !bindJSON(c, &req) {
		return
	}
	row, err := h.changelog.Create(service.ChangelogInput{
		Version:   req.Version,
		Title:     req.Title,
		Summary:   req.Summary,
		Body:      req.Body,
		ReleaseAt: req.ReleaseAt,
	})
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, row)
}

// Update 编辑日志。已发布内容保存后立即更新公开页。
//
//	@Summary		编辑更新日志
//	@Tags			admin-changelog
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			id		path		int						true	"日志 ID"
//	@Param			body	body		ChangelogUpdateRequest	true	"要修改的字段"
//	@Success		200		{object}	response.Envelope
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Failure		404		{object}	response.Envelope
//	@Router			/api/admin/changelog/{id} [put]
func (h *ChangelogHandler) Update(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req ChangelogUpdateRequest
	if !bindJSON(c, &req) {
		return
	}
	row, err := h.changelog.Update(id, service.ChangelogPatch{
		Version:   req.Version,
		Title:     req.Title,
		Summary:   req.Summary,
		Body:      req.Body,
		ReleaseAt: req.ReleaseAt,
	})
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, row)
}

// SetPublished 幂等；撤回会清空发布时间，再次发布会写入新时间。
//
//	@Summary		发布或撤回更新日志
//	@Tags			admin-changelog
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			id		path		int						true	"日志 ID"
//	@Param			body	body		ChangelogPublishRequest	true	"published=true 发布，false 撤回"
//	@Success		200		{object}	response.Envelope
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Failure		404		{object}	response.Envelope
//	@Router			/api/admin/changelog/{id}/publish [put]
func (h *ChangelogHandler) SetPublished(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req ChangelogPublishRequest
	if !bindJSON(c, &req) {
		return
	}
	row, err := h.changelog.SetPublished(id, *req.Published)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, row)
}

// Delete 是物理删除，和撤回发布不同。
//
//	@Summary		删除更新日志
//	@Tags			admin-changelog
//	@Produce		json
//	@Security		BearerAuth
//	@Param			id	path		int	true	"日志 ID"
//	@Success		200	{object}	response.Envelope
//	@Failure		401	{object}	response.Envelope
//	@Failure		404	{object}	response.Envelope
//	@Router			/api/admin/changelog/{id} [delete]
func (h *ChangelogHandler) Delete(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.changelog.Delete(id); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}
