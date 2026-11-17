// Package handler 是 HTTP 适配层：读 JSON、调 service、写统一响应。
//
// 对比 Express 的 controller。这里不写 SQL。Gin 的 *gin.Context 同时扮演 req 和 res：
// 参数从 c.Param / c.Query / c.ShouldBindJSON 来，响应用 c.JSON。
package handler

import (
	"errors"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

// Health 给进程探针用，不查数据库。
func Health(c *gin.Context) {
	response.OK(c, gin.H{"status": "up"})
}

func bindJSON(c *gin.Context, dst any) bool {
	// ShouldBindJSON 会按 struct tag `binding:"required"` 做校验，
	// 底层是 go-playground/validator，角色接近 zod 或 class-validator。
	// 校验失败时不继续，直接 400。
	if err := c.ShouldBindJSON(dst); err != nil {
		response.Fail(c, http.StatusBadRequest, "请求参数不合法")
		return false
	}
	return true
}

func parseID(c *gin.Context) (uint, bool) {
	id64, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id64 == 0 {
		response.Fail(c, http.StatusBadRequest, "请求参数不合法")
		return 0, false
	}
	return uint(id64), true
}

func sessionClient(c *gin.Context) service.SessionClient {
	return service.SessionClient{
		UserAgent: c.Request.UserAgent(),
		IP:        c.ClientIP(),
	}
}

// writeServiceError 把 service 的哨兵错误翻译成 HTTP 状态。
// errors.Is 而不是 switch err，因为错误可能被 fmt.Errorf("%w") 包过一层。
func writeServiceError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, service.ErrInvalidCredentials):
		response.Fail(c, http.StatusUnauthorized, err.Error())
	case errors.Is(err, service.ErrSessionInvalid):
		response.Fail(c, http.StatusUnauthorized, err.Error())
	case errors.Is(err, service.ErrNotFound):
		response.Fail(c, http.StatusNotFound, err.Error())
	case errors.Is(err, service.ErrBadRequest),
		errors.Is(err, service.ErrInvalidURL),
		errors.Is(err, service.ErrCategoryMissing),
		errors.Is(err, service.ErrUnsafeFeedURL):
		response.Fail(c, http.StatusBadRequest, err.Error())
	case errors.Is(err, service.ErrForbidden),
		errors.Is(err, service.ErrRegistrationClosed),
		errors.Is(err, service.ErrBuiltinFeed),
		errors.Is(err, service.ErrAdminProtected):
		response.Fail(c, http.StatusForbidden, err.Error())
	case errors.Is(err, service.ErrConflict):
		response.Fail(c, http.StatusConflict, err.Error())
	case errors.Is(err, service.ErrCategoryNotEmpty):
		response.Fail(c, http.StatusConflict, err.Error())
	default:
		// 预期外的错误只打日志，响应里不带 SQL。和 Express 里不要把 err.stack 发给前端一样。
		slog.Error("unhandled", "err", err, "path", c.Request.URL.Path)
		response.Fail(c, http.StatusInternalServerError, "服务器内部错误")
	}
}
