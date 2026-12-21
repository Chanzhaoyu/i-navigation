# 多阶段构建。
# 1. Node 只负责把 React 打成 web/dist
# 2. Go 把 web/dist 嵌进二进制（-tags embeddist）
# 3. 运行镜像里没有 Node，也没有 Go 工具链，只留一个进程
#
# 构建：docker build -t navigation .
# 运行：docker run --rm -p 3333:3333 -v nav-data:/data -e JWT_SECRET=请换成随机串 -e ADMIN_PASSWORD=请换成你的密码 navigation
#
# 前后端分离时只要 API 镜像（页面由 nginx 托管 web/dist）：
#   docker build --build-arg EMBED_WEB=false -t navigation-api .

FROM node:22-bookworm-slim AS web
WORKDIR /src/web
RUN corepack enable
COPY web/package.json web/pnpm-lock.yaml web/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY web/ ./
# vite 的 outDir 是 dist，产物落在 /src/web/dist（仓库里被 git 忽略）
RUN pnpm build

FROM golang:1.27.4-bookworm AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web /src/web/dist ./internal/static/dist
# EMBED_WEB=false 时编译成纯 API 二进制，NoRoute 由 static.NoFrontend 处理。
ARG EMBED_WEB=true
ENV CGO_ENABLED=0
RUN if [ "$EMBED_WEB" = "true" ]; then \
      go build -tags embeddist -trimpath -ldflags="-s -w" -o /out/navigation ./cmd/server; \
    else \
      go build -trimpath -ldflags="-s -w" -o /out/navigation ./cmd/server; \
    fi

FROM debian:bookworm-slim AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates ffmpeg gifsicle \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 65532 --home /data --shell /usr/sbin/nologin nav \
    && mkdir -p /data \
    && chown nav:nav /data
WORKDIR /app
COPY --from=build /out/navigation /app/navigation
COPY THIRD_PARTY_NOTICES.md /app/THIRD_PARTY_NOTICES.md
USER nav
ENV APP_PORT=3333 \
    APP_ENV=production \
    DATABASE_PATH=/data/nav.db \
    GIN_MODE=release
EXPOSE 3333
VOLUME ["/data"]
ENTRYPOINT ["/app/navigation"]
