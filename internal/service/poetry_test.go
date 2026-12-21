package service

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestPoetryRandomFetchesUpstream(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			t.Errorf("method = %s, want GET", r.Method)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"content":"海内存知己，天涯若比邻。","origin":"送杜少府之任蜀州","author":"王勃","category":"古诗文-友情"}`))
	}))
	defer server.Close()

	svc := NewPoetryService()
	svc.client = server.Client()
	svc.endpoint = server.URL
	svc.pick = func(int) int { return 0 }

	got := svc.Random(context.Background())
	want := Poetry{
		Content:  "海内存知己，天涯若比邻。",
		Origin:   "送杜少府之任蜀州",
		Author:   "王勃",
		Category: "古诗文-友情",
	}
	if got != want {
		t.Fatalf("Poetry = %#v, want %#v", got, want)
	}
}

func TestPoetryRandomFallsBackWhenUpstreamFails(t *testing.T) {
	cases := []http.HandlerFunc{
		func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusBadGateway)
		},
		func(w http.ResponseWriter, _ *http.Request) {
			_, _ = w.Write([]byte(`{"content":"","origin":"","author":""}`))
		},
		func(w http.ResponseWriter, _ *http.Request) {
			_, _ = w.Write([]byte(`not json`))
		},
	}
	for index, handler := range cases {
		server := httptest.NewServer(handler)
		svc := NewPoetryService()
		svc.client = server.Client()
		svc.endpoint = server.URL
		svc.pick = func(int) int { return 3 }

		got := svc.Random(context.Background())
		server.Close()
		if got != fallbackPoems[3] {
			t.Fatalf("case %d: Poetry = %#v, want fallback %#v", index, got, fallbackPoems[3])
		}
	}
}
