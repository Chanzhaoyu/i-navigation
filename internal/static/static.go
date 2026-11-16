// Package static 把前端构建产物嵌进 Go 二进制。
//
// go:embed 在编译时把文件打进可执行文件。运行时不再依赖磁盘上的 internal/static/dist，
// 所以生产环境只需要一个二进制加一个 SQLite 文件。
// 对比以前的 Next.js：node 进程加 .next 目录；这里 API 和页面是同一个进程。
//
// 开发时不要走这里。Vite 自己起在 :4317，把 /api 代理到 Go。
// 只有 `make build` 之后的二进制才会带上真正的页面。
package static

import (
	"embed"
	"io/fs"
	"mime"
	"net/http"
	"path"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/redon-chen/navigation/internal/response"
)

// all:dist 会包含 dist 目录里的文件。以 . 或 _ 开头的文件会被 embed 忽略。
// 目录至少要有一个真实文件，否则编译直接失败，所以仓库里留了一份占位 index.html。
//
//go:embed all:dist
var distFS embed.FS

// Dist 去掉 embed 自带的 dist/ 前缀，让 index.html 位于文件系统根上。
func Dist() (fs.FS, error) {
	return fs.Sub(distFS, "dist")
}

// SPA 托管前端。命中真实文件就返回文件，否则回退到 index.html，
// 这样刷新 /admin/links 时不会 404。/api 和 /swagger 不在这里处理。
func SPA(dist fs.FS) gin.HandlerFunc {
	fileServer := http.FileServer(http.FS(dist))
	return func(c *gin.Context) {
		urlPath := c.Request.URL.Path
		if urlPath == "/api" || strings.HasPrefix(urlPath, "/api/") || strings.HasPrefix(urlPath, "/swagger") {
			response.Fail(c, http.StatusNotFound, "接口不存在")
			return
		}

		// path.Clean 去掉 ..，再交给 http.FS。不要自己用 filepath.Join 拼用户输入。
		rel := strings.TrimPrefix(path.Clean("/"+urlPath), "/")
		if rel == "" || rel == "." {
			rel = "index.html"
		}

		if _, err := fs.Stat(dist, rel); err != nil {
			// 只有前端路由才回退。缺失的 JS/CSS/图片必须如实 404，
			// 否则浏览器会把 index.html 的 HTML 当成脚本或样式加载。
			if strings.HasPrefix(rel, "assets/") || path.Ext(rel) != "" {
				c.Status(http.StatusNotFound)
				return
			}
			data, readErr := fs.ReadFile(dist, "index.html")
			if readErr != nil {
				c.String(http.StatusNotFound, "前端还没有构建。在仓库根目录执行 make build 后重新编译。")
				return
			}
			c.Data(http.StatusOK, "text/html; charset=utf-8", data)
			return
		}

		if strings.HasPrefix(rel, "assets/") {
			// Vite 的文件名带内容哈希，可以长期缓存。
			c.Header("Cache-Control", "public, max-age=31536000, immutable")
		}
		// 有些系统上 .js 的默认 MIME 不对，显式补一下，避免浏览器拒绝 ES module。
		switch path.Ext(rel) {
		case ".js":
			c.Header("Content-Type", mime.TypeByExtension(".js"))
		case ".css":
			c.Header("Content-Type", "text/css; charset=utf-8")
		}
		fileServer.ServeHTTP(c.Writer, c.Request)
	}
}
