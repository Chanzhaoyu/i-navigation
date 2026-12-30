package service

import (
	"strings"
	"testing"
)

func TestNormalizeEventValidation(t *testing.T) {
	t.Run("non repeating event needs a date", func(t *testing.T) {
		if _, err := normalizeEvent(EventInput{Title: "日程", Kind: "event"}); err == nil {
			t.Fatal("expected an error")
		}
	})

	t.Run("lunar events always repeat", func(t *testing.T) {
		row, err := normalizeEvent(EventInput{
			Title: "农历生日", Kind: "event", Calendar: "lunar", Month: 8, Day: 15,
			EventDate: "2026-09-25",
		})
		if err != nil {
			t.Fatal(err)
		}
		if !row.RepeatYearly || row.EventDate != "" {
			t.Fatalf("unexpected lunar event: %#v", row)
		}
	})

	t.Run("gregorian birthday accepts the 31st", func(t *testing.T) {
		row, err := normalizeEvent(EventInput{
			Title: "生日", Kind: "birthday", Calendar: "gregorian", Month: 1, Day: 31,
		})
		if err != nil {
			t.Fatal(err)
		}
		if !row.RepeatYearly {
			t.Fatalf("birthday did not repeat: %#v", row)
		}
	})

	t.Run("invalid calendar day is rejected", func(t *testing.T) {
		if _, err := normalizeEvent(EventInput{
			Title: "生日", Kind: "birthday", Calendar: "gregorian", Month: 2, Day: 30,
		}); err == nil {
			t.Fatal("expected an error")
		}
	})

	t.Run("notes have a rune limit", func(t *testing.T) {
		if _, err := normalizeEvent(EventInput{
			Title: "日程", Kind: "event", EventDate: "2026-12-01", Notes: strings.Repeat("字", 513),
		}); err == nil {
			t.Fatal("expected an error")
		}
	})

	t.Run("multiple reminder levels are sorted and deduplicated", func(t *testing.T) {
		row, err := normalizeEvent(EventInput{
			Title: "交周报", Kind: "todo", EventDate: "2026-11-20", Countdown: true,
			ReminderMinutes: []int{60, 10080, 1440, 1440},
		})
		if err != nil {
			t.Fatal(err)
		}
		if len(row.ReminderMinutes) != 3 ||
			row.ReminderMinutes[0] != 10080 ||
			row.ReminderMinutes[1] != 1440 ||
			row.ReminderMinutes[2] != 60 {
			t.Fatalf("unexpected reminder levels: %#v", row.ReminderMinutes)
		}
		if row.RemindBeforeMinutes != 10080 {
			t.Fatalf("legacy reminder should keep the earliest level: %d", row.RemindBeforeMinutes)
		}
	})

	t.Run("reminders are discarded when countdown is off", func(t *testing.T) {
		row, err := normalizeEvent(EventInput{
			Title: "普通日程", Kind: "event", EventDate: "2026-11-20",
			ReminderMinutes: []int{60},
		})
		if err != nil {
			t.Fatal(err)
		}
		if len(row.ReminderMinutes) != 0 {
			t.Fatalf("non-countdown should not keep reminders: %#v", row.ReminderMinutes)
		}
	})

	t.Run("old clients get a default countdown type from kind", func(t *testing.T) {
		todo, err := normalizeEvent(EventInput{
			Title: "交周报", Kind: "todo", EventDate: "2026-11-20", Countdown: true,
		})
		if err != nil {
			t.Fatal(err)
		}
		if todo.CountdownType != CountdownTypeTodo {
			t.Fatalf("todo countdown type = %q", todo.CountdownType)
		}
		event, err := normalizeEvent(EventInput{
			Title: "评审会", Kind: "event", EventDate: "2026-11-20", Countdown: true,
		})
		if err != nil {
			t.Fatal(err)
		}
		if event.CountdownType != CountdownTypeReminder {
			t.Fatalf("event countdown type = %q", event.CountdownType)
		}
	})

	t.Run("festival keeps tone and drops reminders", func(t *testing.T) {
		row, err := normalizeEvent(EventInput{
			Title: "感恩节", Kind: "event", EventDate: "2026-11-26",
			Countdown: true, CountdownType: CountdownTypeFestival, CountdownTone: "amber",
			ReminderMinutes: []int{60, 1440},
		})
		if err != nil {
			t.Fatal(err)
		}
		if row.CountdownType != CountdownTypeFestival || row.CountdownTone != "amber" {
			t.Fatalf("unexpected festival marker: %#v", row)
		}
		if len(row.ReminderMinutes) != 0 || row.RemindBeforeMinutes != 0 {
			t.Fatalf("festival should not keep reminders: %#v", row.ReminderMinutes)
		}
	})

	t.Run("festival tone defaults to gold and is validated", func(t *testing.T) {
		row, err := normalizeEvent(EventInput{
			Title: "节日", Kind: "event", EventDate: "2026-11-26",
			Countdown: true, CountdownType: CountdownTypeFestival,
		})
		if err != nil {
			t.Fatal(err)
		}
		if row.CountdownTone != "gold" {
			t.Fatalf("default tone = %q", row.CountdownTone)
		}
		if _, err := normalizeEvent(EventInput{
			Title: "节日", Kind: "event", EventDate: "2026-11-26",
			Countdown: true, CountdownType: CountdownTypeFestival, CountdownTone: "neon",
		}); err == nil {
			t.Fatal("expected invalid tone error")
		}
	})

	t.Run("non festival countdown ignores tone", func(t *testing.T) {
		row, err := normalizeEvent(EventInput{
			Title: "交周报", Kind: "todo", EventDate: "2026-11-20",
			Countdown: true, CountdownType: CountdownTypeTodo, CountdownTone: "red",
		})
		if err != nil {
			t.Fatal(err)
		}
		if row.CountdownTone != "" {
			t.Fatalf("non-festival tone = %q", row.CountdownTone)
		}
	})

	t.Run("unknown countdown type is rejected", func(t *testing.T) {
		if _, err := normalizeEvent(EventInput{
			Title: "交周报", Kind: "todo", EventDate: "2026-11-20",
			Countdown: true, CountdownType: "urgent",
		}); err == nil {
			t.Fatal("expected invalid countdown type error")
		}
	})

	t.Run("repeating event cannot show countdown", func(t *testing.T) {
		repeat := true
		if _, err := normalizeEvent(EventInput{
			Title: "每年提醒", Kind: "event", Calendar: "gregorian",
			Month: 11, Day: 20, RepeatYearly: &repeat, Countdown: true,
			CountdownType: CountdownTypeReminder,
		}); err == nil {
			t.Fatal("expected error for repeating countdown")
		}
	})
}
