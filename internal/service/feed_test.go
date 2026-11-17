package service

import "testing"

func TestParseHolidayJSON(t *testing.T) {
	body := []byte(`{"year":2026,"days":[{"name":"元旦","date":"2026-01-01","isOffDay":true},{"name":"元旦","date":"2026-01-04","isOffDay":false}]}`)
	items, err := parseHolidayJSON(body)
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 2 || items[0].Date != "2026-01-01" || items[0].IsOff == nil || !*items[0].IsOff {
		t.Fatalf("%#v", items)
	}
	if items[1].IsOff == nil || *items[1].IsOff {
		t.Fatal("调休上班应是 isOff=false")
	}
}

func TestParseICS(t *testing.T) {
	text := "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261001\r\nSUMMARY:国庆\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n"
	items, err := parseICS(text)
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 1 || items[0].Date != "2026-10-01" || items[0].Title != "国庆" {
		t.Fatalf("%#v", items)
	}
}
