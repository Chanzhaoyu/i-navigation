package service

import "errors"

// 哨兵错误。调用方用 errors.Is 判断，可穿透 fmt.Errorf("...: %w", err) 包装；
// 不要比较 err.Error() 字符串。
var (
	ErrInvalidCredentials  = errors.New("用户名或密码错误")
	ErrNotFound            = errors.New("记录不存在")
	ErrBadRequest          = errors.New("请求参数不合法")
	ErrInvalidURL          = errors.New("链接需要以 http:// 或 https:// 开头")
	ErrCategoryMissing     = errors.New("分类不存在")
	ErrCategoryNotEmpty    = errors.New("分类里还有其他用户的个人链接，请先移动这些链接")
	ErrForbidden           = errors.New("没有权限修改这条公开数据")
	ErrConflict            = errors.New("用户名已存在")
	ErrRegistrationClosed  = errors.New("已经关闭注册")
	ErrBuiltinFeed         = errors.New("内置节假日订阅不能删除")
	ErrAdminProtected      = errors.New("超级管理员账号不能在这里删除")
	ErrUnsafeFeedURL       = errors.New("订阅地址不能指向本机或内网")
	ErrSessionInvalid      = errors.New("登录状态已失效，请重新登录")
	ErrCompressUnavailable = errors.New("视频压缩需要服务器安装 FFmpeg")
	ErrCompressBusy        = errors.New("视频压缩任务已满，请稍后再试")
	ErrGIFInvalid          = errors.New("文件不是有效的 GIF")
	ErrGIFTooLarge         = errors.New("GIF 文件过大")
	ErrGIFUnavailable      = errors.New("GIF 压缩需要服务器安装 gifsicle")
	ErrGIFBusy             = errors.New("GIF 压缩任务已满，请稍后再试")
	ErrGIFTimeout          = errors.New("GIF 压缩超时，请稍后重试")
)
