# 常用命令。在仓库根目录执行，不需要 cd 进子目录。
#
#   make          不带参数：方向键选命令，回车执行
#   make dev      同时启动 Go API（air 热重载）和 Vite
#   make dev-api  只启动带热重载的 API
#   make build    构建前端并编译出带页面的二进制 bin/navigation
#   make build-windows  交叉编译出 Windows 可执行文件 bin/navigation.exe
#   make package  生成带 ffmpeg 的 Linux 发布包
#   make package-windows  生成带 ffmpeg.exe 的 Windows 发布包
#   make run      构建后直接运行
#   make test     跑 Go 测试（登录、CRUD、排序、级联删除）

GO ?= go
PNPM ?= pnpm
BIN := bin/navigation
WINDOWS_BIN := bin/navigation.exe
# Windows 目标架构：amd64（默认）或 arm64。
WIN_ARCH ?= amd64
PACKAGE_OS ?= linux
PACKAGE_ARCH ?= amd64
PACKAGE_VERSION ?=

# go:embed 的目录。整个在 .gitignore 里，只由 make build 写入。
DIST := internal/static/dist

.PHONY: menu dev dev-api dev-web build build-web build-windows embed-web package package-linux package-windows run test test-web vet lint fmt fmt-check check tidy swagger docker

# 不带参数运行 make 时进入菜单，方向键选择后执行对应目标。
.DEFAULT_GOAL := menu

menu:
	@./scripts/menu.sh

dev:
	@echo "API  http://127.0.0.1:3333  （air：改 .go 会自动重启，改 web/ 不会）"
	@echo "页面 http://127.0.0.1:4317"
	@echo "Ctrl+C 会把两边一起停掉"
	@trap 'kill 0' INT TERM EXIT; \
		$(MAKE) dev-api & \
		$(PNPM) --dir web dev & \
		wait

# 用 air 跑后端。没安装时打印安装方法，而不是报一串 command not found。
dev-api:
	@set -e; \
	if command -v air >/dev/null 2>&1; then \
		AIR=$$(command -v air); \
	elif [ -x "$$HOME/go/bin/air" ]; then \
		AIR="$$HOME/go/bin/air"; \
	else \
		echo "没有找到 air（github.com/air-verse/air）。"; \
		echo "Go 没有内置热重载。air 相当于 Node 的 nodemon：.go 一改就重新编译并重启。"; \
		echo ""; \
		echo "安装："; \
		echo "  go install github.com/air-verse/air@latest"; \
		echo ""; \
		echo "二进制在 ~/go/bin。如果接着提示 command not found，把下面这行写进 ~/.zshrc，再开一个终端："; \
		echo '  export PATH="$$PATH:$$HOME/go/bin"'; \
		exit 1; \
	fi; \
	echo "使用 $$AIR"; \
	exec "$$AIR"

dev-web:
	$(PNPM) --dir web dev

tidy:
	$(GO) mod tidy

# 注解改了之后重新生成 docs/。普通 go build 会把 /swagger 编进去。
swagger:
	swag init -g cmd/server/main.go -o docs --parseInternal

test:
	$(GO) test ./...

test-web:
	$(PNPM) --dir web test

vet:
	$(GO) vet ./...

lint:
	$(PNPM) --dir web lint

fmt:
	$(GO) fmt ./...

fmt-check:
	@files="$$(gofmt -l cmd internal docs)"; \
	if [ -n "$$files" ]; then \
		echo "以下文件未通过 gofmt，请运行 make fmt：" >&2; \
		echo "$$files" >&2; \
		exit 1; \
	fi

check: fmt-check vet test lint test-web
	$(PNPM) --dir web build
	CGO_ENABLED=0 $(GO) build -o tmp/server ./cmd/server

# 前端只写 web/dist（git 忽略），不会覆盖仓库里跟踪的任何文件。
build-web:
	$(PNPM) --dir web install --frozen-lockfile
	$(PNPM) --dir web build

# 把 web/dist 拷进 go:embed 目录。分离部署时不需要这一步，nginx 直接托管 web/dist。
embed-web: build-web
	rm -rf $(DIST)
	mkdir -p $(DIST)
	cp -R web/dist/. $(DIST)/

# -tags embeddist 才会把页面打进二进制。不加 tag 就是纯 API，页面交给 Vite 或 nginx。
build: embed-web
	CGO_ENABLED=0 $(GO) build -tags embeddist -trimpath -ldflags="-s -w" -o $(BIN) ./cmd/server

# 交叉编译 Windows。CGO_ENABLED=0 才能从 macOS/Linux 直接产出 .exe。
# 依赖 embed-web（rm/cp），所以要在 macOS、Linux 或 WSL/Git Bash 里执行 make。
build-windows: embed-web
	CGO_ENABLED=0 GOOS=windows GOARCH=$(WIN_ARCH) $(GO) build -tags embeddist -trimpath -ldflags="-s -w" -o $(WINDOWS_BIN) ./cmd/server

run: build
	./$(BIN)

docker:
	docker build -t navigation:local .

# 发布包会同时放入 navigation 和同目录 ffmpeg；Windows 发布包额外附带同目录 gifsicle.exe。
# 默认从 FFmpeg-Builds 下载对应平台的 GPL 构建并校验 SHA256；也可以指定 FFMPEG_BIN。
# Windows 的 gifsicle.exe 默认下载 eternallybored.org 的 1.97 构建并校验 SHA256；
# 也可以指定 GIFSICLE_BIN / GIFSICLE_URL / GIFSICLE_SHA256。
package: package-linux

package-linux:
	TARGET_OS=$(PACKAGE_OS) TARGET_ARCH=$(PACKAGE_ARCH) PACKAGE_VERSION="$(PACKAGE_VERSION)" ./scripts/package.sh

package-windows:
	TARGET_OS=windows TARGET_ARCH=$(WIN_ARCH) PACKAGE_VERSION="$(PACKAGE_VERSION)" ./scripts/package.sh
