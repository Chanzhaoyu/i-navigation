package service

import (
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestBlockedIP(t *testing.T) {
	cases := map[string]bool{
		"127.0.0.1":            true,
		"10.0.0.1":             true,
		"192.168.1.1":          true,
		"172.16.0.1":           true,
		"169.254.169.254":      true,
		"100.64.0.1":           true,
		"198.18.0.168":         false,
		"::1":                  true,
		"fc00::1":              true,
		"2001:db8::1":          true,
		"8.8.8.8":              false,
		"1.1.1.1":              false,
		"2606:4700:4700::1111": false,
	}
	for raw, want := range cases {
		t.Run(raw, func(t *testing.T) {
			if got := blockedIP(net.ParseIP(raw)); got != want {
				t.Fatalf("blockedIP(%s) = %v, want %v", raw, got, want)
			}
		})
	}
}

func TestSafeHTTPClientRejectsLoopback(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("should not be reached"))
	}))
	defer server.Close()

	if _, err := newSafeHTTPClient(time.Second).Get(server.URL); err == nil {
		t.Fatal("safe client reached a loopback address")
	}
}
