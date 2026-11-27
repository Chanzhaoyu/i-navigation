package router

import (
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
)

func TestOriginAllowed(t *testing.T) {
	development := &config.Config{
		Env:         "development",
		CORSOrigins: []string{"https://nav.example.com"},
	}
	production := &config.Config{
		Env:         "production",
		CORSOrigins: []string{"https://nav.example.com"},
	}
	tests := []struct {
		name   string
		cfg    *config.Config
		origin string
		want   bool
	}{
		{"configured origin", development, "https://nav.example.com", true},
		{"configured origin ignores case", development, "HTTPS://NAV.EXAMPLE.COM", true},
		{"dev localhost auto port", development, "http://localhost:4318", true},
		{"dev loopback auto port", development, "http://127.0.0.1:4319", true},
		{"dev ipv6 loopback", development, "http://[::1]:4320", true},
		{"dev rejects lookalike host", development, "http://localhost.example.com:4318", false},
		{"dev rejects remote host", development, "http://192.168.1.10:4318", false},
		{"dev rejects non-http scheme", development, "file://localhost/tmp", false},
		{"production keeps whitelist", production, "http://localhost:4318", false},
		{"production configured origin", production, "https://nav.example.com", true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := originAllowed(tt.cfg, tt.origin); got != tt.want {
				t.Fatalf("originAllowed(%q) = %v, want %v", tt.origin, got, tt.want)
			}
		})
	}
}
