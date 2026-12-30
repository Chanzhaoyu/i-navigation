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
	"github.com/gin-contrib/gzip"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func New(cfg *config.Config, db *gorm.DB) *gin.Engine {
	if cfg.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(middleware.AccessLog())
	r.Use(gzip.Gzip(gzip.DefaultCompression,
		gzip.WithExcludedPathsRegexs([]string{`^/api/tools/compress/.*`}),
		gzip.WithMinLength(512),
	))
	r.Use(cors.New(cors.Config{
		AllowMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders: []string{"Authorization", "Content-Type"},
		ExposeHeaders: []string{
			"Content-Disposition",
			"X-Original-Size",
			"X-Compressed-Size",
			"X-Compression-Ratio",
			"X-Compression-Skipped",
		},
		MaxAge: 12 * 60 * 60,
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
	poetry := service.NewPoetryService()
	transfer := service.NewTransferService(db)
	widgets := service.NewWidgetService(db)
	changelogSvc := service.NewChangelogService(db)
	compressSvc := service.NewCompressService(cfg)

	authH := handler.NewAuthHandler(authSvc)
	sessionH := handler.NewSessionHandler(authSvc)
	categoryH := handler.NewCategoryHandler(categories)
	linkH := handler.NewLinkHandler(links)
	navH := handler.NewNavigationHandler(categories)
	transferH := handler.NewTransferHandler(transfer)
	widgetH := handler.NewWidgetHandler(widgets)
	changelogH := handler.NewChangelogHandler(changelogSvc)
	compressH := handler.NewCompressHandler(compressSvc)
	portal := handler.NewPortal(authSvc, settings, categories, links, tags, hides, events, feeds, poetry)

	api := r.Group("/api")
	api.Use(func(c *gin.Context) {
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 8<<20)
		c.Next()
	})
	{
		api.GET("/health", handler.Health)
		api.GET("/settings/registration", portal.Registration)
		api.GET("/settings/theme", portal.Theme)
		api.GET("/settings/branding", portal.Branding)
		api.GET("/poetry/random", portal.Poetry)
		api.GET("/changelog", changelogH.PublicList)

		auth := api.Group("/auth")
		{
			auth.POST("/login", authH.Login)
			auth.POST("/register", portal.Register)
			auth.GET("/me", middleware.RequireAuth(authSvc), authH.Me)
			auth.POST("/logout", middleware.RequireAuth(authSvc), authH.Logout)
		}

		visible := api.Group("", middleware.OptionalAuth(authSvc))
		{
			visible.GET("/navigation", navH.List)
			visible.GET("/tags", portal.Tags)
			visible.GET("/calendar", portal.Calendar)
			visible.GET("/calendar/countdowns", portal.Countdowns)
		}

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
			me.POST("/events/:id/dismiss", portal.DismissEvent)
			me.DELETE("/events/:id/dismiss", portal.UndismissEvent)
			me.PUT("/links/:id/note", portal.SavePrivateNote)
			me.PUT("/links/:id/params", portal.SaveParamMemory)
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
			me.PUT("/reorder/tags", portal.ReorderMyTags)
			me.PUT("/events/:id", portal.UpdateMyEvent)
			me.GET("/hidden", portal.Hidden)
			me.GET("/catalog", portal.Catalog)
			me.POST("/hidden", portal.Hide)
			me.DELETE("/hidden", portal.Unhide)
		}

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

	tools := r.Group("/api/tools")
	{
		tools.GET("/compress/status", compressH.Status)
		tools.POST("/compress/video", compressH.Video)
		tools.POST("/compress/gif", compressH.GIF)
	}

	mountSwagger(r)

	dist, err := static.Dist()
	if err != nil {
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
