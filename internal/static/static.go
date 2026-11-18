// Package static 托管前端构建产物。
//
// 默认构建不嵌入前端：Dist 返回 ErrNotEmbedded，页面由 Vite（开发）或 nginx（分离部署）提供。
// make build 用 -tags embeddist 把 web/dist 拷到 internal/static/dist 再嵌入；vite 只写被 git 忽略的 web/dist。
package static

import (
	"errors"
	"html"
	"io/fs"
	"mime"
	"net/http"
	"path"
	"regexp"
	"strings"

	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/gin-gonic/gin"
)

// ErrNotEmbedded 表示这个二进制编译时没有带上前端产物。
var ErrNotEmbedded = errors.New("static: 这个二进制没有嵌入前端，构建时需加 -tags embeddist")

var fallbackTitle = regexp.MustCompile(`<title data-site-title="fallback">[^<]*</title>`)

// SPA 托管前端。命中真实文件就返回，否则回退到 index.html，
// 这样刷新 /admin/links 不会 404。/api 和 /swagger 在这里直接返回 404。
func SPA(dist fs.FS, siteTitle func() string) gin.HandlerFunc {
	fileServer := http.FileServer(http.FS(dist))
	index, indexErr := fs.ReadFile(dist, "index.html")
	serveIndex := func(c *gin.Context) {
		if indexErr != nil {
			c.String(http.StatusNotFound, "前端还没有构建。在仓库根目录执行 make build 后重新编译。")
			return
		}
		data := index
		if siteTitle != nil && fallbackTitle.Match(index) {
			if title := siteTitle(); title != "" {
				tag := []byte(`<title data-site-title="server">` + html.EscapeString(title) + `</title>`)
				data = fallbackTitle.ReplaceAllLiteral(index, tag)
			}
		}
		c.Header("Cache-Control", "no-cache")
		c.Data(http.StatusOK, "text/html; charset=utf-8", data)
	}
	return func(c *gin.Context) {
		urlPath := c.Request.URL.Path
		if urlPath == "/api" || strings.HasPrefix(urlPath, "/api/") || strings.HasPrefix(urlPath, "/swagger") {
			response.Fail(c, http.StatusNotFound, "接口不存在")
			return
		}

		// path.Clean 去掉 ..，再交给 http.FS。不要自己用 filepath.Join 拼用户输入。
		rel := strings.TrimPrefix(path.Clean("/"+urlPath), "/")
		if rel == "" || rel == "." || rel == "index.html" {
			serveIndex(c)
			return
		}

		if _, err := fs.Stat(dist, rel); err != nil {
			// 只有前端路由才回退。缺失的 JS/CSS/图片必须如实 404，
			// 否则浏览器会把 index.html 的 HTML 当成脚本或样式加载。
			if strings.HasPrefix(rel, "assets/") || path.Ext(rel) != "" {
				c.Status(http.StatusNotFound)
				return
			}
			serveIndex(c)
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

// NoFrontend 用于没有嵌入前端的二进制；其余路径提示页面该由谁提供。
func NoFrontend() gin.HandlerFunc {
	return func(c *gin.Context) {
		urlPath := c.Request.URL.Path
		if urlPath == "/api" || strings.HasPrefix(urlPath, "/api/") || strings.HasPrefix(urlPath, "/swagger") {
			response.Fail(c, http.StatusNotFound, "接口不存在")
			return
		}
		c.String(http.StatusNotFound,
			"这个二进制没有嵌入前端。\n\n"+
				"・本地开发：用 make dev 打开 http://127.0.0.1:4317\n"+
				"・单二进制：在仓库根目录执行 make build 后重新编译\n"+
				"・前后端分离：让 nginx 托管 web/dist，并把 /api 反代到本进程\n")
	}
}
