// Package response 统一 HTTP JSON 外形。
//
// 成功：{"code":0,"message":"ok","data":{...}}
// 失败：{"code":401,"message":"...","data":null}
//
// code 为 0 表示成功，否则与 HTTP 状态码相同。前端两个都可以判断。
// 对比 Express：相当于一个小的 res.ok(data) / res.fail(status, message)，
// 避免每个 handler 自己拼对象，字段名慢慢漂移。
package response

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// Envelope 是所有接口的外层。Data 用 any（interface{} 的别名），
// 因为成功时它可能是对象、数组或 null。这和 TS 的 unknown 还不一样：
// any 告诉编译器「别检查里面」，真正的形状由调用方保证。
type Envelope struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    any    `json:"data"`
}

// OK 写 200。业务成功一律用 HTTP 200 + code 0，前端不用分 200/201。
func OK(c *gin.Context, data any) {
	c.JSON(http.StatusOK, Envelope{
		Code:    0,
		Message: "ok",
		Data:    data,
	})
}

// Fail 写错误。message 应该是给人看的中文，不要把 SQL 或堆栈塞进来。
func Fail(c *gin.Context, status int, message string) {
	c.JSON(status, Envelope{
		Code:    status,
		Message: message,
		Data:    nil,
	})
}
