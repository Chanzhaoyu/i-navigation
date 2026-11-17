// Command server 是这个仓库唯一的可执行程序入口。
//
// Go 的可执行文件必须属于 package main，并且有 func main()。
// 其他目录是库（package config、package handler...），不能单独 go run。
// 对比 Node：package.json 的 "main" 或你随手 node src/index.js 都能启动；
// Go 只有 main 包会变成二进制，库包被它 import 进来一起编译。
//
// 模块路径在 go.mod 的 module 行。import 写的是模块路径加目录，不是相对文件名，
// 也没有 node_modules 那种查找算法。internal/ 开头的包，模块外面的代码不能引用，这是编译器强制的。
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
//	@host			localhost:8791
//	@BasePath		/

//	@securityDefinitions.apikey	BearerAuth
//	@in							header
//	@name						Authorization
//	@description				值为 "Bearer {token}"，token 来自 POST /api/auth/login。

func main() {
	// slog 是标准库的结构化日志（Go 1.21+），接近 pino：键值对，而不是拼字符串。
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

	// 不用 gin.Run。自己拿 net/http.Server 才能做优雅退出：
	// 收到 Ctrl+C 或 SIGTERM 后停止接新请求，等正在处理的请求结束（最多 5 秒）。
	// 对比 Node：process.on('SIGTERM', () => server.close())。
	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           engine,
		ReadHeaderTimeout: 5 * time.Second,
	}

	// signal.NotifyContext 在收到信号时取消 ctx。goroutine 是轻量线程，
	// go 关键字把函数丢到后台跑，main 自己堵在 <-ctx.Done() 上等信号。
	// 不需要像 Node 那样把「监听」和「事件循环」想成同一件事：ListenAndServe 会堵住，所以放到 goroutine 里。
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	// 节假日订阅在后台拉。ctx 取消时这个 goroutine 会停，类似 clearInterval。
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
