package integration

import (
	"net/http"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/Chanzhaoyu/i-navigation/internal/router"
	"github.com/Chanzhaoyu/i-navigation/internal/seed"
	"github.com/gin-gonic/gin"
)

func TestPublicAndPersonalAccess(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cfg, db := openTestDB(t)
	if err := seed.EnsureAdmin(db, cfg.AdminUsername, cfg.AdminPassword); err != nil {
		t.Fatal(err)
	}
	if err := seed.EnsureRoles(db, cfg.AdminUsername); err != nil {
		t.Fatal(err)
	}
	if err := seed.EnsureSettings(db); err != nil {
		t.Fatal(err)
	}
	engine := router.New(cfg, db)

	_, _, data := do(t, engine, http.MethodPost, "/api/auth/login", "", `{"username":"admin","password":"admin123"}`)
	var admin model.LoginResult
	mustJSON(t, data, &admin)
	if admin.User.Role != model.RoleAdmin {
		t.Fatalf("role %s", admin.User.Role)
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/admin/categories", admin.Token, `{"name":"公开","icon":"✦"}`)
	var publicCat model.CategoryDTO
	mustJSON(t, data, &publicCat)
	do(t, engine, http.MethodPost, "/api/admin/links", admin.Token, `{
		"categoryId": `+id(publicCat.ID)+`,
		"name": "公开链接",
		"url": "https://example.com"
	}`)

	_, _, data = do(t, engine, http.MethodPost, "/api/auth/register", "", `{"username":"ada","password":"secret1"}`)
	var user model.LoginResult
	mustJSON(t, data, &user)

	forbidden := request(t, engine, http.MethodPut, "/api/admin/categories/"+id(publicCat.ID), user.Token, `{"name":"改公开"}`)
	if forbidden.Code != http.StatusForbidden {
		t.Fatalf("user edit public status %d body %s", forbidden.Code, forbidden.Body.String())
	}
	mineForbidden := request(t, engine, http.MethodPut, "/api/me/categories/"+id(publicCat.ID), user.Token, `{"name":"改公开"}`)
	if mineForbidden.Code != http.StatusForbidden {
		t.Fatalf("me edit public status %d body %s", mineForbidden.Code, mineForbidden.Body.String())
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/me/categories", user.Token, `{"name":"私人","icon":"·"}`)
	var mine model.CategoryDTO
	mustJSON(t, data, &mine)
	do(t, engine, http.MethodPost, "/api/me/links", user.Token, `{
		"categoryId": `+id(mine.ID)+`,
		"name": "只有我能看",
		"url": "https://example.org"
	}`)
	do(t, engine, http.MethodPost, "/api/me/tags", user.Token, `{"name":"笔记","url":"https://example.org/notes"}`)
	do(t, engine, http.MethodPost, "/api/me/events", user.Token, `{
		"title": "农历生日",
		"kind": "birthday",
		"calendar": "lunar",
		"month": 8,
		"day": 15,
		"allDay": true
	}`)

	_, _, data = do(t, engine, http.MethodGet, "/api/navigation", "", "")
	var anon []model.NavCategory
	mustJSON(t, data, &anon)
	if len(anon) != 1 || anon[0].Name != "公开" {
		t.Fatalf("anon %#v", anon)
	}

	_, _, data = do(t, engine, http.MethodGet, "/api/navigation", user.Token, "")
	var merged []model.NavCategory
	mustJSON(t, data, &merged)
	if len(merged) != 2 {
		t.Fatalf("merged %#v", merged)
	}

	do(t, engine, http.MethodPost, "/api/me/hidden", user.Token, `{"kind":"category","itemId":`+id(publicCat.ID)+`}`)
	_, _, data = do(t, engine, http.MethodGet, "/api/navigation", user.Token, "")
	var hidden []model.NavCategory
	mustJSON(t, data, &hidden)
	if len(hidden) != 1 || hidden[0].Name != "私人" {
		t.Fatalf("hidden view %#v", hidden)
	}

	for _, method := range []string{http.MethodPost, http.MethodDelete} {
		do(t, engine, method, "/api/me/hidden", user.Token, `{"kind":"category","all":true}`)
		do(t, engine, method, "/api/me/hidden", user.Token, `{"kind":"category","all":true}`)
		_, _, data = do(t, engine, http.MethodGet, "/api/navigation", user.Token, "")
		mustJSON(t, data, &merged)
		want := 1
		if method == http.MethodDelete {
			want = 2
		}
		if len(merged) != want || merged[len(merged)-1].ID != mine.ID {
			t.Fatalf("bulk visibility %s: %#v", method, merged)
		}
		_, _, data = do(t, engine, http.MethodGet, "/api/navigation", "", "")
		mustJSON(t, data, &anon)
		if len(anon) != 1 || anon[0].ID != publicCat.ID {
			t.Fatalf("bulk visibility affected guest: %#v", anon)
		}
	}
	badBulk := request(t, engine, http.MethodPost, "/api/me/hidden", user.Token, `{"kind":"category","all":true,"itemId":1}`)
	if badBulk.Code != http.StatusBadRequest {
		t.Fatalf("ambiguous bulk target: %d", badBulk.Code)
	}

	do(t, engine, http.MethodPut, "/api/admin/settings/registration", admin.Token, `{"enabled":false}`)
	closed := request(t, engine, http.MethodPost, "/api/auth/register", "", `{"username":"bea","password":"secret1"}`)
	if closed.Code != http.StatusForbidden {
		t.Fatalf("register closed %d %s", closed.Code, closed.Body.String())
	}
	_, _, data = do(t, engine, http.MethodPost, "/api/admin/users", admin.Token, `{"username":"bea","password":"secret1","role":"user"}`)
	var created model.UserDTO
	mustJSON(t, data, &created)
	if created.Role != "user" {
		t.Fatalf("created %#v", created)
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/me/tags", user.Token, `{"name":"火箭","url":"https://example.org/rocket","icon":"emoji:🚀"}`)
	var tagged model.Tag
	mustJSON(t, data, &tagged)
	if tagged.Icon != "emoji:🚀" {
		t.Fatalf("icon %q", tagged.Icon)
	}
	bad := request(t, engine, http.MethodPut, "/api/me/password", user.Token, `{"current":"nope","next":"secret2"}`)
	if bad.Code != http.StatusUnauthorized {
		t.Fatalf("bad password %d %s", bad.Code, bad.Body.String())
	}
	_, _, data = do(t, engine, http.MethodPut, "/api/me/password", user.Token, `{"current":"secret1","next":"secret2"}`)
	var rotated model.LoginResult
	mustJSON(t, data, &rotated)
	user.Token = rotated.Token
	relogin := request(t, engine, http.MethodPost, "/api/auth/login", "", `{"username":"ada","password":"secret2"}`)
	if relogin.Code != http.StatusOK {
		t.Fatalf("relogin %d %s", relogin.Code, relogin.Body.String())
	}

	badLook := request(t, engine, http.MethodPut, "/api/me/preferences", user.Token, `{"preset":"rose","accent":"red"}`)
	if badLook.Code != http.StatusBadRequest {
		t.Fatalf("bad theme %d %s", badLook.Code, badLook.Body.String())
	}
	_, _, data = do(t, engine, http.MethodPut, "/api/me/preferences", user.Token, `{"preset":"rose","mode":"dark","radius":"lg","density":"compact","card":"glass","background":"solid"}`)
	var saved serviceAppearance
	mustJSON(t, data, &saved)
	if saved.Preset != "rose" || saved.Mode != "dark" || saved.BannerStyle != "tint" || saved.BackgroundColor != "" {
		t.Fatalf("saved %#v", saved)
	}
	do(t, engine, http.MethodPut, "/api/me/preferences", user.Token, `{"preset":"rose","mode":"dark","bannerStyle":"tint","bannerImage":"/banners/prism.webp","bannerWeather":true,"backgroundColor":" #AABBCC "}`)
	badBanner := request(t, engine, http.MethodPut, "/api/me/preferences", user.Token, `{"bannerStyle":"image","bannerImage":"file:///image.jpg"}`)
	if badBanner.Code != http.StatusBadRequest {
		t.Fatalf("bad banner %d %s", badBanner.Code, badBanner.Body.String())
	}
	badBackground := request(t, engine, http.MethodPut, "/api/me/preferences", user.Token, `{"backgroundColor":"rgba(255,0,0,0.4)"}`)
	if badBackground.Code != http.StatusBadRequest {
		t.Fatalf("bad background %d %s", badBackground.Code, badBackground.Body.String())
	}
	_, _, data = do(t, engine, http.MethodGet, "/api/me/preferences", user.Token, "")
	var minePref struct {
		Saved      bool              `json:"saved"`
		Appearance serviceAppearance `json:"appearance"`
	}
	mustJSON(t, data, &minePref)
	if !minePref.Saved || minePref.Appearance.Preset != "rose" || minePref.Appearance.BannerStyle != "tint" || !minePref.Appearance.BannerWeather || minePref.Appearance.BannerImage != "/banners/prism.webp" {
		t.Fatalf("prefs %#v", minePref)
	}
	if minePref.Appearance.BackgroundColor != "#aabbcc" {
		t.Fatalf("saved background color %q", minePref.Appearance.BackgroundColor)
	}
	do(t, engine, http.MethodPut, "/api/admin/settings/theme", admin.Token, `{"preset":"moss","mode":"system","backgroundColor":"#224455"}`)
	_, _, data = do(t, engine, http.MethodGet, "/api/settings/theme", "", "")
	var site serviceAppearance
	mustJSON(t, data, &site)
	if site.Preset != "moss" || site.BackgroundColor != "#224455" {
		t.Fatalf("site theme %#v", site)
	}

	_, _, data = do(t, engine, http.MethodGet, "/api/settings/branding", "", "")
	var brand model.BrandingDTO
	mustJSON(t, data, &brand)
	if brand.Name != "拾贰" || brand.Icon != "" {
		t.Fatalf("default branding %#v", brand)
	}
	do(t, engine, http.MethodPut, "/api/admin/settings/branding", admin.Token, `{"name":"我的导航","icon":"emoji:🧭"}`)
	_, _, data = do(t, engine, http.MethodGet, "/api/settings/branding", "", "")
	mustJSON(t, data, &brand)
	if brand.Name != "我的导航" || brand.Icon != "emoji:🧭" {
		t.Fatalf("site branding %#v", brand)
	}
	_, _, data = do(t, engine, http.MethodPut, "/api/admin/settings/branding", admin.Token, `{"name":"","icon":"lucide:heart"}`)
	mustJSON(t, data, &brand)
	if brand.Name != "拾贰" || brand.Icon != "lucide:heart" {
		t.Fatalf("blank branding should keep default name %#v", brand)
	}
	do(t, engine, http.MethodDelete, "/api/admin/settings/branding", admin.Token, "")
	_, _, data = do(t, engine, http.MethodGet, "/api/settings/branding", "", "")
	mustJSON(t, data, &brand)
	if brand.Name != "拾贰" || brand.Icon != "" {
		t.Fatalf("reset branding %#v", brand)
	}
	_, _, data = do(t, engine, http.MethodPut, "/api/me/profile", user.Token, `{"displayName":"Ada","icon":"emoji:🦊"}`)
	var profile model.UserDTO
	mustJSON(t, data, &profile)
	if profile.DisplayName != "Ada" || profile.Icon != "emoji:🦊" {
		t.Fatalf("profile %#v", profile)
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/me/events", user.Token, `{
		"title": "交周报",
		"kind": "todo",
		"eventDate": "2026-11-20",
		"allDay": true,
		"countdown": true,
		"remindBeforeMinutes": 1440
	}`)
	var todo model.CalendarEvent
	mustJSON(t, data, &todo)
	if !todo.Countdown || todo.RemindBeforeMinutes != 1440 {
		t.Fatalf("todo countdown %#v", todo)
	}
	_, _, data = do(t, engine, http.MethodGet, "/api/calendar/countdowns", user.Token, "")
	var countdowns []model.CalendarEvent
	mustJSON(t, data, &countdowns)
	if len(countdowns) != 1 || countdowns[0].ID != todo.ID {
		t.Fatalf("countdowns %#v", countdowns)
	}
	_, _, data = do(t, engine, http.MethodPost, "/api/me/events", user.Token, `{
		"title": "多级提醒",
		"kind": "todo",
		"eventDate": "2026-11-21",
		"allDay": true,
		"countdown": true,
		"reminderMinutes": [10080, 1440, 60]
	}`)
	var multi model.CalendarEvent
	mustJSON(t, data, &multi)
	if len(multi.ReminderMinutes) != 3 || multi.ReminderMinutes[0] != 10080 || multi.ReminderMinutes[2] != 60 {
		t.Fatalf("multi reminder %#v", multi.ReminderMinutes)
	}
	_, _, data = do(t, engine, http.MethodGet, "/api/calendar/countdowns", "", "")
	var publicCountdowns []model.CalendarEvent
	mustJSON(t, data, &publicCountdowns)
	if len(publicCountdowns) != 0 {
		t.Fatalf("anonymous saw private countdown %#v", publicCountdowns)
	}
	eventCountdown := request(t, engine, http.MethodPost, "/api/me/events", user.Token, `{
		"title": "评审会",
		"kind": "event",
		"eventDate": "2026-11-20",
		"countdown": true,
		"countdownType": "reminder"
	}`)
	if eventCountdown.Code != http.StatusOK {
		t.Fatalf("event countdown %d %s", eventCountdown.Code, eventCountdown.Body.String())
	}
	var eventCountdownRow struct {
		Data model.CalendarEvent `json:"data"`
	}
	mustJSON(t, eventCountdown.Body.Bytes(), &eventCountdownRow)
	if eventCountdownRow.Data.CountdownType != "reminder" {
		t.Fatalf("event countdown type %q", eventCountdownRow.Data.CountdownType)
	}
	badCountdown := request(t, engine, http.MethodPost, "/api/me/events", user.Token, `{
		"title": "每年重复",
		"kind": "event",
		"calendar": "gregorian",
		"month": 11,
		"day": 20,
		"repeatYearly": true,
		"countdown": true,
		"countdownType": "festival"
	}`)
	if badCountdown.Code != http.StatusBadRequest {
		t.Fatalf("bad countdown %d %s", badCountdown.Code, badCountdown.Body.String())
	}

	resetForbidden := request(t, engine, http.MethodPut, "/api/admin/users/"+id(created.ID)+"/password", user.Token, `{"password":"reset123"}`)
	if resetForbidden.Code != http.StatusForbidden {
		t.Fatalf("user reset password %d %s", resetForbidden.Code, resetForbidden.Body.String())
	}
	selfReset := request(t, engine, http.MethodPut, "/api/admin/users/"+id(admin.User.ID)+"/password", admin.Token, `{"password":"reset123"}`)
	if selfReset.Code != http.StatusBadRequest {
		t.Fatalf("self reset password %d %s", selfReset.Code, selfReset.Body.String())
	}
	do(t, engine, http.MethodPut, "/api/admin/users/"+id(created.ID)+"/password", admin.Token, `{"password":"reset123"}`)
	resetLogin := request(t, engine, http.MethodPost, "/api/auth/login", "", `{"username":"bea","password":"reset123"}`)
	if resetLogin.Code != http.StatusOK {
		t.Fatalf("reset login %d %s", resetLogin.Code, resetLogin.Body.String())
	}

	_, _, data = do(t, engine, http.MethodGet, "/api/me/links", user.Token, "")
	var mineLinks []model.LinkDTO
	mustJSON(t, data, &mineLinks)
	if len(mineLinks) == 0 {
		t.Fatal("expected a personal link")
	}
	do(t, engine, http.MethodPost, "/api/me/favorites", user.Token, `{"linkId":`+id(mineLinks[0].ID)+`}`)
	_, _, data = do(t, engine, http.MethodGet, "/api/me/favorites", user.Token, "")
	var favs struct {
		IDs []uint `json:"ids"`
	}
	mustJSON(t, data, &favs)
	if len(favs.IDs) != 1 || favs.IDs[0] != mineLinks[0].ID {
		t.Fatalf("favorites %#v", favs)
	}
	other := request(t, engine, http.MethodPost, "/api/me/favorites", user.Token, `{"linkId":99999}`)
	if other.Code != http.StatusNotFound {
		t.Fatalf("missing link favorite %d", other.Code)
	}

	_, _, data = do(t, engine, http.MethodGet, "/api/navigation", "", "")
	var publicNav []model.NavCategory
	mustJSON(t, data, &publicNav)
	var publicLink uint
	for _, cat := range publicNav {
		if len(cat.Links) > 0 {
			publicLink = cat.Links[0].ID
			break
		}
	}
	if publicLink == 0 {
		t.Fatal("no public link")
	}
	denied := request(t, engine, http.MethodPut, "/api/admin/links/"+id(publicLink), user.Token, `{"publicNote":"不该写成"}`)
	if denied.Code != http.StatusForbidden {
		t.Fatalf("user edit public link %d %s", denied.Code, denied.Body.String())
	}
	do(t, engine, http.MethodPut, "/api/me/links/"+id(publicLink)+"/note", user.Token, `{"body":"只有我看见"}`)
	do(t, engine, http.MethodPut, "/api/me/links/"+id(publicLink)+"/params", user.Token, `{"values":{"id":"7"}}`)
	_, _, data = do(t, engine, http.MethodGet, "/api/navigation", user.Token, "")
	var withNote []model.NavCategory
	mustJSON(t, data, &withNote)
	foundNote := false
	for _, cat := range withNote {
		for _, link := range cat.Links {
			if link.ID == publicLink && link.PrivateNote == "只有我看见" {
				foundNote = true
			}
		}
	}
	if !foundNote {
		do(t, engine, http.MethodDelete, "/api/me/hidden", user.Token, `{"kind":"category","itemId":`+id(publicCat.ID)+`}`)
		_, _, data = do(t, engine, http.MethodGet, "/api/navigation", user.Token, "")
		mustJSON(t, data, &withNote)
		for _, cat := range withNote {
			for _, link := range cat.Links {
				if link.ID == publicLink && link.PrivateNote == "只有我看见" {
					foundNote = true
				}
			}
		}
	}
	if !foundNote {
		t.Fatalf("private note missing")
	}
	_, _, data = do(t, engine, http.MethodGet, "/api/navigation", "", "")
	var anonAgain []model.NavCategory
	mustJSON(t, data, &anonAgain)
	if anonAgain[0].Links[0].PrivateNote != "" {
		t.Fatal("anonymous saw a private note")
	}
}

type serviceAppearance struct {
	BackgroundColor string `json:"backgroundColor"`
	BannerWeather   bool   `json:"bannerWeather"`
	BannerStyle     string `json:"bannerStyle"`
	BannerImage     string `json:"bannerImage"`
	Preset          string `json:"preset"`
	Mode            string `json:"mode"`
}
