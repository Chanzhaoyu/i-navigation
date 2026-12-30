package integration

import (
	"net/http"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/Chanzhaoyu/i-navigation/internal/router"
	"github.com/Chanzhaoyu/i-navigation/internal/seed"
	"github.com/gin-gonic/gin"
)

func TestCountdownDismissIsPerUser(t *testing.T) {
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

	_, _, data = do(t, engine, http.MethodPost, "/api/admin/events", admin.Token, `{
		"title": "公开节日",
		"kind": "event",
		"allDay": true,
		"eventDate": "2027-01-01",
		"countdown": true,
		"countdownType": "festival",
		"countdownTone": "gold"
	}`)
	var publicEvent model.CalendarEvent
	mustJSON(t, data, &publicEvent)
	if publicEvent.OwnerID != nil || !publicEvent.Countdown {
		t.Fatalf("public event %#v", publicEvent)
	}

	_, _, data = do(t, engine, http.MethodPost, "/api/auth/register", "", `{"username":"bob","password":"secret1"}`)
	var bob model.LoginResult
	mustJSON(t, data, &bob)

	_, _, data = do(t, engine, http.MethodPost, "/api/me/events", bob.Token, `{
		"title": "私人待办",
		"kind": "todo",
		"allDay": true,
		"eventDate": "2026-12-31",
		"countdown": true,
		"countdownType": "todo",
		"reminderMinutes": [1440]
	}`)
	var privateEvent model.CalendarEvent
	mustJSON(t, data, &privateEvent)

	userCountdowns := func(token string) []model.CalendarEvent {
		_, _, body := do(t, engine, http.MethodGet, "/api/calendar/countdowns", token, "")
		var rows []model.CalendarEvent
		mustJSON(t, body, &rows)
		return rows
	}

	if rows := userCountdowns(bob.Token); len(rows) != 2 {
		t.Fatalf("before dismiss user sees %d", len(rows))
	}
	if rows := userCountdowns(""); len(rows) != 1 || rows[0].ID != publicEvent.ID {
		t.Fatalf("guest countdowns %#v", rows)
	}

	// 普通用户关闭管理员发布的公开倒计时：只影响自己。
	do(t, engine, http.MethodPost, "/api/me/events/"+id(publicEvent.ID)+"/dismiss", bob.Token, "")
	rows := userCountdowns(bob.Token)
	if len(rows) != 1 || rows[0].ID != privateEvent.ID {
		t.Fatalf("dismissed public countdown still visible to bob: %#v", rows)
	}
	if rows := userCountdowns(admin.Token); len(rows) != 1 || rows[0].ID != publicEvent.ID {
		t.Fatalf("dismissal leaked to admin: %#v", rows)
	}
	if rows := userCountdowns(""); len(rows) != 1 || rows[0].ID != publicEvent.ID {
		t.Fatalf("dismissal leaked to guest: %#v", rows)
	}

	// 撤销关闭后恢复。
	do(t, engine, http.MethodDelete, "/api/me/events/"+id(publicEvent.ID)+"/dismiss", bob.Token, "")
	if rows := userCountdowns(bob.Token); len(rows) != 2 {
		t.Fatalf("after undo user sees %d", len(rows))
	}

	// 再次关闭，管理员修改该日程后关闭记录清空，让用户看到更新后的内容。
	do(t, engine, http.MethodPost, "/api/me/events/"+id(publicEvent.ID)+"/dismiss", bob.Token, "")
	do(t, engine, http.MethodPut, "/api/admin/events/"+id(publicEvent.ID), admin.Token, `{
		"title": "改期后的节日",
		"kind": "event",
		"allDay": true,
		"eventDate": "2027-01-02",
		"countdown": true,
		"countdownType": "festival"
	}`)
	rows = userCountdowns(bob.Token)
	if len(rows) != 2 {
		t.Fatalf("edited event should reappear after dismiss: %#v", rows)
	}

	// 不能关闭别人的私人日程。
	_, _, data = do(t, engine, http.MethodPost, "/api/me/events", admin.Token, `{
		"title": "管理员私人待办",
		"kind": "todo",
		"allDay": true,
		"eventDate": "2027-01-03",
		"countdown": true,
		"countdownType": "todo"
	}`)
	var adminPrivate model.CalendarEvent
	mustJSON(t, data, &adminPrivate)
	blocked := request(t, engine, http.MethodPost, "/api/me/events/"+id(adminPrivate.ID)+"/dismiss", bob.Token, "")
	if blocked.Code != http.StatusNotFound {
		t.Fatalf("dismiss other's private event status %d body %s", blocked.Code, blocked.Body.String())
	}
}
