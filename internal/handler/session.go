package handler

import (
	"github.com/Chanzhaoyu/i-navigation/internal/middleware"
	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

type SessionHandler struct {
	auth *service.AuthService
}

func NewSessionHandler(auth *service.AuthService) *SessionHandler {
	return &SessionHandler{auth: auth}
}

// List 返回当前用户仍有效的登录设备。
//
//	@Summary		登录设备
//	@Tags			me-sessions
//	@Produce		json
//	@Security		BearerAuth
//	@Success		200	{object}	response.Envelope
//	@Router			/api/me/sessions [get]
func (h *SessionHandler) List(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	current, _ := middleware.CurrentSessionID(c)
	rows, err := h.auth.ListSessions(user.ID, current)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, rows)
}

// Revoke 下线一个指定设备。
//
//	@Summary		下线登录设备
//	@Tags			me-sessions
//	@Produce		json
//	@Security		BearerAuth
//	@Param			id	path		int	true	"会话 ID"
//	@Success		200	{object}	response.Envelope
//	@Router			/api/me/sessions/{id} [delete]
func (h *SessionHandler) Revoke(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.auth.RevokeSession(user.ID, id); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

// RevokeOthers 下线除当前设备以外的所有会话。
//
//	@Summary		下线其他登录设备
//	@Tags			me-sessions
//	@Produce		json
//	@Security		BearerAuth
//	@Success		200	{object}	response.Envelope
//	@Router			/api/me/sessions [delete]
func (h *SessionHandler) RevokeOthers(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	current, _ := middleware.CurrentSessionID(c)
	count, err := h.auth.RevokeOtherSessions(user.ID, current)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"revoked": count})
}
