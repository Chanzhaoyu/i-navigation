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

	"github.com/gin-gonic/gin"
	"github.com/redon-chen/navigation/internal/response"
	"github.com/redon-chen/navigation/internal/service"
)

// 用字符串当 context key 足够清楚。Gin 的 c.Set 类似 Express 的 res.locals 或给 req 挂字段。
const (
	ContextUserID   = "userID"
	ContextUsername = "username"
)

// RequireAuth 校验 Authorization: Bearer <jwt>。
// secret 从外面传进来，中间件不自己读环境变量，测试里可以换一把短密钥。
func RequireAuth(secret string) gin.HandlerFunc {
	secretBytes := []byte(secret)
	return func(c *gin.Context) {
		header := c.GetHeader("Authorization")
		const prefix = "Bearer "
		if !strings.HasPrefix(header, prefix) {
			response.Fail(c, http.StatusUnauthorized, "未登录或登录已过期")
			c.Abort()
			return
		}

		raw := strings.TrimSpace(header[len(prefix):])
		claims, err := service.ParseToken(secretBytes, raw)
		if err != nil || claims.UserID == 0 {
			response.Fail(c, http.StatusUnauthorized, "未登录或登录已过期")
			c.Abort()
			return
		}

		c.Set(ContextUserID, claims.UserID)
		c.Set(ContextUsername, claims.Username)
		c.Next()
	}
}

// CurrentUserID 从上下文取出登录用户。
// c.Get 返回的是 any。v.(uint) 这种两返回值的类型断言失败时不会 panic，ok 为 false。
// 单返回值形式 id := v.(uint) 失败会 panic，只在你确定类型时用。
// 注意 uint 和 int 不是同一种类型，断言必须和 Set 时放进去的类型一致。
func CurrentUserID(c *gin.Context) (uint, bool) {
	v, ok := c.Get(ContextUserID)
	if !ok {
		return 0, false
	}
	id, ok := v.(uint)
	return id, ok
}
