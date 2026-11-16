// Package router 把路由装到 Gin 上。
//
// 对比 Express：
//
//	const api = express.Router()
//	api.use('/admin', auth, adminRouter)
//	app.use('/api', api)
//
// Gin 的 Group 就是 Router。中间件写在 Group 的参数里，这一组路由都会经过它。
// 依赖（db、config）从 New 传进来，而不是在包里做全局单例。测试可以 new 一个引擎，不听端口。
package router

import (
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/redon-chen/navigation/internal/config"
	"github.com/redon-chen/navigation/internal/handler"
	"github.com/redon-chen/navigation/internal/middleware"
	"github.com/redon-chen/navigation/internal/service"
	"github.com/redon-chen/navigation/internal/static"
	"gorm.io/gorm"
)

// New 组装中间件、路由和静态文件。返回的 *gin.Engine 实现了 http.Handler，
// 可以直接交给 net/http.Server，也可以在测试里用 httptest 调用。
func New(cfg *config.Config, db *gorm.DB) *gin.Engine {
	if cfg.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	// gin.New() 不自带日志和 Recovery。我们换成自己的 AccessLog，
	// Recovery 单独加上：handler 里一旦 panic，它会接住并返回 500，进程不会退出。
	// panic 用来处理「不可能发生」的程序员错误，业务失败请返回 error，不要 panic。
	// 这和 JS 里 throw 用在所有失败路径上不一样。
	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(middleware.AccessLog())
	r.Use(cors.New(cors.Config{
		AllowOrigins: cfg.CORSOrigins,
		AllowMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders: []string{"Authorization", "Content-Type"},
		MaxAge:       12 * 60 * 60,
	}))

	authSvc := service.NewAuthService(db, cfg)
	categories := service.NewCategoryService(db)
	links := service.NewLinkService(db)

	authH := handler.NewAuthHandler(authSvc)
	categoryH := handler.NewCategoryHandler(categories)
	linkH := handler.NewLinkHandler(links)
	navH := handler.NewNavigationHandler(categories)

	api := r.Group("/api")
	{
		api.GET("/health", handler.Health)

		auth := api.Group("/auth")
		{
			auth.POST("/login", authH.Login)
			auth.GET("/me", middleware.RequireAuth(cfg.JWTSecret), authH.Me)
		}

		api.GET("/navigation", navH.List)

		// 这一组全部要登录。中间件写在 Group 上，不用每条路由再包一次。
		admin := api.Group("/admin", middleware.RequireAuth(cfg.JWTSecret))
		{
			admin.GET("/categories", categoryH.List)
			admin.POST("/categories", categoryH.Create)
			admin.PUT("/categories/:id", categoryH.Update)
			admin.DELETE("/categories/:id", categoryH.Delete)

			admin.GET("/links", linkH.List)
			admin.POST("/links", linkH.Create)
			admin.PUT("/links/:id", linkH.Update)
			admin.DELETE("/links/:id", linkH.Delete)

			// 排序不放在 /categories/reorder：和 /categories/:id 在同一段路径上会冲突。
			admin.PUT("/reorder/categories", categoryH.Reorder)
			admin.PUT("/reorder/links", linkH.Reorder)
		}
	}

	mountSwagger(r)

	dist, err := static.Dist()
	if err != nil {
		// embed 在编译期就固定了，这里理论上不会失败。失败也要让进程起来，至少 API 还能用。
		r.NoRoute(func(c *gin.Context) {
			c.String(500, "静态文件嵌入失败")
		})
		return r
	}
	r.NoRoute(static.SPA(dist))
	return r
}
