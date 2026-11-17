package integration

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/Chanzhaoyu/i-navigation/internal/router"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

func TestOwnedCategoryUpdateKeepsLinkCount(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cfg, db := openTestDB(t)
	engine := router.New(cfg, db)
	_, _, data := do(t, engine, http.MethodPost, "/api/auth/register", "", `{"username":"counter","password":"secret1"}`)
	var login model.LoginResult
	mustJSON(t, data, &login)
	_, _, data = do(t, engine, http.MethodPost, "/api/me/categories", login.Token, `{"name":"Mine"}`)
	var category model.CategoryDTO
	mustJSON(t, data, &category)
	do(t, engine, http.MethodPost, "/api/me/links", login.Token,
		`{"name":"Link","url":"https://example.com","categoryId":`+id(category.ID)+`}`)
	_, _, data = do(t, engine, http.MethodPut, "/api/me/categories/"+id(category.ID), login.Token, `{"name":"Renamed"}`)
	mustJSON(t, data, &category)
	if category.LinkCount != 1 {
		t.Fatalf("update returned linkCount=%d, want 1", category.LinkCount)
	}
}

func TestRegistrationPasswordByteLimit(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cfg, db := openTestDB(t)
	engine := router.New(cfg, db)
	for _, password := range []string{strings.Repeat("a", 73), strings.Repeat("字", 25)} {
		res := request(t, engine, http.MethodPost, "/api/auth/register", "",
			`{"username":"too-long","password":"`+password+`"}`)
		if res.Code != http.StatusBadRequest {
			t.Fatalf("%d-byte password: status %d, body %s", len(password), res.Code, res.Body.String())
		}
	}
	password := strings.Repeat("字", 24)
	do(t, engine, http.MethodPost, "/api/auth/register", "", `{"username":"boundary","password":"`+password+`"}`)
	do(t, engine, http.MethodPost, "/api/auth/login", "", `{"username":"boundary","password":"`+password+`"}`)
}

func TestAPIBodyLimit(t *testing.T) {
	cfg, db := openTestDB(t)
	engine := router.New(cfg, db)
	_, _, data := do(t, engine, http.MethodPost, "/api/auth/register", "", `{"username":"raw-body","password":"secret1"}`)
	var login model.LoginResult
	mustJSON(t, data, &login)
	for _, row := range []struct{ method, path, body string }{
		{http.MethodPost, "/api/auth/register", `{"username":"oversized","password":"` + strings.Repeat("a", 9<<20) + `"}`},
		{http.MethodPut, "/api/me/preferences", `{"backgroundImage":"` + strings.Repeat("a", 9<<20) + `"}`},
	} {
		body := &auditCountingReader{Reader: strings.NewReader(row.body)}
		req := httptest.NewRequest(row.method, row.path, body)
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+login.Token)
		res := httptest.NewRecorder()
		engine.ServeHTTP(res, req)
		if res.Code != http.StatusBadRequest {
			t.Fatalf("oversized %s: status %d", row.path, res.Code)
		}
		if body.n > (8<<20)+1 {
			t.Fatalf("%s read %d bytes before rejecting the body", row.path, body.n)
		}
	}
}

type auditCountingReader struct {
	io.Reader
	n int
}

func (r *auditCountingReader) Read(p []byte) (int, error) {
	n, err := r.Reader.Read(p)
	r.n += n
	return n, err
}

func TestConcurrentFavoriteIsIdempotent(t *testing.T) {
	_, db := openTestDB(t)
	user := model.User{Username: "favorite-user", PasswordHash: "unused", Role: model.RoleUser}
	category := model.Category{Name: "Links", Enabled: true}
	if err := db.Create(&user).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Create(&category).Error; err != nil {
		t.Fatal(err)
	}
	link := model.Link{CategoryID: category.ID, Name: "Link", URL: "https://example.com", Enabled: true}
	if err := db.Create(&link).Error; err != nil {
		t.Fatal(err)
	}
	s := service.NewLinkService(db)
	const callers = 24
	start := make(chan struct{})
	results := make(chan error, callers)
	for range callers {
		go func() { <-start; results <- s.AddFavorite(user.ID, link.ID) }()
	}
	close(start)
	for range callers {
		if err := <-results; err != nil {
			t.Errorf("concurrent favorite: %v", err)
		}
	}
	var count int64
	if err := db.Model(&model.Favorite{}).Where("user_id = ? AND link_id = ?", user.ID, link.ID).Count(&count).Error; err != nil {
		t.Fatal(err)
	}
	if count != 1 {
		t.Fatalf("favorites = %d, want 1", count)
	}
}
