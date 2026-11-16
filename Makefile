# 常用命令。在仓库根目录执行，不需要 cd 进子目录。
#
#   make dev      同时启动 Go API 和 Vite
#   make build    构建前端并编译出带页面的二进制 bin/navigation
#   make run      构建后直接运行
#   make test     跑 Go 测试（登录、CRUD、排序、级联删除）

GO ?= go
PNPM ?= pnpm
BIN := bin/navigation

.PHONY: dev dev-api dev-web build build-web run test vet tidy swagger docker

dev:
	@echo "API  http://127.0.0.1:8791"
	@echo "页面 http://127.0.0.1:4317"
	@echo "Ctrl+C 会把两边一起停掉"
	@trap 'kill 0' INT TERM EXIT; \
		$(GO) run ./cmd/server & \
		$(PNPM) --dir web dev & \
		wait

dev-api:
	$(GO) run ./cmd/server

dev-web:
	$(PNPM) --dir web dev

tidy:
	$(GO) mod tidy

# 注解改了之后重新生成 docs/。普通 go build 会把 /swagger 编进去。
swagger:
	swag init -g cmd/server/main.go -o docs --parseInternal

test:
	$(GO) test ./...

vet:
	$(GO) vet ./...

build-web:
	$(PNPM) --dir web install --frozen-lockfile
	$(PNPM) --dir web build

build: build-web
	CGO_ENABLED=0 $(GO) build -trimpath -ldflags="-s -w" -o $(BIN) ./cmd/server

run: build
	./$(BIN)

docker:
	docker build -t navigation:local .
