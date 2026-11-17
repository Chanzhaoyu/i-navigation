package handler

import (
	"net/http"

	"github.com/Chanzhaoyu/i-navigation/internal/middleware"
	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

// AuthHandler 的方法挂在结构体上，只是为了带上 *AuthService，不是 OOP 继承。
// 你也可以写成普通函数再闭包住 service，Gin 不关心。结构体方法读起来更像 controller class。
type AuthHandler struct {
	auth *service.AuthService
}

func NewAuthHandler(auth *service.AuthService) *AuthHandler {
	return &AuthHandler{auth: auth}
}

// LoginRequest 是登录体。binding 标签在 ShouldBindJSON 时生效。
type LoginRequest struct {
	Username string `json:"username" binding:"required,min=1,max=64"`
	Password string `json:"password" binding:"required,min=1,max=128"`
}

// Login 用户登录。
//
//	@Summary		用户登录
//	@Description	普通用户和管理员均可用用户名和密码换 JWT。注册入口由站点开关控制。
//	@Tags			auth
//	@Accept			json
//	@Produce		json
//	@Param			body	body		LoginRequest	true	"凭证"
//	@Success		200		{object}	response.Envelope
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Router			/api/auth/login [post]
func (h *AuthHandler) Login(c *gin.Context) {
	var req LoginRequest
	if !bindJSON(c, &req) {
		return
	}
	result, err := h.auth.Login(req.Username, req.Password, sessionClient(c))
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, result)
}

// Me 返回当前登录用户。
//
//	@Summary		当前用户
//	@Tags			auth
//	@Produce		json
//	@Security		BearerAuth
//	@Success		200	{object}	response.Envelope
//	@Failure		401	{object}	response.Envelope
//	@Router			/api/auth/me [get]
func (h *AuthHandler) Me(c *gin.Context) {
	id, ok := middleware.CurrentUserID(c)
	if !ok {
		response.Fail(c, http.StatusUnauthorized, "未登录或登录已过期")
		return
	}
	user, err := h.auth.CurrentUser(id)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, user)
}

// Logout 撤销当前 JWT 对应的服务端会话。
//
//	@Summary		退出当前设备
//	@Tags			auth
//	@Produce		json
//	@Security		BearerAuth
//	@Success		200	{object}	response.Envelope
//	@Router			/api/auth/logout [post]
func (h *AuthHandler) Logout(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	sessionID, _ := middleware.CurrentSessionID(c)
	if err := h.auth.RevokeSession(user.ID, sessionID); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"ok": true})
}
