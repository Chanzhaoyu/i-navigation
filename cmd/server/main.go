// Command server 是这个仓库唯一的可执行程序入口。
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
	"github.com/Chanzhaoyu/i-navigation/internal/database"
	"github.com/Chanzhaoyu/i-navigation/internal/router"
	"github.com/Chanzhaoyu/i-navigation/internal/seed"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
)

//	@title			拾贰导航 API
//	@version		1.0
//	@description	个人书签导航。GET /api/navigation 公开可读；/api/admin 下的接口需要登录后拿到的 JWT。
//	@host			localhost:3333
//	@BasePath		/

//	@securityDefinitions.apikey	BearerAuth
//	@in							header
//	@name						Authorization
//	@description				值为 "Bearer {token}"，token 来自 POST /api/auth/login。

func main() {
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo})))

	cfg := config.Load()

	db, err := database.Open(cfg)
	if err != nil {
		slog.Error("数据库打开失败", "err", err)
		os.Exit(1)
	}
	if err := database.Migrate(db); err != nil {
		slog.Error("数据库迁移失败", "err", err)
		os.Exit(1)
	}
	if err := seed.Run(db, cfg); err != nil {
		slog.Error("初始化数据失败", "err", err)
		os.Exit(1)
	}

	engine := router.New(cfg, db)

	// 不用 gin.Run：自己持 net/http.Server 才能做优雅退出，
	// 收到 SIGINT/SIGTERM 后停止接新请求，最多等 5 秒让处理中的请求结束。
	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           engine,
		ReadHeaderTimeout: 5 * time.Second,
	}

	// signal.NotifyContext 在收到信号时取消 ctx。
	// ListenAndServe 会一直堵住，所以放到 goroutine；main 停在 <-ctx.Done() 等信号。
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	// 节假日订阅在后台拉，ctx 取消时停止。
	go service.NewFeedService(db).Run(ctx)

	go func() {
		slog.Info("拾贰已启动", "addr", "http://127.0.0.1:"+cfg.Port, "swagger", "http://127.0.0.1:"+cfg.Port+"/swagger/index.html")
		err := srv.ListenAndServe()
		// ErrServerClosed 是 Shutdown 主动关掉时的正常返回，不算故障。
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("HTTP 服务退出", "err", err)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	slog.Info("正在关闭，等待进行中的请求")

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		slog.Error("关闭超时", "err", err)
		os.Exit(1)
	}
}
