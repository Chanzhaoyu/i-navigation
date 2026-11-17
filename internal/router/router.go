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
	"net/http"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
	"github.com/Chanzhaoyu/i-navigation/internal/handler"
	"github.com/Chanzhaoyu/i-navigation/internal/middleware"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/Chanzhaoyu/i-navigation/internal/static"
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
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
	tags := service.NewTagService(db)
	settings := service.NewSettingService(db)
	hides := service.NewHideService(db)
	events := service.NewCalendarService(db)
	feeds := service.NewFeedService(db)
	quotes := service.NewQuoteService(db)
	transfer := service.NewTransferService(db)
	widgets := service.NewWidgetService(db)
	changelogSvc := service.NewChangelogService(db)

	authH := handler.NewAuthHandler(authSvc)
	sessionH := handler.NewSessionHandler(authSvc)
	categoryH := handler.NewCategoryHandler(categories)
	linkH := handler.NewLinkHandler(links)
	navH := handler.NewNavigationHandler(categories)
	transferH := handler.NewTransferHandler(transfer)
	widgetH := handler.NewWidgetHandler(widgets)
	changelogH := handler.NewChangelogHandler(changelogSvc)
	portal := handler.NewPortal(authSvc, settings, categories, links, tags, hides, events, feeds, quotes)

	api := r.Group("/api")
	api.Use(func(c *gin.Context) {
		// 与备份导入的现有上限一致，在 JSON 解码和 GetRawData 分配内存前生效。
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 8<<20)
		c.Next()
	})
	{
		api.GET("/health", handler.Health)
		api.GET("/settings/registration", portal.Registration)
		api.GET("/settings/theme", portal.Theme)
		api.GET("/settings/branding", portal.Branding)
		api.GET("/quote/today", portal.Quote)
		api.GET("/changelog", changelogH.PublicList)

		auth := api.Group("/auth")
		{
			auth.POST("/login", authH.Login)
			auth.POST("/register", portal.Register)
			auth.GET("/me", middleware.RequireAuth(authSvc), authH.Me)
			auth.POST("/logout", middleware.RequireAuth(authSvc), authH.Logout)
		}

		// 带了 token 就按登录用户合并私人数据；没有 token 只看公开的。
		visible := api.Group("", middleware.OptionalAuth(authSvc))
		{
			visible.GET("/navigation", navH.List)
			visible.GET("/tags", portal.Tags)
			visible.GET("/calendar", portal.Calendar)
			visible.GET("/calendar/countdowns", portal.Countdowns)
		}

		// 普通用户的私人数据。公开记录在这里改会得到 403。
		me := api.Group("/me", middleware.RequireAuth(authSvc))
		{
			me.GET("/categories", portal.MyCategories)
			me.POST("/categories", portal.CreateMyCategory)
			me.PUT("/categories/:id", portal.UpdateMyCategory)
			me.DELETE("/categories/:id", portal.DeleteMyCategory)
			me.GET("/links", portal.MyLinks)
			me.POST("/links", portal.CreateMyLink)
			me.POST("/links/bulk", linkH.BulkMine)
			me.PUT("/links/:id", portal.UpdateMyLink)
			me.DELETE("/links/:id", portal.DeleteMyLink)
			me.GET("/tags", portal.MyTags)
			me.POST("/tags", portal.CreateMyTag)
			me.PUT("/tags/:id", portal.UpdateMyTag)
			me.DELETE("/tags/:id", portal.DeleteMyTag)
			me.GET("/events", portal.MyEvents)
			me.POST("/events", portal.CreateMyEvent)
			me.DELETE("/events/:id", portal.DeleteMyEvent)
			me.PUT("/links/:id/note", portal.SavePrivateNote)
			me.PUT("/links/:id/params", portal.SaveParamMemory)
			me.GET("/env", portal.CurrentEnv)
			me.PUT("/env", portal.SetCurrentEnv)
			me.GET("/favorites", portal.Favorites)
			me.POST("/favorites", portal.AddFavorite)
			me.DELETE("/favorites", portal.RemoveFavorite)
			me.GET("/widgets", widgetH.Get)
			me.PUT("/widgets", widgetH.Save)
			me.GET("/widgets/data", widgetH.Data)
			me.GET("/widgets/weather/search", widgetH.SearchWeather)
			me.POST("/visits", widgetH.Visit)
			me.GET("/preferences", portal.Preferences)
			me.PUT("/preferences", portal.SavePreferences)
			me.PUT("/profile", portal.UpdateProfile)
			me.PUT("/password", portal.ChangePassword)
			me.GET("/sessions", sessionH.List)
			me.DELETE("/sessions", sessionH.RevokeOthers)
			me.DELETE("/sessions/:id", sessionH.Revoke)
			me.PUT("/reorder/categories", portal.ReorderMyCategories)
			me.PUT("/reorder/links", portal.ReorderMyLinks)
			me.PUT("/reorder/tags", portal.ReorderMyTags)
			me.PUT("/events/:id", portal.UpdateMyEvent)
			me.GET("/hidden", portal.Hidden)
			me.GET("/catalog", portal.Catalog)
			me.POST("/hidden", portal.Hide)
			me.DELETE("/hidden", portal.Unhide)
		}

		// 这一组只有超级管理员。普通用户打进来是 403，不是 404。
		admin := api.Group("/admin", middleware.RequireAdmin(authSvc))
		{
			admin.GET("/categories", categoryH.List)
			admin.POST("/categories", categoryH.Create)
			admin.PUT("/categories/:id", categoryH.Update)
			admin.DELETE("/categories/:id", categoryH.Delete)

			admin.GET("/links", linkH.List)
			admin.POST("/links", linkH.Create)
			admin.POST("/links/bulk", linkH.Bulk)
			admin.PUT("/links/:id", linkH.Update)
			admin.DELETE("/links/:id", linkH.Delete)

			// 排序不放在 /categories/reorder：和 /categories/:id 在同一段路径上会冲突。
			admin.PUT("/reorder/categories", categoryH.Reorder)
			admin.PUT("/reorder/links", linkH.Reorder)

			admin.GET("/tags", portal.AdminTags)
			admin.POST("/tags", portal.CreateAdminTag)
			admin.PUT("/tags/:id", portal.UpdateAdminTag)
			admin.DELETE("/tags/:id", portal.DeleteAdminTag)
			admin.PUT("/reorder/tags", portal.ReorderAdminTags)

			admin.GET("/users", portal.ListUsers)
			admin.POST("/users", portal.CreateUser)
			admin.DELETE("/users/:id", portal.DeleteUser)
			admin.PUT("/users/:id/password", portal.ResetUserPassword)
			admin.PUT("/settings/registration", portal.SetRegistration)
			admin.PUT("/settings/theme", portal.SetTheme)
			admin.PUT("/settings/branding", portal.SetBranding)
			admin.DELETE("/settings/branding", portal.ResetBranding)
			admin.GET("/transfer/export", transferH.Export)
			admin.POST("/transfer/import", transferH.Import)

			admin.GET("/events", portal.AdminEvents)
			admin.POST("/events", portal.CreateAdminEvent)
			admin.PUT("/events/:id", portal.UpdateAdminEvent)
			admin.DELETE("/events/:id", portal.DeleteAdminEvent)
			admin.GET("/feeds", portal.Feeds)
			admin.POST("/feeds", portal.CreateFeed)
			admin.DELETE("/feeds/:id", portal.DeleteFeed)
			admin.POST("/feeds/:id/sync", portal.SyncFeed)
			admin.GET("/changelog", changelogH.AdminList)
			admin.POST("/changelog", changelogH.Create)
			admin.PUT("/changelog/:id", changelogH.Update)
			admin.PUT("/changelog/:id/publish", changelogH.SetPublished)
			admin.DELETE("/changelog/:id", changelogH.Delete)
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
