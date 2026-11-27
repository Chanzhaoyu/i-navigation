// Package router 把路由装到 Gin 上。依赖从 New 传入，不在包里做全局单例，
// 测试可以直接 new 一个 engine，不必监听端口。
package router

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
	"github.com/Chanzhaoyu/i-navigation/internal/handler"
	"github.com/Chanzhaoyu/i-navigation/internal/middleware"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/Chanzhaoyu/i-navigation/internal/static"
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// New 组装中间件、路由和静态文件；返回的 *gin.Engine 可直接交给 net/http.Server 或 httptest。
func New(cfg *config.Config, db *gorm.DB) *gin.Engine {
	if cfg.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	// gin.New 不自带日志和 Recovery；Recovery 兜住 panic 返回 500，进程不退出。
	// 业务失败应返回 error，panic 只用于「不可能发生」的程序员错误。
	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(middleware.AccessLog())
	r.Use(cors.New(cors.Config{
		AllowMethods:  []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:  []string{"Authorization", "Content-Type"},
		ExposeHeaders: []string{"Content-Disposition", "X-Original-Size", "X-Compressed-Size"},
		MaxAge:        12 * 60 * 60,
		AllowOriginFunc: func(origin string) bool {
			return originAllowed(cfg, origin)
		},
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
	compressSvc := service.NewCompressService()

	authH := handler.NewAuthHandler(authSvc)
	sessionH := handler.NewSessionHandler(authSvc)
	categoryH := handler.NewCategoryHandler(categories)
	linkH := handler.NewLinkHandler(links)
	navH := handler.NewNavigationHandler(categories)
	transferH := handler.NewTransferHandler(transfer)
	widgetH := handler.NewWidgetHandler(widgets)
	changelogH := handler.NewChangelogHandler(changelogSvc)
	compressH := handler.NewCompressHandler(compressSvc)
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
			me.DELETE("/visits", widgetH.ClearVisits)
			me.DELETE("/visits/:id", widgetH.DeleteVisit)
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

	// 视频压缩单独挂载，绕开普通 JSON API 的 8MB 限制；仍要求登录，避免匿名消耗 CPU。
	tools := r.Group("/api/tools", middleware.RequireAuth(authSvc))
	{
		tools.GET("/compress/status", compressH.Status)
		tools.POST("/compress/video", compressH.Video)
	}

	mountSwagger(r)

	dist, err := static.Dist()
	if err != nil {
		// 默认构建不带前端：开发时页面由 Vite 提供，分离部署时由 nginx 提供。
		// 进程照常起来，API 和 /swagger 都能用。
		r.NoRoute(static.NoFrontend())
		return r
	}
	r.NoRoute(static.SPA(dist, func() string {
		brand, err := settings.Branding()
		if err != nil {
			return ""
		}
		return brand.Name
	}))
	return r
}

// originAllowed 精确匹配配置的源；开发环境额外允许本机回环地址的任意端口，
// 这样 Vite 在 4317 被占用时顺延到 4318、4319 也不会突然返回 403。
func originAllowed(cfg *config.Config, origin string) bool {
	for _, allowed := range cfg.CORSOrigins {
		if strings.EqualFold(origin, allowed) {
			return true
		}
	}
	if cfg.Env != "development" {
		return false
	}
	parsed, err := url.Parse(origin)
	if err != nil ||
		(parsed.Scheme != "http" && parsed.Scheme != "https") ||
		parsed.User != nil ||
		parsed.Path != "" ||
		parsed.RawQuery != "" ||
		parsed.Fragment != "" {
		return false
	}
	switch strings.ToLower(parsed.Hostname()) {
	case "localhost", "127.0.0.1", "::1":
		return true
	default:
		return false
	}
}
