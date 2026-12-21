package service

import (
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"gorm.io/gorm"
)

type SessionClient struct {
	UserAgent string
	IP        string
}

func cleanSessionClient(client SessionClient) SessionClient {
	client.UserAgent = strings.TrimSpace(client.UserAgent)
	client.IP = strings.TrimSpace(client.IP)
	if client.UserAgent == "" {
		client.UserAgent = "未知设备"
	}
	client.UserAgent = clipUTF8(client.UserAgent, 512)
	client.IP = clipUTF8(client.IP, 64)
	return client
}

func clipUTF8(value string, max int) string {
	if len(value) <= max {
		return value
	}
	for max > 0 && !utf8.RuneStart(value[max]) {
		max--
	}
	return value[:max]
}

func (s *AuthService) createSession(db *gorm.DB, userID uint, client SessionClient) (model.UserSession, error) {
	client = cleanSessionClient(client)
	now := time.Now()
	row := model.UserSession{
		UserID: userID, UserAgent: client.UserAgent, IP: client.IP,
		LastSeenAt: now, ExpiresAt: now.Add(s.ttl),
	}
	if err := db.Select("UserID", "UserAgent", "IP", "LastSeenAt", "ExpiresAt").Create(&row).Error; err != nil {
		return model.UserSession{}, err
	}
	return row, nil
}

func (s *AuthService) issueSession(db *gorm.DB, user model.User, client SessionClient) (model.LoginResult, error) {
	session, err := s.createSession(db, user.ID, client)
	if err != nil {
		return model.LoginResult{}, err
	}
	token, err := signToken(s.secret, s.ttl, user, session.ID)
	if err != nil {
		return model.LoginResult{}, err
	}
	return model.LoginResult{Token: token, User: toUserDTO(user)}, nil
}

func (s *AuthService) ValidateSession(sessionID, userID uint) error {
	if sessionID == 0 {
		return ErrSessionInvalid
	}
	var row model.UserSession
	err := s.db.
		Where("id = ? AND user_id = ? AND revoked_at IS NULL AND expires_at > ?", sessionID, userID, time.Now()).
		First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ErrSessionInvalid
	}
	return err
}

func (s *AuthService) TouchSession(sessionID uint) {
	if sessionID == 0 {
		return
	}
	now := time.Now()
	_ = s.db.Model(&model.UserSession{}).
		Where("id = ? AND revoked_at IS NULL AND last_seen_at < ?", sessionID, now.Add(-time.Minute)).
		UpdateColumn("last_seen_at", now).Error
}

func (s *AuthService) ListSessions(userID, currentID uint) ([]model.SessionDTO, error) {
	var rows []model.UserSession
	if err := s.db.
		Where("user_id = ? AND revoked_at IS NULL AND expires_at > ?", userID, time.Now()).
		Order("last_seen_at desc, id desc").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]model.SessionDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, model.SessionDTO{
			ID: row.ID, UserAgent: row.UserAgent, IP: row.IP,
			CreatedAt: row.CreatedAt, LastSeenAt: row.LastSeenAt,
			ExpiresAt: row.ExpiresAt, Current: row.ID == currentID,
		})
	}
	return out, nil
}

func (s *AuthService) RevokeSession(userID, sessionID uint) error {
	var row model.UserSession
	err := s.db.Where("id = ? AND user_id = ?", sessionID, userID).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if row.RevokedAt != nil {
		return nil
	}
	now := time.Now()
	return s.db.Model(&row).Update("revoked_at", now).Error
}

func (s *AuthService) RevokeOtherSessions(userID, currentID uint) (int64, error) {
	now := time.Now()
	result := s.db.Model(&model.UserSession{}).
		Where("user_id = ? AND id <> ? AND revoked_at IS NULL", userID, currentID).
		Update("revoked_at", now)
	return result.RowsAffected, result.Error
}

func (s *AuthService) revokeAllSessions(db *gorm.DB, userID uint) error {
	return db.Model(&model.UserSession{}).
		Where("user_id = ? AND revoked_at IS NULL", userID).
		Update("revoked_at", time.Now()).Error
}
