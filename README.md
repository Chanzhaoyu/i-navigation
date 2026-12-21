# 拾贰 · isee-navigation

一个自托管的个人书签导航与工作台：把常用链接、日历日程、随手小工具、更新日志和主题外观收进同一个入口。Go 后端 + React 前端，数据保存在本地 SQLite，前端可直接嵌进单个二进制部署。

[![CI](https://github.com/Chanzhaoyu/i-navigation/actions/workflows/ci.yml/badge.svg)](https://github.com/Chanzhaoyu/i-navigation/actions/workflows/ci.yml)

![工作台](docs/screenshots/home.png)

## 功能

- **工作台**
  - 分类目录、快捷标签、收藏、最近访问；`⌘K` / `Ctrl K` 全局搜索
  - 卡片 / 列表视图；按环境（正式、测试、开发、预发及自定义标签）筛选，按名称、最近访问、访问频率排序
  - 链接卡片支持 favicon、自定义图标或文字图标，公开备注与仅自己可见的私人备注
  - 同名链接自动按环境分组；URL 参数模板（打开前填写参数并记住上次输入）
  - 首页横幅：问候语、日期与农历、随机古诗词、天气、倒计时提醒、目录统计
- **个人空间与权限**
  - 游客可浏览公开导航；注册登录后可管理自己的分类、链接、标签、日程、收藏，可隐藏公共内容
  - 管理员可管理公共分类、链接、标签、用户、站点品牌、默认主题、节假日订阅、更新日志和导入导出
  - 普通用户只能编辑自己的内容，公共内容仅管理员可改
- **日历**
  - 月 / 年视图，公历与农历，生日、待办、日程，每年重复，多档提醒与首页倒计时
  - 内置中国法定节假日订阅，支持额外添加 ICS 与 holiday-json 订阅
- **应用中心**
  - JSON to TS、二维码、URL 编解码、Base64、密钥生成、常用正则、计算器、媒体压缩
  - 工具可固定到顶栏，随时打开
- **媒体压缩**
  - 图片在浏览器本地批量压缩：最多 20 张、单张 30 MB，输出 WebP / JPEG / PNG，支持缩放、裁剪、预设与打包下载
  - GIF 由 `gifsicle` 压缩，支持颜色数、lossy、尺寸与帧数限制
  - 视频由 `ffmpeg` 转码，支持 MP4 / WebM、裁剪、缩放、帧率、音轨与体积估算
- **更新日志**
  - 版本、标题、摘要、Markdown 备注（段落、加粗、行内代码、链接）、手动发布时间
  - 草稿 / 发布状态，公开页按年份归档
- **外观**
  - 浅色 / 深色 / 跟随系统，6 套皮肤、强调色、圆角、密度、卡片样式、背景
  - 首页横幅支持内置壁纸、自定义图片或渐变，可显示天气
- **账号与安全**
  - JWT 登录、多设备会话查看与撤销、修改密码、个人资料
  - 注册开关（默认开启，可在后台关闭），管理员可创建 / 删除用户、重置密码

## 界面预览

| 日历 | 应用中心 |
| --- | --- |
| ![日历](docs/screenshots/calendar.png) | ![应用中心](docs/screenshots/apps.png) |
| 媒体压缩 | 更新日志 |
| ![媒体压缩](docs/screenshots/compress.png) | ![更新日志](docs/screenshots/changelog.png) |
| 深色主题 | 管理后台 |
| ![深色主题](docs/screenshots/home-dark.png) | ![管理后台](docs/screenshots/admin-links.png) |

## 技术栈

- **后端**：Go 1.27 · Gin · GORM · SQLite（纯 Go 驱动 `glebarez/sqlite`）· JWT · Swagger（swaggo）
- **前端**：React 19 · Vite 8 · TypeScript 7 · TanStack Router / Query · Tailwind CSS v4 · Radix UI · dnd-kit · lucide-react
- **部署**：`go:embed` 单二进制、前后端分离、Docker 多阶段构建、Linux / Windows 发布包（附带 FFmpeg，Windows 额外附带 gifsicle）

## 快速开始

环境要求：

- Go 1.27.4+（见 `go.mod`）
- Node.js 22+ 与 pnpm 10（`corepack enable`）
- 可选：`air`（API 热重载）`go install github.com/air-verse/air@latest`
- 可选：`ffmpeg`、`gifsicle`（仅视频 / GIF 压缩需要）
  - macOS：`brew install ffmpeg gifsicle`
  - Debian / Ubuntu：`sudo apt-get install -y ffmpeg gifsicle`
- 可选：`swag`（重新生成 Swagger 文档）

```bash
git clone https://github.com/Chanzhaoyu/i-navigation.git
cd i-navigation

cp .env.example .env   # 可选，所有配置都有默认值
make dev               # API :3333 + Vite :4317
```

打开 <http://127.0.0.1:4317>。首次启动会自动创建数据库、创建管理员（默认 `admin` / `admin123`），并在分类表为空时写入 5 个示例分类与快捷标签。数据默认保存在 `data/nav.db`。

> **部署到公网前**请修改 `.env` 中的 `JWT_SECRET` 和 `ADMIN_PASSWORD`。`ADMIN_USERNAME` 对应的已有账号在每次启动时都会被设为管理员。

其它常用命令：

```bash
make            # 不带参数：方向键菜单选择命令
make dev-api    # 只启动 Go API（air 热重载）
make dev-web    # 只启动 Vite
make test       # Go 测试
make test-web   # 前端测试
make check      # fmt-check + vet + test + lint + test-web + 构建检查
make swagger    # 重新生成 docs/（需要 swag）
```

## 构建与部署

### 单二进制

```bash
make build   # 生成 bin/navigation（内嵌前端，CGO_ENABLED=0）
make run     # 构建后直接运行
```

默认监听 `http://127.0.0.1:3333`。不加 `-tags embeddist` 的普通 `go build` 是纯 API 二进制，页面由 Vite 或 nginx 提供。

### 前后端分离

- 前端：`make build-web`，把 `web/dist` 交给 nginx 等静态服务器；非静态路由回退到 `index.html`
- 页面与 API 不同域时，在 `web/.env` 设置 `VITE_API_BASE=https://api.example.com` 并重新构建；`VITE_SITE_TITLE` 可设置入口 HTML 的备用标题
- 后端：`go build ./cmd/server`，或 Docker 使用 `--build-arg EMBED_WEB=false` 只构建 API 镜像
- 跨域时把页面的完整源加入 `CORS_ORIGINS`

### Docker

```bash
docker build -t navigation .
docker run --rm -p 3333:3333 -v nav-data:/data \
  -e JWT_SECRET=请换成随机串 \
  -e ADMIN_PASSWORD=请换成你的密码 \
  navigation
```

运行镜像已安装 `ffmpeg` 与 `gifsicle`，SQLite 数据卷挂载在 `/data`。

### 发布包与 PM2

```bash
make package          # Linux（默认 amd64）tar.gz，附带 ffmpeg
make package-windows  # Windows zip，附带 ffmpeg.exe 与 gifsicle.exe
```

可用 `PACKAGE_OS`、`PACKAGE_ARCH`、`PACKAGE_VERSION`、`WIN_ARCH` 覆盖目标；产物位于 `release/`，附带 `.sha256` 校验文件。发布包内包含 `.env.example`、`README.md`、`THIRD_PARTY_NOTICES.md` 与 `ecosystem.config.cjs`（Windows 使用 `ecosystem.windows.config.cjs`）。

## 配置

复制 `.env.example` 为 `.env` 后按需修改；不创建 `.env` 也能启动，使用括号内默认值。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `APP_PORT` | `3333` | HTTP 监听端口 |
| `APP_ENV` | `development` | `production` 关闭 Gin 调试输出 |
| `DATABASE_PATH` | `data/nav.db` | SQLite 文件路径，目录不存在时自动创建 |
| `JWT_SECRET` | `dev-only-change-me` | JWT 签名密钥，部署前务必更换 |
| `JWT_EXPIRE_HOURS` | `72` | token 有效期（小时） |
| `ADMIN_USERNAME` | `admin` | 首次启动创建管理员；每次启动都会将该账号设为管理员 |
| `ADMIN_PASSWORD` | `admin123` | 仅在首次创建管理员时使用 |
| `CORS_ORIGINS` | `http://localhost:4317,http://127.0.0.1:4317` | 允许跨域调用接口的源，逗号分隔 |
| `FFMPEG_PATH` | 空 | FFmpeg 路径；留空时先找主程序同目录，再回退到 `PATH` |
| `COMPRESS_TMP_DIR` | 空 | 视频压缩临时目录，默认使用系统临时目录 |
| `COMPRESS_MAX_CONCURRENCY` | `1` | 视频压缩并发数（1–8） |
| `GIFSICLE_PATH` | 空 | gifsicle 路径；留空时先找主程序同目录，再回退到 `PATH` |
| `GIF_MAX_UPLOAD_MB` | `30` | GIF 上传大小上限（MB，1–500） |
| `GIF_MAX_DIMENSION` | `4096` | GIF 最大宽高（像素，64–16384） |
| `GIF_MAX_FRAMES` | `2000` | GIF 最大帧数 |
| `GIF_COMPRESS_TIMEOUT_SECONDS` | `30` | 单次 GIF 压缩超时（秒） |
| `GIF_MAX_CONCURRENCY` | `2` | 同时运行的 gifsicle 进程数（1–8） |

## 数据与迁移

- 业务数据全部保存在 `DATABASE_PATH` 指向的 SQLite 文件中，备份该文件（以及同目录 `-wal`、`-shm` 文件）即可
- 管理后台「导入导出」支持导出 JSON / HTML，导入 JSON 或浏览器书签 HTML
- 导入导出仅包含公开导航（分类、链接、标签），**不包含**用户、密码、私人备注和私人链接
- 首次启动的示例数据只在分类表为空时写入，不会覆盖已有内容

## API 与文档

- 启动后访问 Swagger UI：<http://127.0.0.1:3333/swagger/index.html>
- 文档源：`docs/swagger.yaml`、`docs/swagger.json`
- 响应统一为 `{ "code": 0, "message": "ok", "data": ... }`，`code != 0` 表示失败
- 需要登录的接口携带 `Authorization: Bearer <token>`，token 来自 `POST /api/auth/login`
- 公开接口示例：`GET /api/navigation`、`GET /api/tags`、`GET /api/calendar`、`GET /api/changelog`、`GET /api/poetry/random`、`GET /api/settings/*`
- 修改注解后执行 `make swagger` 重新生成文档

## 目录结构

```text
cmd/server/              Go 入口
internal/
  config/                环境变量与默认值
  database/              SQLite 打开与迁移
  handler/               HTTP handler 与 Swagger 注解
  service/               业务逻辑
  model/                 GORM 模型与 DTO
  router/                路由注册
  middleware/            JWT 鉴权中间件
  seed/                  首次启动示例数据
  static/                前端托管与 go:embed
  integration/           集成测试
web/src/
  pages/                 页面（工作台、日历、应用、更新日志、个人中心、管理后台）
  components/            通用组件与 UI 基础组件
  tools/                 应用中心工具
  lib/                   API 客户端、类型、主题外观等
web/tests/               前端测试
docs/                    Swagger 文档与 README 截图
scripts/                 交互菜单与发布打包脚本
```

## 开发说明

- 无参数运行 `make` 会打开交互菜单
- 前端产物输出到 `web/dist`（git 忽略）；`make build` 会复制到 `internal/static/dist` 并通过 `-tags embeddist` 嵌入二进制
- 开发时页面由 Vite 提供，`/api` 与 `/swagger` 代理到 `127.0.0.1:3333`
- GIF 压缩依赖 `gifsicle`；视频压缩依赖带 `libx264` 或 `libvpx-vp9` 的 FFmpeg 4.4+
- 天气（Open-Meteo）、古诗词（jinrishici）和节假日订阅（holiday-cn）依赖外部网络；古诗词接口不可用时会回退到内置诗句
- 截图使用演示数据生成
