# 常用命令。在仓库根目录执行，不需要 cd 进子目录。
#
#   make dev      同时启动 Go API（air 热重载）和 Vite
#   make dev-api  只启动带热重载的 API
#   make build    构建前端并编译出带页面的二进制 bin/navigation
#   make run      构建后直接运行
#   make test     跑 Go 测试（登录、CRUD、排序、级联删除）

GO ?= go
PNPM ?= pnpm
BIN := bin/navigation

.PHONY: dev dev-api dev-web build build-web run test test-web vet lint tidy swagger docker

dev:
	@echo "API  http://127.0.0.1:8791  （air：改 .go 会自动重启，改 web/ 不会）"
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

build-web:
	$(PNPM) --dir web install --frozen-lockfile
	$(PNPM) --dir web build

build: build-web
	CGO_ENABLED=0 $(GO) build -trimpath -ldflags="-s -w" -o $(BIN) ./cmd/server

run: build
	./$(BIN)

docker:
	docker build -t navigation:local .
