package service

import "testing"

func TestNormalizeWidgetPreferences(t *testing.T) {
	lat, lon := 31.23, 121.47
	prefs, err := normalizeWidgetPreferences(WidgetPreferences{Items: []WidgetPreference{
		{Type: WidgetWeather, Enabled: true, Settings: WidgetSettings{
			Location: "上海", Latitude: &lat, Longitude: &lon,
		}},
		{Type: WidgetTodo, Enabled: true},
	}})
	if err != nil {
		t.Fatal(err)
	}
	if len(prefs.Items) != 5 || prefs.Items[0].Type != WidgetWeather || prefs.Items[1].Type != WidgetTodo {
		t.Fatalf("unexpected widget order: %#v", prefs.Items)
	}
	if prefs.Items[2].Enabled {
		t.Fatal("missing widget types should be disabled by default")
	}
}

func TestWidgetPreferenceValidation(t *testing.T) {
	cases := []WidgetPreferences{
		{Items: []WidgetPreference{{Type: "unknown"}}},
		{Items: []WidgetPreference{{Type: WidgetTodo}, {Type: WidgetTodo}}},
		{Items: []WidgetPreference{{Type: WidgetWeather, Enabled: true}}},
		{Items: []WidgetPreference{{Type: WidgetRSS, Enabled: true}}},
	}
	for index, prefs := range cases {
		if _, err := normalizeWidgetPreferences(prefs); err == nil {
			t.Fatalf("case %d should be rejected", index)
		}
	}
}

func TestParseRSSAndAtom(t *testing.T) {
	rss, err := parseRSSFeed([]byte(`<?xml version="1.0"?>
<rss version="2.0"><channel><title>Example RSS</title>
<item><title>第一条</title><link>https://example.com/1</link><pubDate>Mon, 16 Nov 2026 08:00:00 +0800</pubDate></item>
</channel></rss>`))
	if err != nil {
		t.Fatal(err)
	}
	if rss.Title != "Example RSS" || len(rss.Items) != 1 || rss.Items[0].URL != "https://example.com/1" {
		t.Fatalf("unexpected RSS: %#v", rss)
	}

	atom, err := parseRSSFeed([]byte(`<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>Example Atom</title>
<entry><title>Atom 条目</title><link href="https://example.org/a"/><updated>2026-11-16T08:00:00Z</updated></entry>
</feed>`))
	if err != nil {
		t.Fatal(err)
	}
	if atom.Title != "Example Atom" || len(atom.Items) != 1 || atom.Items[0].URL != "https://example.org/a" {
		t.Fatalf("unexpected Atom: %#v", atom)
	}

	_, err = parseRSSFeed([]byte(`<rss><channel><title>Bad</title>
<item><title>JS</title><link>javascript:alert(1)</link></item></channel></rss>`))
	if err == nil {
		t.Fatal("unsafe RSS link should not be accepted")
	}
}

func TestWeatherCondition(t *testing.T) {
	if wttrCondition("113") != "晴" || wttrCondition("302") != "雨" || wttrCondition("389") != "雷雨" {
		t.Fatal("unexpected weather labels")
	}
}
