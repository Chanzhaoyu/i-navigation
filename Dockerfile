# 多阶段构建。
# 1. Node 只负责把 React 打成静态文件
# 2. Go 把静态文件嵌进二进制（go:embed）
# 3. 运行镜像里没有 Node，也没有 Go 工具链，只留一个进程
#
# 构建：docker build -t navigation .
# 运行：docker run --rm -p 8080:8080 -v nav-data:/data -e JWT_SECRET=请换成随机串 -e ADMIN_PASSWORD=请换成你的密码 navigation

FROM node:22-bookworm-slim AS web
WORKDIR /src
RUN corepack enable
COPY web/package.json web/pnpm-lock.yaml web/pnpm-workspace.yaml* ./web/
WORKDIR /src/web
RUN pnpm install --frozen-lockfile
COPY web/ ./
# vite 的 outDir 是 ../internal/static/dist，产物落在 /src/internal/static/dist
RUN pnpm build

FROM golang:1.27.4-bookworm AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web /src/internal/static/dist ./internal/static/dist
ENV CGO_ENABLED=0
RUN go build -trimpath -ldflags="-s -w" -o /out/navigation ./cmd/server

FROM debian:bookworm-slim AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 65532 --home /data --shell /usr/sbin/nologin nav \
    && mkdir -p /data \
    && chown nav:nav /data
WORKDIR /app
COPY --from=build /out/navigation /app/navigation
USER nav
ENV APP_PORT=8080 \
    APP_ENV=production \
    DATABASE_PATH=/data/nav.db \
    GIN_MODE=release
EXPOSE 8080
VOLUME ["/data"]
ENTRYPOINT ["/app/navigation"]
