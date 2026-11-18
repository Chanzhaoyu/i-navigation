//go:build embeddist

package static

import (
	"embed"
	"io/fs"
)

// all:dist 包含 dist 下所有文件，包括 . 或 _ 开头的。
// dist 由 make build 从 web/dist 拷入且被 git 忽略，所以只有构建产物已存在时才能用这个 tag，
// 否则 go:embed 直接编译失败。
//
//go:embed all:dist
var distFS embed.FS

// Dist 去掉 embed 自带的 dist/ 前缀，让 index.html 位于文件系统根上。
func Dist() (fs.FS, error) {
	return fs.Sub(distFS, "dist")
}
