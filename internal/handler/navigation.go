package handler

import (
	"github.com/Chanzhaoyu/i-navigation/internal/middleware"
	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

// NavigationHandler 只读公开导航，不需要登录。
type NavigationHandler struct {
	categories *service.CategoryService
}

func NewNavigationHandler(categories *service.CategoryService) *NavigationHandler {
	return &NavigationHandler{categories: categories}
}

// List 登录后额外包含自己的私有分类和链接。
//
//	@Summary		公开导航
//	@Description	首页用。只包含 enabled 的分类和链接，按 sort 升序。
//	@Tags			navigation
//	@Produce		json
//	@Success		200	{object}	response.Envelope
//	@Router			/api/navigation [get]
func (h *NavigationHandler) List(c *gin.Context) {
	var viewer *uint
	if user, ok := middleware.CurrentUser(c); ok {
		viewer = &user.ID
	}
	items, err := h.categories.ListVisible(viewer)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, items)
}
