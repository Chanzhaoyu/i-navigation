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
// 小写开头的字段别的包看不到，相当于把 db 设成 class 的 private 成员。
type AuthService struct {
	db     *gorm.DB
	secret []byte
	ttl    time.Duration
}

// NewAuthService 是构造函数。Go 没有 new 关键字，社区约定用 NewXxx 返回指针。
// 指针接收者（func (s *AuthService)）表示方法作用在原对象上，类似 JS 里 this 指向同一个实例。
// 值接收者则会复制一份。结构体里有指针字段时，几乎总是用指针接收者，避免两套方法集。
func NewAuthService(db *gorm.DB, cfg *config.Config) *AuthService {
	return &AuthService{
		db:     db,
		secret: []byte(cfg.JWTSecret),
		ttl:    time.Duration(cfg.JWTExpireHours) * time.Hour,
	}
}

// Login 校验用户名密码，成功就签发 JWT。
// 用户不存在和密码错误返回同一个哨兵错误，避免别人靠报错探测账号。
func (s *AuthService) Login(username, password string, client SessionClient) (model.LoginResult, error) {
	var user model.User
	err := s.db.Where("username = ?", username).First(&user).Error
	// First 的第一个参数是指针：GORM 要把查到的行写进这块内存。
	// 对比 JS 的 const user = await prisma.user.findFirst(...)，这里没有返回新对象，而是「填进你给的变量」。
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return model.LoginResult{}, ErrInvalidCredentials
	}
	if err != nil {
		return model.LoginResult{}, err
	}

	// bcrypt.CompareHashAndPassword 等价于 bcryptjs 的 compare。
	// 哈希里已经包含盐，所以数据库只存一列 password_hash。
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		return model.LoginResult{}, ErrInvalidCredentials
	}

	_ = s.db.Where("expires_at < ? OR revoked_at < ?", time.Now().Add(-30*24*time.Hour), time.Now().Add(-30*24*time.Hour)).
		Delete(&model.UserSession{}).Error
	return s.issueSession(s.db, user, client)
}

// CurrentUser 按 token 里的用户 id 再查一次库。
// 这样管理员被删掉之后，旧 token 不能继续用。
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

// TokenClaims 是塞进 JWT 的自定义字段加标准字段（exp、iat）。
// 嵌入（embedding）jwt.RegisteredClaims 不是继承。字段会被「提升」，
// JSON 和 jwt 库能直接看到 ExpiresAt，像混入了一个 mixin。
type TokenClaims struct {
	UserID       uint   `json:"uid"`
	SessionID    uint   `json:"sid"`
	Username     string `json:"username"`
	TokenVersion uint   `json:"ver"`
	jwt.RegisteredClaims
}

// Secret 给中间件校验 token。字段本身是小写的，包外不能直接读。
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
	// HS256 是对称签名：签发和校验用同一把密钥。个人站够用。
	// 密钥来自环境变量，不要写进代码仓库。
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString(secret)
}

// ParseToken 校验签名和过期时间。middleware 和测试都会用它。
func ParseToken(secret []byte, raw string) (TokenClaims, error) {
	claims := &TokenClaims{}
	token, err := jwt.ParseWithClaims(raw, claims, func(t *jwt.Token) (any, error) {
		// 防止有人把 alg 头改成 none 或其他算法。只接受我们签发时用的 HS256。
		if t.Method != jwt.SigningMethodHS256 {
			return nil, errors.New("签名算法不对")
		}
		return secret, nil
	})
	if err != nil || !token.Valid {
		return TokenClaims{}, err
	}
	return *claims, nil
}
