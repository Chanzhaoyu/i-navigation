package integration

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/Chanzhaoyu/i-navigation/internal/router"
	"github.com/Chanzhaoyu/i-navigation/internal/seed"
	"github.com/gin-gonic/gin"
)

func TestSessionManagement(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cfg, db := openTestDB(t)
	if err := seed.EnsureAdmin(db, cfg.AdminUsername, cfg.AdminPassword); err != nil {
		t.Fatal(err)
	}
	engine := router.New(cfg, db)
	first := loginWithUserAgent(t, engine, "Codex Browser/1")
	second := loginWithUserAgent(t, engine, "Second Browser/2")

	_, _, data := do(t, engine, http.MethodGet, "/api/me/sessions", second.Token, "")
	var sessions []model.SessionDTO
	mustJSON(t, data, &sessions)
	if len(sessions) != 2 {
		t.Fatalf("expected two sessions, got %#v", sessions)
	}
	var current, other model.SessionDTO
	for _, session := range sessions {
		if session.Current {
			current = session
		} else {
			other = session
		}
	}
	if current.ID == 0 || other.ID == 0 {
		t.Fatalf("current session was not marked: %#v", sessions)
	}

	do(t, engine, http.MethodDelete, "/api/me/sessions/"+id(other.ID), second.Token, "")
	if gone := request(t, engine, http.MethodGet, "/api/auth/me", first.Token, ""); gone.Code != http.StatusUnauthorized {
		t.Fatalf("revoked token should be unauthorized, got %d", gone.Code)
	}

	third := loginWithUserAgent(t, engine, "Third Browser/3")
	do(t, engine, http.MethodDelete, "/api/me/sessions", third.Token, "")
	_, _, data = do(t, engine, http.MethodGet, "/api/me/sessions", third.Token, "")
	mustJSON(t, data, &sessions)
	if len(sessions) != 1 || !sessions[0].Current {
		t.Fatalf("revoke others left sessions: %#v", sessions)
	}

	do(t, engine, http.MethodPost, "/api/auth/logout", third.Token, "")
	if gone := request(t, engine, http.MethodGet, "/api/auth/me", third.Token, ""); gone.Code != http.StatusUnauthorized {
		t.Fatalf("logout should revoke the current token, got %d", gone.Code)
	}
}

func loginWithUserAgent(t *testing.T, engine http.Handler, agent string) model.LoginResult {
	t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(
		`{"username":"admin","password":"admin123"}`,
	))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", agent)
	w := httptest.NewRecorder()
	engine.ServeHTTP(w, req)
	_, _, data := decode(t, w)
	var login model.LoginResult
	mustJSON(t, data, &login)
	if login.Token == "" {
		t.Fatalf("login failed: %s", w.Body.String())
	}
	return login
}
