package router

import (
	"github.com/gin-gonic/gin"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"

	// docs 是 swag init 生成的。空白导入会在 init() 里把规格注册给 swag。
	// 对比：这不是运行时去读注解。注解在 `make swagger` 时被编译成这个包。
	_ "github.com/Chanzhaoyu/i-navigation/docs"
)

// mountSwagger 把 Swagger UI 挂在 /swagger/index.html。
func mountSwagger(r *gin.Engine) {
	r.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))
}
