# 拾贰

一个个人导航站：首页按分类展示书签，管理员登录后可以增删改、开关、拖拽排序。

这是从零重写的全栈项目，只保留导航这一块。旧的 Next.js 应用只作功能参考，没有数据迁移，也没有接口兼容。后端是 Go，前端是 Vite + React。生产环境把前端构建结果嵌进 Go 二进制，一个进程同时提供 API 和页面。

代码按「Node 开发者第一次写 Go」来组织：分层直白，少抽象，关键处用中文注释对照 Express / Prisma。建议边读边自己再写一遍，不要只是把仓库跑起来。

## 技术栈

**后端**

- Go 1.27（`go.mod` 写的是 `go 1.27.4`，和本机 `go1.27.4` 对齐）
- [Gin](https://gin-gonic.com/docs/)：HTTP 路由，角色接近 Express
- [GORM](https://gorm.io/docs/) + [github.com/glebarez/sqlite](https://github.com/glebarez/sqlite)：SQLite，纯 Go 驱动，**不需要 CGO，也不需要 gcc**。Apple Silicon 上可以直接 `CGO_ENABLED=0 go build`
- JWT（`github.com/golang-jwt/jwt/v5`）+ bcrypt（`golang.org/x/crypto/bcrypt`）
- 配置来自环境变量，本地可用 `.env`（`github.com/joho/godotenv`）
- OpenAPI：`swag` 根据注释生成 `docs/`，界面在 `/swagger/index.html`。集成测试会检查每条 `/api` 路由都出现在 Swagger 里。

**前端**

- Vite、React、TypeScript
- Tailwind CSS v4、[shadcn/ui](https://ui.shadcn.com)（Radix Nova）
- TanStack Router、TanStack Query
- lucide-react、dnd-kit、react-hook-form、zod
- 自定义外观 Provider（皮肤、明暗、强调色直接写到 `<html>` 的 `data-*` 和 `dark` class）

API 客户端是手写的，在 `web/src/lib/api.ts`。没有用 orval：接口很少，类型和 `fetch` 放在一起，对照 Go 的 handler 更容易读。规格仍在 `docs/swagger.json`，以后想生成客户端可以从这里接 orval。

## 目录

```
cmd/server/main.go          程序入口。只负责读配置、打开数据库、启动 HTTP
internal/config             环境变量 → Config 结构体
internal/database           打开 SQLite、AutoMigrate
internal/model              表结构（User / Category / Link）和返回给前端的 DTO
internal/seed               首次启动创建管理员和示例导航，并修复内置订阅等必需数据
internal/service            业务：登录、分类、链接。不 import gin
internal/handler            读 JSON、调 service、写统一响应
internal/middleware         访问日志、JWT
internal/router             组装路由。相当于 Express 的 app.use
internal/response           {"code","message","data"}
internal/static             go:embed 前端产物，并做 SPA 回退
internal/integration        用 httptest 打完整条 API（登录、CRUD、排序、级联删除）
docs                        swag 生成的 OpenAPI，会编译进二进制
web                         Vite + React
```

`internal/` 是 Go 的硬性边界：本模块以外的代码不能 import 它，不是约定，是编译错误。

## macOS 快速开始

本机是 darwin/arm64。Go 用 1.27 或更新即可（仓库按 1.27.4 写）。

安装 Go（二选一）：

```bash
brew install go
# 或从 https://go.dev/dl/ 下载 pkg
go version
```

开发时后端用 [air](https://github.com/air-verse/air) 热重载。先装一次：

```bash
go install github.com/air-verse/air@latest
```

`go install` 把二进制放在 `~/go/bin`。macOS 的 zsh 默认不一定包含这个目录。如果提示 `command not found: air`，把下面这行加进 `~/.zshrc`，然后开一个新终端：

```bash
export PATH="$PATH:$HOME/go/bin"
```

拉起开发环境。可以一条命令同时起 API 和页面（在仓库根目录）：

```bash
cp .env.example .env   # 可选。不复制也能跑，用下面的默认值
cd web && pnpm install && cd ..
make dev
```

只开后端：`make dev-api`。只开页面：`make dev-web`（要先在 `web/` 里 `pnpm install`）。

没装 air 时，`make dev` / `make dev-api` 会打印上面的安装命令，而不是直接 `command not found`。

不想用 air 时，仍可以 `go run ./cmd/server`。这是编译一次、一直跑，改完代码要自己停掉再启动。

### 为什么要装 air

Node 的 `node server.js` 也不会在你保存文件后自动重启，所以才有 nodemon。Go 一样：`go run` 和编译出来的二进制都不会监视磁盘，标准库里没有「文件变了就重新编译」这件事。热重载是开发工具的职责，不是语言运行时的。

air 做 nodemon 那件事。配置在仓库根的 `.air.toml`：编译 `./cmd/server` 到 `./tmp/server`，工作目录仍是仓库根，所以读到的 `.env` 和 `go run ./cmd/server` 相同（没有 `.env` 就用代码里的默认值）。监听范围只有 `.go` 文件，并且排除了 `web/`、`node_modules`、`tmp/`、`docs/`、`internal/static/dist` 这些不是后端源码的目录。改 React 页面不会把 API 重启掉。`*_test.go` 也不触发重启。

Swagger 注释如果改了，air 会在编译前跑一次 `swag init`（本机有 `swag` 命令时）。`docs/` 本身不在监听列表里，生成文件不会再引起第二轮重启。没装 swag 就跳过这一步，接口照常热重载；需要时再执行 `make swagger`。

起来之后：

- 页面：<http://127.0.0.1:4317>
- API：<http://127.0.0.1:8791>
- Swagger：<http://127.0.0.1:8791/swagger/index.html>

Vite 把 `/api` 和 `/swagger` 代理到 Go，所以浏览器里请求的是同源 `/api/...`。

默认管理员（只在用户表为空时创建一次，改 `.env` 不会重置已有密码）：

| 变量 | 默认 |
| --- | --- |
| 用户名 | `admin` |
| 密码 | `admin123` |

分类表为空时会写入一组示例链接（日常、前端、Go、设计、阅读）。已有数据就不会再写。

## 环境变量

见 `.env.example`。

| 变量 | 默认 | 作用 |
| --- | --- | --- |
| `APP_PORT` | `8791` | HTTP 端口 |
| `APP_ENV` | `development` | `production` 时关掉 Gin 调试输出，SQL 只打警告 |
| `DATABASE_PATH` | `data/nav.db` | SQLite 文件。目录不存在会创建 |
| `JWT_SECRET` | `dev-only-change-me` | 签名密钥。部署前换成一段长随机串 |
| `JWT_EXPIRE_HOURS` | `72` | token 有效期 |
| `ADMIN_USERNAME` | `admin` | 初始管理员，仅首次 |
| `ADMIN_PASSWORD` | `admin123` | 初始密码，仅首次 |
| `CORS_ORIGINS` | Vite 的两个本地源 | 逗号分隔。开发环境会自动放行本机 localhost 任意端口；生产环境只按此列表放行 |
| `FFMPEG_PATH` | 空 | 视频压缩使用的 FFmpeg 二进制。空值时先找主程序同目录的 `ffmpeg(.exe)`，再回退到 PATH |
| `COMPRESS_TMP_DIR` | 空 | 视频转码临时目录。空值使用系统临时目录；大文件建议指向容量足够的磁盘 |
| `COMPRESS_MAX_CONCURRENCY` | `1` | 同时执行的视频转码任务数，范围 1–8 |

`ADMIN_USERNAME` 对应的账号始终是超级管理员。注册开关存在数据库里，默认打开，可在管理页关掉。

## 多用户、标签、一言、应用、日历和更新日志

分类、链接、快捷标签、日程都有可空的 `owner_id`。`NULL` 是公开数据，只有超级管理员能改。有值就是这个用户的私人数据，别人看不见。游客只看公开的。登录后看到公开的加上自己的。普通用户可以在「我的」里隐藏某个公开分类或标签，以后再恢复。这只改他自己的偏好，后端会拒绝他修改公开记录（403）。

角色字段现在只用 `admin` 和 `user`。想以后加编辑，就在 `service` 里集中判断，不要在每个 handler 写死。

首页是一条薄顶栏：标志、搜索（⌘K）、日历、应用、明暗、外观、头像。命令面板除了按名称、描述、域名搜索链接，还能前往日历、应用、我的和各管理页，执行新建链接、打开随机收藏、切换明暗和打开外观设置。首页上方用纯文字显示常用入口，宽屏右侧显示问候、日期和每日一句，手机上把每日一句放在常用入口下方。标签来自 `GET /api/tags`，放不下就横滑或从「更多」打开。每日一句接口是 `GET /api/quote/today`：先查当天缓存，没有就请求 [hitokoto](https://v1.hitokoto.cn)，失败就用本地句子。登录后侧栏先列「我的」，再列「公共」，正文分类顺序和侧栏一致。

登录后的「今日面板」可放天气、RSS、待办、最近访问和随机收藏。点右上角「组件设置」开关、拖动排序；每张卡片右上角的关闭按钮会停用该组件，「关闭面板」会一次隐藏全部组件。没有启用组件时整个面板不占页面空间，可从头像菜单或命令面板的「首页组件」打开设置；进入首页不会自动弹出设置。配置存在 `users.widgets`，按用户独立。最近访问记录在 `link_visits`，打开链接时异步写入，失败不会阻断跳转。天气先通过 Open-Meteo Geocoding 搜索城市，再用坐标请求 wttr.in；RSS 支持 RSS 2.0 和 Atom，外部请求走同一套 SSRF 防护，并在进程内缓存 10–15 分钟。天气和 RSS 默认关闭，未配置时不会主动联网。

外观存在一份 JSON 里（皮肤、明暗、强调色、圆角、密度、卡片、背景）。内置皮肤有默认、纸张、墨绿、午夜、玫瑰、海盐；强调色有 24 色色板、系统色板和自定义取色。背景图支持外链和本地压缩上传。登录用户走 `GET/PUT /api/me/preferences`，记在 `users.preferences`。没登录就放在浏览器的 `localStorage`。管理员用 `PUT /api/admin/settings/theme` 改全站默认，公开读取是 `GET /api/settings/theme`。`index.html` 里有一小段脚本，在 React 启动前先把本地外观写到 `<html>` 上，避免先闪一下默认色。背景层固定在最底层，页面根容器在图片/渐变模式下透明，避免又把壁纸盖住。

站点名称和图标可以在「管理后台 → 用户与设置」修改，公开读取 `GET /api/settings/branding`。登录用户可以在「我的 → 账号设置」用自己的名称和图标覆盖站点默认；留空就沿用站点。管理员可以给其他账号重置密码，也可以验证当前密码后修改自己的密码。密码变更后旧 JWT 会立即失效；本人改密会返回新 token，管理员重置则要求对方重新登录。每次登录都会写入 `user_sessions`，JWT 带会话 ID，撤销设备后 token 立即失效；「我的 → 登录设备」可以查看浏览器、系统、IP、最近活动时间，单独下线或一次退出其他设备。正常「退出登录」也会撤销当前服务端会话。登录后右上角是头像菜单：我的、管理后台（管理员）、退出登录。「我的」是侧边栏：概览、分类与链接、标签、日程、隐藏的公共内容、外观、登录设备、账号设置。

分类、链接、标签的图标存在一个字符串里，由 `web/src/components/site-icon.tsx` 的 `AppIcon` 统一渲染：

| 值 | 含义 |
| --- | --- |
| `lucide:github` | Lucide 图标名。选择器里是一组常用图标，可以按英文名或中文搜索 |
| `emoji:🚀` | 一个表情 |
| `favicon` | 用链接地址取网站图标，链接和标签的默认 |
| `url:https://...` | 图片地址，上传会先缩成小图再存成 `url:data:image/png;...` |

没有前缀的旧数据仍然能显示：`http` 开头当图片，其余当表情。

应用中心在 `/apps`，单个工具在 `/apps/<id>`。首页的应用按钮只打开钉住的快捷启动。登记表在 `web/src/tools/registry.tsx`。每个工具有 `id`、`name`、`category`、`icon`、`description` 和一个 `lazy()` 组件。现在有 JSON 转 TypeScript、二维码、URL 编解码、Base64、随机密码、常用正则、计算器，以及图片/视频压缩。图片压缩在浏览器内批量完成，不上传文件，支持质量、最大宽高、WebP/JPEG/PNG 输出、单张裁剪、原图对比、单张下载和 ZIP 打包下载。下载文件保留原文件主名，只有输出格式变化时替换扩展名，方便直接覆盖原文件。视频压缩要求登录，并由后端调用 FFmpeg，最大 500MB，支持 MP4/WebM、质量、宽高上限、帧率、音轨策略和按秒裁剪；状态接口会检查 FFmpeg 版本和实际可用的编码器，临时文件在响应后删除，页面可以取消正在进行的任务。本地开发需要 FFmpeg 4.4+，MP4 需要 `libx264`、WebM 需要 `libvpx-vp9`（macOS 可执行 `brew install ffmpeg`）；正式发布使用 `make package` 或 `make package-windows`，压缩包里已经带同目录 ffmpeg，Docker 镜像也已包含。`FFMPEG_PATH` 可以覆盖自动查找。视频转码默认单任务串行，临时目录和并发数可用 `COMPRESS_TMP_DIR`、`COMPRESS_MAX_CONCURRENCY` 调整。要给某个工具加后端时：在 `internal/router` 加 `/api/tools/<id>`，在 `web/src/lib/api.ts` 加方法，组件里调用它。收藏的链接走 `GET/POST/DELETE /api/me/favorites`。新增链接只需分类、名称和链接地址。「标识」选填，例如「测试版」；填写后会显示在卡片上，不参与选择地址。旧环境记录仍可随 JSON 备份保留。地址里可以写 `{{变量}}`，变量定义在 `link_params`。打开时填一次，登录用户的上次填写记在 `link_param_memories`。公开备注在链接上，私人备注在 `link_notes`，只有本人能读写。

管理后台的「导入导出」只处理公开导航数据。JSON 备份包含分类、链接、标识和模板参数，可在另一套实例里恢复；HTML 使用浏览器通用的 Netscape Bookmark 格式。导入是合并模式：同名分类复用，同一分类中地址相同的链接和同地址标签跳过，不覆盖现有数据。用户、密码、私人链接和私人备注不会导出。

管理后台链接表格和「我的分类与链接」都支持复选批量启停、移动分类和删除。批量接口在事务里逐条校验所有权；普通用户不能用 `/api/me/links/bulk` 修改公开链接，也不能把链接移动到别人的私人分类。

更新日志在公开页 `/changelog` 展示，管理员入口是 `/admin/changelog`。新建时保存为草稿，可反复编辑、发布、撤回和永久删除。补录时可以选填显示的发布时间；留空使用实际发布时间。公开接口 `GET /api/changelog` 只返回已发布记录，按显示的发布时间倒序排列。正文沿用备注的安全 Markdown 子集，支持分段、加粗、行内代码和链接。

日历在 `/calendar`。格子里的农历用前端的 `lunar-javascript`（6tail），首页只异步加载它，不拖慢初始包。生日可以按公历或农历每年重复。待办可以标记为首页倒计时，并同时选择多个提醒档位（10 分钟到 1 周）。后端把档位去重、从早到晚排序存在 `reminder_minutes` JSON 列里，旧版 `remind_before_minutes` 会在迁移时自动补成单档；首页从最早一档开始出现，跨入更近档位时更新当前提醒级别，过期自动消失，自己的待办排在公开待办前面。节假日订阅默认是 [NateScarlet/holiday-cn](https://github.com/NateScarlet/holiday-cn)，地址 `https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master`，同步时再拼当前年和下一年的 `/YYYY.json`。`isOffDay: true` 显示「休」，`false` 显示「班」。这项内置订阅不能从前端删除；每次读取或同步订阅前都会确认它仍在，误删后无需重启即可恢复。新增订阅会立即尝试同步。为防止 SSRF，订阅地址解析到本机、内网、链路本地或其他非代理用保留地址时会拒绝连接；macOS 透明代理常见的 `198.18.0.0/15` fake-IP 段除外。`main` 里用 goroutine 每 6 小时拉一次，进程退出时通过 `context` 停掉。这就是 Go 里的 `setInterval`。

## API

成功一律 HTTP 200，正文：

```json
{ "code": 0, "message": "ok", "data": {} }
```

失败时 `code` 等于 HTTP 状态，`data` 为 `null`，例如 401 `未登录或登录已过期`。

| 方法 | 路径 | 谁能调 |
| --- | --- | --- |
| POST | `/api/auth/login` | 公开。返回 `{token, user}`，user 带 `role` |
| POST | `/api/auth/register` | 公开，但注册开关关掉时是 403 |
| GET | `/api/auth/me` | 登录 |
| POST | `/api/auth/logout` | 撤销当前设备的会话 |
| GET | `/api/navigation` | 游客只看公开。带 token 则加上自己的，并去掉隐藏项 |
| GET | `/api/tags` | 顶栏短标签，规则同上 |
| GET | `/api/quote/today` | 当天一句 |
| GET | `/api/calendar?year=` | 日程规则加该年的订阅缓存 |
| GET | `/api/calendar/countdowns` | 首页倒计时；带 token 时包含自己的，私人待办不会公开 |
| PUT | `/api/me/profile` | 保存当前用户的显示名称和图标覆盖，留空恢复站点默认 |
| PUT | `/api/me/password` | 验证当前密码后修改自己的密码 |
| `/api/me/...` | 登录 | 自己的分类、链接、标签、日程，以及隐藏/恢复公开项 |
| PUT | `/api/admin/users/:id/password` | 超级管理员重置指定账号密码 |
| GET | `/api/settings/branding` | 读取站点品牌 |
| PUT/DELETE | `/api/admin/settings/branding` | 管理员保存品牌或恢复默认品牌 |
| GET | `/api/admin/transfer/export?format=json\|html` | 管理员下载公开导航备份 |
| POST | `/api/admin/transfer/import` | 管理员合并导入 JSON 或书签 HTML |
| POST | `/api/admin/links/bulk` | 管理员批量启停、移动或删除公开链接 |
| POST | `/api/me/links/bulk` | 登录用户批量操作自己的链接 |
| GET/PUT | `/api/me/widgets` | 读取或保存当前用户的首页组件 |
| GET | `/api/me/widgets/data` | 首页组件的天气、RSS、待办、最近访问和收藏数据 |
| GET | `/api/me/widgets/weather/search?q=` | 搜索天气组件地点 |
| POST | `/api/me/visits` | 记录最近打开的链接 |
| DELETE | `/api/me/visits` | 清空当前用户的最近访问记录 |
| DELETE | `/api/me/visits/:id` | 从最近访问中移除指定链接 |
| GET | `/api/tools/compress/status` | 登录用户查看 FFmpeg 版本、编码器、上传上限和视频压缩可用状态 |
| POST | `/api/tools/compress/video` | 登录用户上传并压缩视频 |
| GET | `/api/me/sessions` | 当前用户的登录设备 |
| DELETE | `/api/me/sessions` | 下线除当前设备外的所有会话 |
| DELETE | `/api/me/sessions/:id` | 下线指定登录设备 |
| `/api/admin/...` | 超级管理员 | 公开数据、用户、注册开关、订阅。普通用户是 403 |

排序没有放在 `/categories/reorder`。Gin 用的 httprouter 不允许同一层同时有 `/categories/:id` 和 `/categories/reorder`，进程会在启动时 panic。

删除公开分类会删掉其中的公开链接：service 里显式删，表上也有 `ON DELETE CASCADE`（SQLite 还要打开 `PRAGMA foreign_keys`，见 `internal/database`）。如果还有普通用户把个人链接挂在公开分类下，接口会返回 409，避免管理员误删别人的私人数据。删除用户时会一并清理该用户的私人分类、链接、标签、日程、收藏、备注和变量记忆；超级管理员账号不能通过用户列表删除。

管理接口带请求头 `Authorization: Bearer <token>`。

## 构建和部署

```bash
make test     # Go 集成测试
make test-web # 前端边界逻辑回归测试（Node.js 22.6+）
make vet
make lint     # 前端 oxlint
make swagger  # 改了 handler 注释之后重生成 docs/
make build    # pnpm build + 把页面嵌进 bin/navigation
make package  # 生成 Linux 发布包，内含 navigation 和 ffmpeg
make package-windows  # 生成 Windows 发布包，内含 navigation.exe 和 ffmpeg.exe
make run      # 构建并启动
```

`make build` 用 Vite 把页面构建到 `web/dist`（被 git 忽略），再拷进 `internal/static/dist`，最后加 `-tags embeddist` 编译。`go:embed` 在编译期把页面打进二进制。它只适合本机运行或已经自行安装 FFmpeg 的环境；正式发布应使用 `make package` / `make package-windows`。

不带 tag 的 `go build ./cmd/server` 是纯 API 构建：不嵌入页面，`/api` 和 `/swagger` 照常可用，其余路径返回一段说明。`make dev`、air 和 `go test` 都走这个构建，所以没有 Node 也能编译和测试。

前端按路由拆包，农历库也单独异步加载；缺失的 JS/CSS/图片请求会如实 404，不会把 `index.html` 当脚本返回。

### 发布包（推荐）

发布包把运行所需的 `navigation(.exe)`、`ffmpeg(.exe)`、`.env.example`、部署文档和 PM2 配置放在同一个目录。程序没有设置 `FFMPEG_PATH` 时，会先查找自己旁边的 `ffmpeg` / `ffmpeg.exe`，找不到才回退到系统 PATH，所以服务器不需要再单独安装 FFmpeg。

```bash
make package-windows                         # Windows amd64，产物在 release/*.zip
make package-windows WIN_ARCH=arm64          # Windows arm64
make package                                 # Linux amd64，产物在 release/*.tar.gz
make package PACKAGE_ARCH=arm64              # Linux arm64
make package PACKAGE_VERSION=v1.2.3          # 指定发布版本号
```

默认固定使用 BtbN/FFmpeg-Builds `autobuild-2026-11-25-12-41` 中的 `N-129288-gc81e35cf2b` GPL 构建，并自动读取该发布的 `checksums.sha256` 校验下载文件；缓存位于 `tmp/ffmpeg-cache/`。升级 FFmpeg 时同时更新 `FFMPEG_RELEASE_TAG` 和 `FFMPEG_BUILD`。Linux 构建仍依赖宿主系统的 glibc，Alpine/musl 环境请使用 `FFMPEG_BIN` 指定自编译版本。如果需要使用公司审核过的 FFmpeg：

```bash
FFMPEG_BIN=/absolute/path/to/ffmpeg make package
FFMPEG_BIN=/absolute/path/to/ffmpeg.exe make package-windows
FFMPEG_RELEASE_TAG=<release-tag> FFMPEG_BUILD=<build-id> make package
```

也可以设置 `FFMPEG_URL` 和 `FFMPEG_SHA256` 指向固定版本并校验。FFmpeg 的许可证和源码说明随包放在 `THIRD_PARTY_NOTICES.md`，Docker 镜像也会带上这份说明。`release/` 已被 Git 忽略。

Windows + IIS 的完整目录、PM2、500MB 上传和反代设置见 [`delopy.md`](delopy.md)。

发布包生成后可以直接检查内容：

```bash
unzip -l release/*windows-amd64.zip       # Windows
tar -tzf release/*linux-amd64.tar.gz       # Linux
(cd release && shasum -a 256 -c *.sha256) # 校验（Linux 可用 sha256sum）
```

部署并登录后打开 `/apps/compress` 的视频压缩页；状态接口显示 FFmpeg 版本和编码器可用即表示同目录 FFmpeg 已被正确识别。

Docker（多阶段：Node 构建前端，Go 编译，运行镜像只保留应用和系统 FFmpeg）：

```bash
docker build -t navigation .
docker run --rm -p 8080:8080 \
  -v nav-data:/data \
  -e JWT_SECRET="$(openssl rand -hex 32)" \
  -e ADMIN_PASSWORD='换成你的密码' \
  navigation
```

容器里数据库在 `/data/nav.db`，端口 8080。镜像以非 root 用户运行，并已通过 Debian 软件包安装 FFmpeg。SQLite 是纯 Go 实现，所以构建阶段 `CGO_ENABLED=0`。

### 前后端分离部署

页面和 API 拆成两份产物：nginx（或对象存储）托管 `web/dist`，Go 只提供接口。

```bash
pnpm --dir web build                      # 产物在 web/dist，直接拷到静态托管目录
go build -o bin/navigation ./cmd/server   # 不加 tag：纯 API 二进制
```

Go 进程不需要知道页面放在哪，也不用重新编译就能换托管方式。接口鉴权走 `Authorization: Bearer`，不依赖 Cookie，所以页面和 API 跨域也能正常工作。

**同域（推荐）**：nginx 用一个 server 块同时托管页面和反代接口，前端保持相对路径即可，不需要配置 `VITE_API_BASE`。

```nginx
server {
    listen 80;
    server_name nav.example.com;
    root /opt/isee-navigation/web/dist;
    # 视频压缩单文件上限 500MB，多留一点 multipart 开销
    client_max_body_size 520m;

    # 前端路由：刷新 /admin/links 不 404
    location / {
        try_files $uri $uri/ /index.html;
    }

    # 带内容哈希的资源可以长期缓存
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:8791;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /swagger/ {
        proxy_pass http://127.0.0.1:8791;
        proxy_set_header Host $host;
    }
}
```

**跨域**：页面和接口不在同一个源时（例如页面在 CDN、接口在 `api.example.com`），构建前在 `web/.env` 里填接口地址，并在 Go 的 `.env` 里放行页面的源：

```dotenv
# web/.env，构建时内联进产物，改完要重新 build
VITE_API_BASE=https://api.example.com

# Go 的 .env
CORS_ORIGINS=https://nav.example.com
```

这两项是分开的：`VITE_API_BASE` 决定页面去哪里请求，`CORS_ORIGINS` 决定服务端接不接受那个源。少配一个就会在浏览器控制台看到跨域报错。

Docker 也可以只构建 API 镜像：`docker build --build-arg EMBED_WEB=false -t navigation-api .`

### PM2

PM2 在这里只负责守护程序，运行时不需要 Go、Node 构建工具或系统 FFmpeg。发布包内的 `ecosystem.config.cjs` 已经把 `fork` 模式、单实例、工作目录和优雅退出等待时间配置好。

推荐在本地或 CI 生成 Linux 包，再把压缩包上传服务器：

```bash
make package PACKAGE_ARCH=amd64
```

解压后目录类似：

```text
/opt/isee-navigation/
  navigation
  ffmpeg
  ecosystem.config.cjs
  .env
  data/nav.db
  README.md
  THIRD_PARTY_NOTICES.md
```

服务器只需要安装 PM2：

```bash
cd /opt/isee-navigation
cp .env.example .env
npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 status
pm2 logs isee-navigation --lines 100
```

`navigation` 和 `ffmpeg` 必须放在同一目录。没有设置 `FFMPEG_PATH` 时程序会自动使用旁边的 `ffmpeg`，不需要全局安装。

至少修改 `.env` 中的这些值：

```dotenv
APP_ENV=production
APP_PORT=8791
DATABASE_PATH=/var/lib/isee-navigation/nav.db
JWT_SECRET=把 openssl rand -hex 32 的输出粘贴到这里
ADMIN_PASSWORD=换成强密码
```

创建数据库目录，确保 PM2 的运行用户可写：

```bash
sudo mkdir -p /var/lib/isee-navigation
sudo chown "$USER":"$(id -gn)" /var/lib/isee-navigation
```

`ecosystem.config.cjs` 把工作目录固定为程序目录，所以程序会读取同目录的 `.env`。配置里的 `APP_ENV=production` 会覆盖 `.env` 中的同名值。

确认本机接口可访问：

```bash
curl -fsS http://127.0.0.1:8791/api/navigation >/dev/null
```

设置开机自启。`pm2 startup` 会打印一条带 `sudo` 的命令，执行该命令后保存当前进程列表：

```bash
pm2 startup
pm2 save
```

生产环境建议让 PM2 只监听回环地址，前面用 Nginx 终结 HTTPS：

```nginx
server {
    listen 80;
    server_name nav.example.com;
    client_max_body_size 520m;

    location / {
        proxy_pass http://127.0.0.1:8791;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

后续更新：

```bash
# 上传并解压新的 release/*.tar.gz，覆盖 navigation、ffmpeg 和文档
# 保留已有 .env、data/nav.db；新增配置项对照包内 .env.example 手动合并
pm2 restart ecosystem.config.cjs --update-env
```

如果坚持在服务器上从源码构建，服务器才需要 Go 1.27+、Node.js 22 和 pnpm。此时 `make build` 只生成二进制，仍需把 FFmpeg 放到 `bin/ffmpeg`，或设置 `FFMPEG_PATH` 指向可执行文件；更推荐直接使用发布包。

不要用 `pm2 scale` 提高实例数，也不要把 `instances` 改成大于 1。SQLite 只适合单写进程，项目内的缓存和定时任务也按单实例设计。`fork` 模式没有零停机重载，更新时直接 `restart`。

刷新 `/admin/links` 不会 404：找不到静态文件时回退到 `index.html`，由前端路由接手。`/api` 仍然返回 JSON 404。

## Go 上手指南 / 学习路线

下面假设你写过 Node（Express 或 Koa、Prisma），没怎么写过 Go。先跑通 `go run`，再按这个顺序读，比从语法书第一章开始快。

### 建议阅读顺序

1. `go.mod`  
   这是依赖清单，接近 `package.json`，但没有 `node_modules` 查找算法。`module` 那一行是所有 import 的前缀。`require` 是直接依赖，下面带 `// indirect` 的是传递依赖，类似锁文件里你没直接 import 的包。版本在 `go.sum` 里锁定。

2. `cmd/server/main.go`  
   只有 `package main` 且有 `func main()` 的目录能变成可执行文件。其他包都是库。启动顺序：读配置 → 打开数据库 → 迁移 → 种子数据 → 组装路由 → 监听。收到 Ctrl+C 后 `Shutdown`，对应 Node 的 `server.close()`。文件顶部的 `@title` 注释是给 swag 的，不是运行时逻辑。

3. `internal/config/config.go`  
   启动时读一次环境变量，装进结构体，后面通过参数传递。不要在业务里到处 `os.Getenv`，那和到处读 `process.env` 一样难测。

4. `internal/model/model.go` 和 `dto.go`  
   表是你写的 struct，不是 Prisma schema 生成的类型。反引号里的 `` `gorm:"..." json:"..."` `` 叫 struct tag，只是字符串，库用反射读。大写字段才能被别的包和 `encoding/json` 看到，相当于 export。`json:"-"` 用来丢掉密码哈希。

5. `internal/database/database.go`  
   `AutoMigrate` 接近 `prisma db push`：缺表缺列就补上，不删除旧列，也没有迁移历史。连接池设成 1，因为 SQLite 写锁和 `better-sqlite3` 的单连接习惯更接近。

6. `internal/seed/seed.go`  
   用户表空才创建管理员，分类表空才写示例；删空分类后重启会再次创建示例。已有用户的密码不会重置回环境变量，但配置的 `ADMIN_USERNAME` 对应账号会被设为管理员。`owner_id` 留空就是公开数据。

7. `internal/service/errors.go`，然后 `auth.go`、`account.go`、`owned.go`、`category.go`、`link.go`  
   业务失败用 `return err`，不用 throw。`errors.Is` 判断是哪一种。公开数据被普通用户修改时返回 `ErrForbidden`。GORM 的 `Updates(struct)` 会跳过零值，所以 `enabled: false` 必须用 map 写。`*uint` 用来表示可空外键。

8. `internal/middleware/jwt.go` 和 `internal/service/feed.go`  
   中间件对照 Express。`c.Next()` 是 `next()`，`c.Abort()` 之后还要 `return`。管理员检查必须发生在 `c.Next()` 之前，否则 handler 已经执行完了。`FeedService.Run` 是一个 goroutine 加 `time.Ticker`，用 `ctx.Done()` 收尾。

9. `internal/handler`  
   只做 HTTP：绑定 JSON、调 service、写成统一响应。`binding` 标签接近 zod。

10. `internal/router/router.go`  
    `Group` 就是 `express.Router()`。JWT 挂在 `/api/admin` 这一组上，不用每条路由再包一次。

11. `internal/static/static.go`  
    `//go:embed` 在编译时把文件打进二进制。开发时不要走这里，用 Vite。

12. `internal/integration/api_test.go`  
    `httptest` 直接调用 `http.Handler`，不听端口。接近 supertest。想知道某条接口的约定，先看这个测试。

前端再看：`web/src/lib/api.ts` → `web/src/router.tsx` → `web/src/pages/home-page.tsx` → `web/src/pages/admin/`。

### 和 JavaScript / Node 的对照

**模块。** Node 一个文件一个模块，`import` 相对路径。Go 一个目录一个包，目录里所有 `.go` 文件 `package` 名相同，互相能看见对方的大写名字。import 写的是模块路径加目录，例如 `github.com/Chanzhaoyu/i-navigation/internal/config`，不是 `../config`。

**结构体和对象。** 没有 class。`struct` 是字段的集合，方法写在外面：`func (s *AuthService) Login(...)`。`*AuthService` 是指针接收者，方法改的是原对象，接近 `this`。`NewAuthService` 是构造函数，Go 没有 `new` 这个关键字的类语法，社区用 `NewXxx` 返回指针。

**错误。** 没有 try/catch。函数多返回一个 `error`，调用方必须看它。可预期的失败（密码错、找不到）返回哨兵错误；`panic` 留给不该发生的程序员错误，`gin.Recovery()` 会接住它，避免进程退出。不要用 panic 做校验失败。包装错误用 `fmt.Errorf("打开数据库: %w", err)`，`%w` 才能被 `errors.Is` 剥开。

**指针。** `*T` 是指向 T 的指针，`&x` 取地址，和 C 一样，但没有指针运算。GORM 的 `First(&user)` 要把结果写进你给的变量，所以必须传指针。JS 的对象本来就是引用，Go 的 struct 赋值是复制。`*bool` 用来表示「可以不传」：`bool` 的零值是 `false`，分不出「没传」和「传了 false」。

**接口。** 接口是一组方法，隐式实现，不用写 `implements`。你已经在用两个：`error`（任何有 `Error() string` 的值），以及 `http.Handler`（Gin 的引擎就实现了它，所以能交给 `http.Server` 和测试）。不要为了「面向接口」先声明一堆 interface。这个项目让 handler 依赖具体的 `*service.Xxx`，够小，测试直接打 HTTP。

**goroutine。** `go func() { ... }()` 把函数丢到后台。`main` 里用它跑 `ListenAndServe`，自己堵住等退出信号。天气、RSS 和每日一言有共享缓存，通过互斥锁保护；日历订阅在后台定时同步。SQLite 的连接池上限为 1，用来限制并发数据库访问。

**Gin 和 Express。**

| Express | Gin |
| --- | --- |
| `express()` | `gin.New()` |
| `app.use(mw)` | `r.Use(mw)` |
| `express.Router()` | `r.Group("/api")` |
| `req.params.id` | `c.Param("id")` |
| `req.body` | `c.ShouldBindJSON(&dst)` |
| `res.json(obj)` | `c.JSON(status, obj)` |
| `res.locals.user` | `c.Set` / `c.Get` |
| `next()` | `c.Next()` |

**GORM 和 Prisma。**

| Prisma | GORM |
| --- | --- |
| `schema.prisma` 里的 model | Go struct + tag |
| `prisma db push` | `AutoMigrate` |
| `findFirst` / `findMany` | `First` / `Find`，结果写进指针 |
| `include` | `Preload` |
| `where: { id: { in: ids } }` | `Where("id IN ?", ids)`，不要自己拼 SQL |
| `$transaction` | `db.Transaction(func(tx *gorm.DB) error { ... })` |
| `data: { enabled: false }` 一定会写 | `Updates(struct)` 会跳过零值，用 map |

### 建议自己再写一遍的顺序

每一步都先让 `go test ./internal/integration` 里对应的行为变绿，再往下。前端可以等 API 稳定。

1. `go mod init`，一个 Gin 进程，只有 `GET /api/health`。
2. 加上配置和 `.env`。确认没有 `.env` 也能启动。
3. 定义三个 struct，用纯 Go 的 SQLite 驱动打开文件，`AutoMigrate`。用 `sqlite3 data/nav.db .schema` 看表。
4. 种子：空库创建管理员。用 bcrypt，不要存明文。
5. `POST /api/auth/login` 和 `GET /api/auth/me`。先不写中间件，在 handler 里解析 token，跑通再抽出去。
6. 把校验抽成中间件，挂到一个 `/api/admin` 组上。用错 token 看 401。
7. 分类的列表、创建、局部更新、删除。记住 `enabled: false` 那个零值坑。
8. 链接 CRUD。创建时 `sort = max + 1`。删除分类后链接消失。
9. `PUT /api/admin/reorder/...`，用事务按数组下标写 `sort`。第一项的 sort 是 0，确认 0 真的写进去了。
10. `GET /api/navigation`：只要启用的，带上链接，按 sort 排序。
11. 给 handler 补 swag 注释，`make swagger`，打开 `/swagger`。
12. `pnpm create vite`，接 Tailwind 和 shadcn。开发服务器代理 `/api`。
13. 首页：拉公开接口，侧边分类，卡片，⌘K 命令面板。
14. 登录页和管理页。表格、对话框、zod、开关、dnd-kit。token 放 `localStorage`。
15. `go:embed`、SPA 回退、Makefile、Dockerfile。用 `curl` 打二进制的 `/`、`/admin/links` 和带哈希的 `/assets/*.js`。

做完第 7 步之前先不要碰前端。Go 的手感来自错误处理和「值是复制的」，这两件事只在自己写 service 时会碰到。

### 链接

- [A Tour of Go](https://go.dev/tour/)：语法，几个晚上能点完
- [Effective Go](https://go.dev/doc/effective_go)：惯用法。Tour 之后看，比再买一本语法书有用
- [Go by Example](https://gobyexample.com/)：想查「slice 怎么切」「map 怎么建」时用
- [Gin 文档](https://gin-gonic.com/docs/)
- [GORM 文档](https://gorm.io/docs/)
- [jwt-go v5](https://pkg.go.dev/github.com/golang-jwt/jwt/v5)
- [swag](https://github.com/swaggo/swag)
- [TanStack Router](https://tanstack.com/router/latest)
- [TanStack Query](https://tanstack.com/query/latest)
- [shadcn/ui](https://ui.shadcn.com/docs)
- [Tailwind CSS v4](https://tailwindcss.com/docs)

标准库里这个项目用到的，值得单独打开看一眼：`net/http`、`log/slog`、`embed`、`errors`、`context`。
