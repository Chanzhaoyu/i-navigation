package service

import (
	"errors"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// CalendarService 管用户和公开日程。节假日缓存不在这张表里，见 FeedService。
type CalendarService struct {
	db *gorm.DB
}

func NewCalendarService(db *gorm.DB) *CalendarService {
	return &CalendarService{db: db}
}

const (
	CountdownTypeFestival = "festival"
	CountdownTypeTodo     = "todo"
	CountdownTypeReminder = "reminder"
)

func validCountdownType(value string) bool {
	return value == CountdownTypeFestival || value == CountdownTypeTodo || value == CountdownTypeReminder
}

func validCountdownTone(value string) bool {
	switch value {
	case "gold", "red", "green", "blue", "rose", "amber":
		return true
	default:
		return false
	}
}

type EventInput struct {
	Title               string
	Notes               string
	Kind                string
	AllDay              *bool
	EventDate           string
	StartTime           string
	EndTime             string
	RepeatYearly        *bool
	Countdown           bool
	CountdownType       string
	CountdownTone       string
	RemindBeforeMinutes int
	ReminderMinutes     []int
	Calendar            string
	Month               int
	Day                 int
	OwnerID             *uint
}

func (s *CalendarService) List(viewerID *uint) ([]model.CalendarEvent, error) {
	q := s.db.Order("event_date asc, id asc")
	if viewerID == nil {
		q = q.Where("owner_id IS NULL")
	} else {
		q = q.Where("owner_id IS NULL OR owner_id = ?", *viewerID)
	}
	var rows []model.CalendarEvent
	if err := q.Find(&rows).Error; err != nil {
		return nil, err
	}
	if rows == nil {
		rows = []model.CalendarEvent{}
	}
	fillEventReminderMinutes(rows)
	return rows, nil
}

func (s *CalendarService) ListManaged(ownerID *uint) ([]model.CalendarEvent, error) {
	q := s.db.Order("id desc")
	if ownerID == nil {
		q = q.Where("owner_id IS NULL")
	} else {
		q = q.Where("owner_id = ?", *ownerID)
	}
	var rows []model.CalendarEvent
	if err := q.Find(&rows).Error; err != nil {
		return nil, err
	}
	if rows == nil {
		rows = []model.CalendarEvent{}
	}
	fillEventReminderMinutes(rows)
	return rows, nil
}

func (s *CalendarService) Create(in EventInput) (model.CalendarEvent, error) {
	row, err := normalizeEvent(in)
	if err != nil {
		return model.CalendarEvent{}, err
	}
	if err := s.db.Create(&row).Error; err != nil {
		return model.CalendarEvent{}, err
	}
	return row, nil
}

func (s *CalendarService) Update(id uint, ownerID *uint, in EventInput) (model.CalendarEvent, error) {
	current, err := s.load(id, ownerID)
	if err != nil {
		return model.CalendarEvent{}, err
	}
	in.OwnerID = current.OwnerID
	row, err := normalizeEvent(in)
	if err != nil {
		return model.CalendarEvent{}, err
	}
	row.ID = current.ID
	row.CreatedAt = current.CreatedAt
	if err := s.db.Save(&row).Error; err != nil {
		return model.CalendarEvent{}, err
	}
	if err := s.db.Where("event_id = ?", row.ID).Delete(&model.EventDismissal{}).Error; err != nil {
		return model.CalendarEvent{}, err
	}
	return row, nil
}

func (s *CalendarService) Delete(id uint, ownerID *uint) error {
	row, err := s.load(id, ownerID)
	if err != nil {
		return err
	}
	if err := s.db.Where("event_id = ?", row.ID).Delete(&model.EventDismissal{}).Error; err != nil {
		return err
	}
	return s.db.Delete(&row).Error
}

// Dismiss 只把这个事件从该用户的首页关掉。公开事件和本人事件都可以关闭。
func (s *CalendarService) Dismiss(userID, eventID uint) error {
	var event model.CalendarEvent
	err := s.db.First(&event, eventID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if event.OwnerID != nil && *event.OwnerID != userID {
		return ErrNotFound
	}
	if !event.Countdown {
		return ErrBadRequest
	}
	row := model.EventDismissal{UserID: userID, EventID: eventID, DismissedAt: time.Now()}
	return s.db.Clauses(clause.OnConflict{DoNothing: true}).Create(&row).Error
}

func (s *CalendarService) Undismiss(userID, eventID uint) error {
	return s.db.Where("user_id = ? AND event_id = ?", userID, eventID).
		Delete(&model.EventDismissal{}).Error
}

func (s *CalendarService) DismissedIDs(userID uint) (map[uint]bool, error) {
	var ids []uint
	if err := s.db.Model(&model.EventDismissal{}).Where("user_id = ?", userID).Pluck("event_id", &ids).Error; err != nil {
		return nil, err
	}
	out := make(map[uint]bool, len(ids))
	for _, id := range ids {
		out[id] = true
	}
	return out, nil
}

func (s *CalendarService) load(id uint, ownerID *uint) (model.CalendarEvent, error) {
	var row model.CalendarEvent
	err := s.db.First(&row, id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return model.CalendarEvent{}, ErrNotFound
	}
	if err != nil {
		return model.CalendarEvent{}, err
	}
	if row.OwnerID == nil {
		if ownerID != nil {
			return model.CalendarEvent{}, ErrForbidden
		}
		return row, nil
	}
	if ownerID == nil || *row.OwnerID != *ownerID {
		return model.CalendarEvent{}, ErrNotFound
	}
	return row, nil
}

func normalizeEvent(in EventInput) (model.CalendarEvent, error) {
	title, err := cleanName(in.Title, 128)
	if err != nil {
		return model.CalendarEvent{}, err
	}
	kind := in.Kind
	if kind != "birthday" && kind != "todo" && kind != "event" {
		return model.CalendarEvent{}, ErrBadRequest
	}
	calendar := in.Calendar
	if calendar == "" {
		calendar = "gregorian"
	}
	if calendar != "gregorian" && calendar != "lunar" {
		return model.CalendarEvent{}, ErrBadRequest
	}
	notes := strings.TrimSpace(in.Notes)
	if utf8.RuneCountInString(notes) > 512 {
		return model.CalendarEvent{}, ErrBadRequest
	}
	allDay := true
	if in.AllDay != nil {
		allDay = *in.AllDay
	}
	repeat := false
	if in.RepeatYearly != nil {
		repeat = *in.RepeatYearly
	}
	if kind == "birthday" {
		repeat = true
	}
	if calendar == "lunar" {
		repeat = true
	}
	if !repeat && in.EventDate == "" {
		return model.CalendarEvent{}, ErrBadRequest
	}
	if in.Countdown && (repeat || in.EventDate == "") {
		return model.CalendarEvent{}, ErrBadRequest
	}
	countdownType := ""
	countdownTone := ""
	if in.Countdown {
		countdownType = strings.TrimSpace(in.CountdownType)
		if countdownType == "" {
			// 兼容未带类型的旧客户端：待办默认 todo，其余默认 reminder。
			if kind == "todo" {
				countdownType = CountdownTypeTodo
			} else {
				countdownType = CountdownTypeReminder
			}
		}
		if !validCountdownType(countdownType) {
			return model.CalendarEvent{}, ErrBadRequest
		}
		if countdownType == CountdownTypeFestival {
			countdownTone = strings.TrimSpace(in.CountdownTone)
			if countdownTone == "" {
				countdownTone = "gold"
			}
			if !validCountdownTone(countdownTone) {
				return model.CalendarEvent{}, ErrBadRequest
			}
		}
	}
	reminders := []int{}
	if in.Countdown && countdownType != CountdownTypeFestival {
		reminders, err = normalizeReminderMinutes(in.ReminderMinutes, in.RemindBeforeMinutes, true)
		if err != nil {
			return model.CalendarEvent{}, err
		}
	}
	remindBefore := 0
	if len(reminders) > 0 {
		remindBefore = reminders[0]
	}
	if in.EventDate != "" {
		if _, err := time.Parse("2006-01-02", in.EventDate); err != nil {
			return model.CalendarEvent{}, ErrBadRequest
		}
	}
	if in.StartTime != "" && !validClock(in.StartTime) || in.EndTime != "" && !validClock(in.EndTime) {
		return model.CalendarEvent{}, ErrBadRequest
	}
	month, day := in.Month, in.Day
	if repeat {
		maxDay := daysInMonth(month)
		if calendar == "lunar" {
			maxDay = 30
		}
		if month < 1 || month > 12 || day < 1 || day > maxDay {
			return model.CalendarEvent{}, ErrBadRequest
		}
	}
	eventDate := in.EventDate
	if repeat {
		eventDate = ""
	}
	return model.CalendarEvent{
		OwnerID:             in.OwnerID,
		Title:               title,
		Notes:               notes,
		Kind:                kind,
		AllDay:              allDay,
		EventDate:           eventDate,
		StartTime:           in.StartTime,
		EndTime:             in.EndTime,
		RepeatYearly:        repeat,
		Countdown:           in.Countdown,
		CountdownType:       countdownType,
		CountdownTone:       countdownTone,
		RemindBeforeMinutes: remindBefore,
		ReminderMinutes:     reminders,
		Calendar:            calendar,
		Month:               month,
		Day:                 day,
	}, nil
}

func normalizeReminderMinutes(values []int, legacy int, countdown bool) ([]int, error) {
	if !countdown {
		return []int{}, nil
	}
	levels := append([]int(nil), values...)
	if len(levels) == 0 && legacy > 0 {
		levels = append(levels, legacy)
	}
	if len(levels) == 0 {
		levels = append(levels, 1440)
	}
	if len(levels) > 6 {
		return nil, ErrBadRequest
	}
	seen := map[int]bool{}
	cleaned := make([]int, 0, len(levels))
	for _, minutes := range levels {
		if minutes < 0 || minutes > 30*24*60 {
			return nil, ErrBadRequest
		}
		if seen[minutes] {
			continue
		}
		seen[minutes] = true
		cleaned = append(cleaned, minutes)
	}
	sort.Sort(sort.Reverse(sort.IntSlice(cleaned)))
	return cleaned, nil
}

func fillEventReminderMinutes(rows []model.CalendarEvent) {
	for i := range rows {
		if !rows[i].Countdown || rows[i].CountdownType == CountdownTypeFestival || len(rows[i].ReminderMinutes) > 0 {
			continue
		}
		minutes := rows[i].RemindBeforeMinutes
		if minutes <= 0 {
			minutes = 1440
		}
		rows[i].ReminderMinutes = []int{minutes}
	}
}

func daysInMonth(month int) int {
	switch month {
	case 2:
		return 29
	case 4, 6, 9, 11:
		return 30
	default:
		return 31
	}
}

func validClock(value string) bool {
	if len(value) != 5 || value[2] != ':' {
		return false
	}
	for _, i := range []int{0, 1, 3, 4} {
		if value[i] < '0' || value[i] > '9' {
			return false
		}
	}
	hour, err1 := strconv.Atoi(value[:2])
	minute, err2 := strconv.Atoi(value[3:])
	return err1 == nil && err2 == nil && hour >= 0 && hour < 24 && minute >= 0 && minute < 60
}
