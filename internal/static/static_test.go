package static

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"testing/fstest"

	"github.com/gin-gonic/gin"
)

func TestSPAFallback(t *testing.T) {
	gin.SetMode(gin.TestMode)
	dist := fstest.MapFS{
		"index.html":    {Data: []byte("<html>app</html>")},
		"assets/app.js": {Data: []byte("console.log('app')")},
	}
	engine := gin.New()
	engine.NoRoute(SPA(dist, nil))

	cases := []struct {
		path        string
		status      int
		contentType string
		body        string
	}{
		{path: "/admin/links", status: http.StatusOK, contentType: "text/html; charset=utf-8", body: "<html>app</html>"},
		{path: "/assets/app.js", status: http.StatusOK, contentType: "text/javascript; charset=utf-8", body: "console.log('app')"},
		{path: "/assets/missing.js", status: http.StatusNotFound},
		{path: "/favicon.ico", status: http.StatusNotFound},
	}
	for _, tc := range cases {
		t.Run(tc.path, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, tc.path, nil)
			rec := httptest.NewRecorder()
			engine.ServeHTTP(rec, req)
			if rec.Code != tc.status {
				t.Fatalf("status = %d, want %d, body=%s", rec.Code, tc.status, rec.Body.String())
			}
			if tc.contentType != "" && rec.Header().Get("Content-Type") != tc.contentType {
				t.Fatalf("content-type = %q, want %q", rec.Header().Get("Content-Type"), tc.contentType)
			}
			if tc.body != "" && rec.Body.String() != tc.body {
				t.Fatalf("body = %q, want %q", rec.Body.String(), tc.body)
			}
		})
	}
}

func TestSPAUsesEscapedSiteTitle(t *testing.T) {
	gin.SetMode(gin.TestMode)
	dist := fstest.MapFS{
		"index.html":    {Data: []byte(`<title data-site-title="fallback">拾贰</title>`)},
		"assets/app.js": {Data: []byte("document.title")},
	}
	title := "iSee 路由 <&> $1"
	engine := gin.New()
	engine.NoRoute(SPA(dist, func() string { return title }))

	for _, path := range []string{"/", "/index.html", "/admin/settings"} {
		rec := httptest.NewRecorder()
		engine.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		want := `<title data-site-title="server">iSee 路由 &lt;&amp;&gt; $1</title>`
		if rec.Code != http.StatusOK || rec.Body.String() != want || rec.Header().Get("Cache-Control") != "no-cache" {
			t.Fatalf("%s status %d, title %q, cache %q", path, rec.Code, rec.Body.String(), rec.Header().Get("Cache-Control"))
		}
	}

	title = "更新后的名称"
	rec := httptest.NewRecorder()
	engine.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	if rec.Body.String() != `<title data-site-title="server">更新后的名称</title>` {
		t.Fatalf("settings change not reflected on reload: %q", rec.Body.String())
	}
}
