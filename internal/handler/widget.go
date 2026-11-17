package handler

import (
	"strings"

	"github.com/Chanzhaoyu/i-navigation/internal/middleware"
	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

type WidgetHandler struct {
	widgets *service.WidgetService
}

func NewWidgetHandler(widgets *service.WidgetService) *WidgetHandler {
	return &WidgetHandler{widgets: widgets}
}

// Get 读取当前用户的首页组件顺序和设置。
//
//	@Summary		首页组件设置
//	@Tags			me-widgets
//	@Produce		json
//	@Security		BearerAuth
//	@Success		200	{object}	response.Envelope
//	@Router			/api/me/widgets [get]
func (h *WidgetHandler) Get(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	prefs, err := h.widgets.Preferences(user.ID)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, prefs)
}

// Save 保存当前用户的首页组件顺序和设置。
//
//	@Summary		保存首页组件设置
//	@Tags			me-widgets
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			body	body		service.WidgetPreferences	true	"组件列表"
//	@Success		200		{object}	response.Envelope
//	@Router			/api/me/widgets [put]
func (h *WidgetHandler) Save(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	var prefs service.WidgetPreferences
	if !bindJSON(c, &prefs) {
		return
	}
	saved, err := h.widgets.SavePreferences(user.ID, prefs)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, saved)
}

// Data 返回首页组件需要的本地数据和外部天气、RSS 摘要。
//
//	@Summary		首页组件数据
//	@Tags			me-widgets
//	@Produce		json
//	@Security		BearerAuth
//	@Success		200	{object}	response.Envelope
//	@Router			/api/me/widgets/data [get]
func (h *WidgetHandler) Data(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	data, err := h.widgets.Data(c.Request.Context(), user.ID)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, data)
}

// SearchWeather 搜索天气组件使用的地点。
//
//	@Summary		搜索天气地点
//	@Tags			me-widgets
//	@Produce		json
//	@Security		BearerAuth
//	@Param			q	query		string	true	"地点名称"
//	@Success		200	{object}	response.Envelope
//	@Router			/api/me/widgets/weather/search [get]
func (h *WidgetHandler) SearchWeather(c *gin.Context) {
	query := strings.TrimSpace(c.Query("q"))
	places, err := h.widgets.SearchWeather(c.Request.Context(), query)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, places)
}

// Visit 记录一条最近打开链接。
//
//	@Summary		记录最近访问
//	@Tags			me-widgets
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			body	body		object	true	"linkId"
//	@Success		200		{object}	response.Envelope
//	@Router			/api/me/visits [post]
func (h *WidgetHandler) Visit(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	var req struct {
		LinkID uint `json:"linkId" binding:"required,gt=0"`
	}
	if !bindJSON(c, &req) {
		return
	}
	if err := h.widgets.Visit(user.ID, req.LinkID); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"linkId": req.LinkID})
}
