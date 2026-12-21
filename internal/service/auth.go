package service

import (
	"errors"
	"time"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// AuthService 负责登录和解析当前用户。
type AuthService struct {
	db     *gorm.DB
	secret []byte
	ttl    time.Duration
}

func NewAuthService(db *gorm.DB, cfg *config.Config) *AuthService {
	return &AuthService{
		db:     db,
		secret: []byte(cfg.JWTSecret),
		ttl:    time.Duration(cfg.JWTExpireHours) * time.Hour,
	}
}

// 用户不存在与密码错误返回同一错误，避免通过报错探测账号。
func (s *AuthService) Login(username, password string, client SessionClient) (model.LoginResult, error) {
	var user model.User
	err := s.db.Where("username = ?", username).First(&user).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return model.LoginResult{}, ErrInvalidCredentials
	}
	if err != nil {
		return model.LoginResult{}, err
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		return model.LoginResult{}, ErrInvalidCredentials
	}

	_ = s.db.Where("expires_at < ? OR revoked_at < ?", time.Now().Add(-30*24*time.Hour), time.Now().Add(-30*24*time.Hour)).
		Delete(&model.UserSession{}).Error
	return s.issueSession(s.db, user, client)
}

// 按 token 里的 id 回查库，用户被删后旧 token 立即失效。
func (s *AuthService) CurrentUser(id uint) (model.UserDTO, error) {
	var user model.User
	err := s.db.First(&user, id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return model.UserDTO{}, ErrNotFound
	}
	if err != nil {
		return model.UserDTO{}, err
	}
	return toUserDTO(user), nil
}

func toUserDTO(user model.User) model.UserDTO {
	return model.UserDTO{
		ID:          user.ID,
		Username:    user.Username,
		DisplayName: user.DisplayName,
		Icon:        user.Icon,
		Role:        user.Role,
		CreatedAt:   user.CreatedAt,
	}
}

type TokenClaims struct {
	UserID       uint   `json:"uid"`
	SessionID    uint   `json:"sid"`
	Username     string `json:"username"`
	TokenVersion uint   `json:"ver"`
	jwt.RegisteredClaims
}

func (s *AuthService) Secret() []byte {
	return s.secret
}

func signToken(secret []byte, ttl time.Duration, user model.User, sessionID uint) (string, error) {
	now := time.Now()
	claims := TokenClaims{
		UserID:       user.ID,
		SessionID:    sessionID,
		Username:     user.Username,
		TokenVersion: user.TokenVersion,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   user.Username,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(ttl)),
		},
	}
	// HS256 对称签名：签发和校验共用密钥，密钥只从环境变量读取。
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString(secret)
}

func ParseToken(secret []byte, raw string) (TokenClaims, error) {
	claims := &TokenClaims{}
	token, err := jwt.ParseWithClaims(raw, claims, func(t *jwt.Token) (any, error) {
		// 只接受签发时使用的 HS256，防止 alg 头被篡改。
		if t.Method != jwt.SigningMethodHS256 {
			return nil, errors.New("签名算法不对")
		}
		return secret, nil
	})
	if err != nil {
		return TokenClaims{}, err
	}
	if token == nil || !token.Valid {
		return TokenClaims{}, errors.New("token 无效")
	}
	return *claims, nil
}
