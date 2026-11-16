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
	engine.NoRoute(SPA(dist))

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
