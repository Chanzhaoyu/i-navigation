package service

import "errors"

// 哨兵错误（sentinel error）。
//
// Node 里遇到业务失败通常 throw new HttpError(401, "用户名或密码错误")，
// 上层 try/catch 再按 status 或 instanceof 分支。
// Go 没有异常。可预期的失败用返回值：func Login(...) (Result, error)。
// 调用方必须处理 error，编译器会盯着你（至少会盯着「你没使用这个返回值」）。
//
// errors.New 得到一个全局唯一的 error 值。判断时用 errors.Is(err, ErrNotFound)，
// 不要写 err.Error() == "记录不存在"。Is 还能穿透 fmt.Errorf("查询: %w", err) 这种包装。
var (
	ErrInvalidCredentials = errors.New("用户名或密码错误")
	ErrNotFound           = errors.New("记录不存在")
	ErrBadRequest         = errors.New("请求参数不合法")
	ErrInvalidURL         = errors.New("链接需要以 http:// 或 https:// 开头")
	ErrCategoryMissing    = errors.New("分类不存在")
	ErrCategoryNotEmpty   = errors.New("分类里还有其他用户的个人链接，请先移动这些链接")
	ErrForbidden          = errors.New("没有权限修改这条公开数据")
	ErrConflict           = errors.New("用户名已存在")
	ErrRegistrationClosed = errors.New("已经关闭注册")
	ErrBuiltinFeed        = errors.New("内置节假日订阅不能删除")
	ErrAdminProtected     = errors.New("超级管理员账号不能在这里删除")
	ErrUnsafeFeedURL      = errors.New("订阅地址不能指向本机或内网")
	ErrSessionInvalid     = errors.New("登录状态已失效，请重新登录")
)
