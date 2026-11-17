// Package middleware 放 Gin 中间件。
//
// 对比 Express：app.use((req, res, next) => { ...; next() })。
// Gin 的中间件也是一个函数，类型是 gin.HandlerFunc。调用 c.Next() 才会进入后面的 handler，
// 相当于 await next()。c.Abort() 只是做个标记，当前函数还会继续往下执行，所以 Abort 之后要 return。
// 漏掉 return 是 Gin 新手最常见的 bug：响应写了两次，或者不该走的逻辑又走了。
package middleware

import (
	"net/http"
	"strings"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

// 用字符串当 context key 足够清楚。Gin 的 c.Set 类似 Express 的 res.locals 或给 req 挂字段。
const (
	ContextUserID    = "userID"
	ContextSessionID = "sessionID"
	ContextUsername  = "username"
	ContextUser      = "currentUser"
)

// RequireAuth 校验 Authorization: Bearer <jwt>，再按 id 查库。
// 角色以数据库为准，不信任 token 里可能过期的字段。
func RequireAuth(auth *service.AuthService) gin.HandlerFunc {
	return func(c *gin.Context) {
		if _, ok := attachUser(c, auth, true); !ok {
			return
		}
		c.Next()
	}
}

// OptionalAuth 没有 token 就当游客。token 无效则 401，避免过期登录态被当成游客。
func OptionalAuth(auth *service.AuthService) gin.HandlerFunc {
	return func(c *gin.Context) {
		if _, ok := attachUser(c, auth, false); !ok {
			return
		}
		c.Next()
	}
}

// RequireAdmin 必须在调用 c.Next() 之前拒绝普通用户。
// 如果先 Next 再检查，handler 已经把公开数据改掉了，后面的 403 只是多写一段 JSON。
func RequireAdmin(auth *service.AuthService) gin.HandlerFunc {
	return func(c *gin.Context) {
		user, ok := attachUser(c, auth, true)
		if !ok {
			return
		}
		if user.Role != model.RoleAdmin {
			response.Fail(c, http.StatusForbidden, "需要超级管理员")
			c.Abort()
			return
		}
		c.Next()
	}
}

// attachUser 只负责认证，不调用 c.Next。ok 为 false 时响应已经写好。
func attachUser(c *gin.Context, auth *service.AuthService, required bool) (model.User, bool) {
	header := c.GetHeader("Authorization")
	const prefix = "Bearer "
	if !strings.HasPrefix(header, prefix) {
		if required {
			response.Fail(c, http.StatusUnauthorized, "未登录或登录已过期")
			c.Abort()
			return model.User{}, false
		}
		return model.User{}, true
	}
	raw := strings.TrimSpace(header[len(prefix):])
	claims, err := service.ParseToken(auth.Secret(), raw)
	if err != nil || claims.UserID == 0 {
		response.Fail(c, http.StatusUnauthorized, "未登录或登录已过期")
		c.Abort()
		return model.User{}, false
	}
	user, err := auth.UserByID(claims.UserID)
	if err != nil {
		response.Fail(c, http.StatusUnauthorized, "未登录或登录已过期")
		c.Abort()
		return model.User{}, false
	}
	if claims.TokenVersion != user.TokenVersion {
		response.Fail(c, http.StatusUnauthorized, "登录状态已失效，请重新登录")
		c.Abort()
		return model.User{}, false
	}
	if err := auth.ValidateSession(claims.SessionID, user.ID); err != nil {
		response.Fail(c, http.StatusUnauthorized, "登录状态已失效，请重新登录")
		c.Abort()
		return model.User{}, false
	}
	auth.TouchSession(claims.SessionID)
	c.Set(ContextUserID, user.ID)
	c.Set(ContextSessionID, claims.SessionID)
	c.Set(ContextUsername, user.Username)
	c.Set(ContextUser, user)
	return user, true
}

// CurrentUserID 从上下文取出登录用户。
// c.Get 返回的是 any。v.(uint) 这种两返回值的类型断言失败时不会 panic，ok 为 false。
// 单返回值形式 id := v.(uint) 失败会 panic，只在你确定类型时用。
// 注意 uint 和 int 不是同一种类型，断言必须和 Set 时放进去的类型一致。
func CurrentUser(c *gin.Context) (model.User, bool) {
	v, ok := c.Get(ContextUser)
	if !ok {
		return model.User{}, false
	}
	user, ok := v.(model.User)
	return user, ok
}

func CurrentUserID(c *gin.Context) (uint, bool) {
	v, ok := c.Get(ContextUserID)
	if !ok {
		return 0, false
	}
	id, ok := v.(uint)
	return id, ok
}

func CurrentSessionID(c *gin.Context) (uint, bool) {
	v, ok := c.Get(ContextSessionID)
	if !ok {
		return 0, false
	}
	id, ok := v.(uint)
	return id, ok
}
