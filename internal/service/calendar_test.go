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
}
