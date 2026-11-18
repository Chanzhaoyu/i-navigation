//go:build !embeddist

package static

import "io/fs"

// Dist 在默认构建里没有前端产物：开发时页面归 Vite，分离部署时归 nginx。
// 调用方拿到 ErrNotEmbedded 后改用 NoFrontend。
func Dist() (fs.FS, error) {
	return nil, ErrNotEmbedded
}
