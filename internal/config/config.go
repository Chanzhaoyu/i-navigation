// Package config 读取进程配置。
//
// Load 在启动时读一次环境变量（可选先加载项目根目录的 .env），装进普通 struct。
// 之后通过参数传 *Config，而不是随处读环境变量，测试也更好做。
package config

import (
	"log/slog"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

// Config 是整个进程的配置。调用方拿到指针，约定只读。
type Config struct {
	// Port 不带冒号，例如 "3333"。监听地址在 main 里拼成 ":3333"。
	Port                   string
	Env                    string
	DatabasePath           string
	JWTSecret              string
	JWTExpireHours         int
	AdminUsername          string
	AdminPassword          string
	CORSOrigins            []string
	FFmpegPath             string
	CompressTmpDir         string
	CompressMaxConcurrency int
	GifsiclePath           string
	GIFMaxUploadBytes      int64
	GIFMaxDimension        int
	GIFMaxFrames           int
	GIFTimeout             time.Duration
	GIFMaxConcurrency      int
}

// Load 读取配置。没有 .env 文件不是错误：生产环境通常直接注入环境变量。
func Load() *Config {
	// godotenv.Load 默认读当前工作目录的 .env。文件不存在时返回错误，这里故意忽略。
	_ = godotenv.Load()

	cfg := &Config{
		Port:           getenv("APP_PORT", "3333"),
		Env:            getenv("APP_ENV", "development"),
		DatabasePath:   getenv("DATABASE_PATH", "data/nav.db"),
		JWTSecret:      getenv("JWT_SECRET", "dev-only-change-me"),
		JWTExpireHours: getenvInt("JWT_EXPIRE_HOURS", 72),
		AdminUsername:  getenv("ADMIN_USERNAME", "admin"),
		AdminPassword:  getenv("ADMIN_PASSWORD", "admin123"),
		CORSOrigins: splitCSV(getenv(
			"CORS_ORIGINS",
			"http://localhost:4317,http://127.0.0.1:4317",
		)),
		FFmpegPath:             getenv("FFMPEG_PATH", ""),
		CompressTmpDir:         getenv("COMPRESS_TMP_DIR", ""),
		CompressMaxConcurrency: clampInt(getenvInt("COMPRESS_MAX_CONCURRENCY", 1), 1, 8),
		GifsiclePath:           getenv("GIFSICLE_PATH", ""),
		GIFMaxUploadBytes:      int64(clampInt(getenvInt("GIF_MAX_UPLOAD_MB", 30), 1, 500)) << 20,
		GIFMaxDimension:        clampInt(getenvInt("GIF_MAX_DIMENSION", 4096), 64, 16384),
		GIFMaxFrames:           clampInt(getenvInt("GIF_MAX_FRAMES", 2000), 1, 50000),
		GIFTimeout:             time.Duration(clampInt(getenvInt("GIF_COMPRESS_TIMEOUT_SECONDS", 30), 1, 300)) * time.Second,
		GIFMaxConcurrency:      clampInt(getenvInt("GIF_MAX_CONCURRENCY", 2), 1, 8),
	}

	if cfg.JWTSecret == "dev-only-change-me" {
		slog.Warn("JWT_SECRET 还是示例值，部署前一定要换成足够长的随机串")
	}
	if cfg.JWTExpireHours <= 0 {
		cfg.JWTExpireHours = 72
	}
	return cfg
}

func clampInt(value, min, max int) int {
	if value < min {
		return min
	}
	if value > max {
		return max
	}
	return value
}

// getenv 读取环境变量，未设置或只有空白时用默认值。
func getenv(key, fallback string) string {
	if v, ok := os.LookupEnv(key); ok && strings.TrimSpace(v) != "" {
		return strings.TrimSpace(v)
	}
	return fallback
}

func getenvInt(key string, fallback int) int {
	raw := getenv(key, "")
	if raw == "" {
		return fallback
	}
	n, err := strconv.Atoi(raw)
	if err != nil {
		slog.Warn("环境变量不是整数，已使用默认值", "key", key, "value", raw, "default", fallback)
		return fallback
	}
	return n
}

func splitCSV(raw string) []string {
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part != "" {
			out = append(out, part)
		}
	}
	return out
}
