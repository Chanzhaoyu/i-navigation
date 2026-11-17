# 项目审查（2026-11-17）

本次检查覆盖 Go 服务、React 页面与组件、工具页、数据模型与迁移、现有测试、构建配置、容器配置及 README。Swagger 生成物通过重新生成和路由覆盖测试核对。未读取或修改现有业务数据库；测试使用临时数据库。以下是本次发现，不代表所有运行环境和输入组合都已被穷尽。

## 已修复

| 范围 | 原问题与现在的行为 |
| --- | --- |
| 密码 | 注册、管理员建用户、改密和重置允许超过 bcrypt 上限的密码，随后报 500；现在统一校验 UTF-8 **6–72 字节**，前后端一致，并测试中文边界。 |
| 登录 | 登录与注册共用用户名/密码最小长度，导致环境变量创建的短用户名或旧密码无法在页面登录；现在分开校验。 |
| 登录跳转 | 仅检查 `/` 前缀，反斜杠、控制字符经 URL 规范化后可能跳到外站；现在解析 URL 并检查同源，同时阻止跳回登录页。 |
| 401 | 旧请求晚到的 401 会清除新会话；输错当前密码也会被强制退出。现在核对发起请求时的 token，并区分改密失败；下载同样处理。 |
| 请求体 | 除导入接口外，JSON 解码和主题原始读取没有统一大小上限；现在所有 API 使用 8 MiB 上限，与现有导入限制一致。测试检查实际读取字节数。 |
| SQLite | `file:` URI 和内存数据库未启用外键等 PRAGMA；现在三种 DSN 都应用连接设置，并用孤儿写入测试验证外键确实生效。 |
| 私有分类 | 更新分类始终返回 `linkCount: 0`；现在返回实际数量。 |
| 收藏 | 先 COUNT 再 INSERT 有并发重复写入窗口，也多一次查询；现在利用复合主键原子忽略重复写入，24 个并发调用验证只保留一条。 |
| 天气缓存 | 同坐标缓存会复用另一用户的地点名称；现在缓存命中时使用本次请求的名称，不修改共享缓存。 |
| Atom | 拼接 published/updated 导致时间无法解析，且可能选择 self/XML 链接；现在分别选日期、优先文章 HTML alternate 链接。 |
| 日历订阅 | 某一年拉取失败时会删掉该年的旧缓存；现在按成功年份替换，保留失败年份及往年数据，并保留部分失败信息。写入改为分批执行。 |
| 外部响应 | 读取到 2 MiB 即静默截断；现在超限明确报错，避免截断内容覆盖完整缓存。天气、RSS 与日历共用限制。 |
| 订阅解析 | 错误 HTML、缺失 days 的 JSON、不完整 ICS 可能被视为空日历；现在拒绝这些响应。补充 ICS 折行、转义摘要和扫描长度处理。 |
| 书签导入 | 忽略浏览器根文件夹时，DL 入栈/出栈不匹配，会把后续链接放错分类；现在每层 DL 对应一层栈。 |
| 模板参数 | 空白或重复下拉选项可以入库，空值会使选择组件报错；现在拒绝这些输入。编辑器补上参数删除入口。 |
| 参数链接 | 等待保存记忆后才打开窗口，可能丢失浏览器用户激活；现在先打开，后台保存，并刷新相关缓存。 |
| 最近访问 | 普通单击和中键打开未记录；现在补记，并用 keepalive 保留同页导航期间的访问请求。 |
| 首页缓存 | 收藏、导航及日程变更未同步刷新首页组件快照；现在同步失效相关数据，移除组件配置保存时的一次重复刷新。 |
| 界面细节 | 管理链接页把图标配置字符串直接显示为文字，现统一使用 AppIcon；天气搜索的 Enter 处理避开中文输入法组合过程；登录错误关联输入并提供播报。 |
| 外部打开 | 首页普通书签链接缺少 `target="_blank"`，单击会替换当前导航页；现在普通链接、参数链接、快捷启动、标签和备注外链均在新标签页打开，并带 `noopener noreferrer`。 |
| 工具页 | 计算器拒绝错误语法和非有限结果；JSON 类型推断覆盖混合数组全部元素；密码生成使用表单长度约束和整数防护，复制失败有反馈；URL 编码成功后清除旧错误。 |
| 性能与清理 | 外观存储改为仅初始化时读取，避免每次渲染重复解析大背景图；移除未调用的 TagService.ListPublic 和 SiteIcon 旧别名。 |
| 构建与文档 | Docker 构建上下文排除环境文件、数据库旁文件和本地缓存；更正注册/登录 Swagger、embed 注释及 README 中种子数据和并发缓存说明。新增 `make test-web`。 |

## 待审查

“确认”表示代码直接体现的行为；“推断”表示从调用关系发现的风险，尚未在真实浏览器、故障注入或实际部署中复现。P1 建议在公网部署前决定，P2 为功能/可靠性事项，P3 为维护优化。

| 编号 | 优先级 / 证据 | 位置、问题及需决定的方向 |
| --- | --- | --- |
| R01 | P1 / 确认 | `internal/config/config.go: Load`：production 仍接受示例 JWT 密钥及初始管理员密码，密钥只有日志提醒。是否在生产启动时拒绝示例值、空值和弱配置？初始管理员也不走新用户密码校验。 |
| R02 | P1 / 确认 | `internal/router/router.go`、`internal/seed/seed.go: EnsureSettings`：登录/注册没有应用级限流，注册默认开启，没有用户数据配额。需明确公网/个人自用的部署边界，以及反向代理或应用承担的限流、注册和配额政策。 |
| R03 | P1 / 确认 | `internal/seed/seed.go: EnsureRoles`：每次启动都会把 ADMIN_USERNAME 对应账号设为管理员；仅更改配置即可提升已有账号权限。是否只在首次初始化设置管理员，之后改为显式管理操作？现有行为已补入文档。 |
| R04 | P2 / 确认 | `cmd/server/main.go`、`internal/handler/http.go: sessionClient`：只配置 ReadHeaderTimeout，未显式约定请求体读取、写入、空闲连接超时及受信代理范围。会话记录使用 ClientIP。需要结合反向代理和大文件导入的实际部署设置。 |
| R05 | P2 / 确认 | `internal/service/safehttp.go: blockedNetworks`：特意允许 198.18.0.0/15 以兼容本机 fake-IP 代理。此例外是否适用于服务器部署？建议作为明确的部署选项审查，不直接删除当前兼容行为。 |
| R06 | P2 / 推断 | `internal/service/account.go: Register/CreateUser`、`internal/service/linkshape.go: SavePrivateNote/SaveParamMemory`：注册创建账号与创建会话不是同一事务；多处“先查再写”在并发时可能返回唯一约束错误。需决定注册失败回滚和并发覆盖策略，再补故障注入/并发测试。改密接口的密码错误与会话过期还共用 401，当前前端对该接口保守保留登录状态供重试，建议后端提供不同错误码。收藏的独立问题已修复。 |
| R07 | P2 / 确认 | `internal/model/extra.go`、`internal/service/cleanup.go`：收藏、备注、参数记忆等关联表主要依赖应用清理，没有完整数据库外键关系。直接 SQL 删除或维护脚本可能留下孤儿；补外键需要审查历史数据、迁移与级联语义。 |
| R08 | P2 / 推断 | `web/src/components/theme-provider.tsx: sync/setAppearance`：首次/登录后同步的慢响应可能覆盖用户刚做的本地修改；保存失败也没有明确的重试任务。需要确定本地与服务器的冲突优先级并用延迟响应测试。 |
| R09 | P2 / 推断 | `web/src/components/theme-provider.tsx`：系统主题变化只调用 applyAppearance，没有触发 React 状态更新；ThemeToggle 和 Toaster 的 resolvedTheme 可能停留在旧值。需要浏览器媒体查询切换回归及统一订阅方式。 |
| R10 | P2 / 确认 | `web/src/components/event-editor-dialog.tsx`：保存时以“生日或农历”重新计算 repeatYearly；API 创建的公历年度普通事件经页面编辑会丢失重复属性。Draft 还保留 notes、allDay、startTime、endTime，但页面没有相应编辑控件。需确定日历编辑器支持的完整字段和重复规则。 |
| R11 | P2 / 确认 | `web/src/pages/calendar-page.tsx: occurs`、`internal/service/calendar.go`：农历月使用绝对值，普通月与同名闰月不能区分；前后端跨日逻辑也没有统一的站点/用户时区约定。需要决定生日闰月政策和日期时区。 |
| R12 | P2 / 确认 | `internal/service/feed.go: parseICS`：仍是简化解析器，只取开始日与摘要，不展开 RRULE，不处理事件持续多天或完整时区语义。应明确仅支持简单日历，或选用完整解析器；不能把当前实现视为完整 ICS 支持。 |
| R13 | P2 / 确认 | `internal/service/widget.go: Data/weather/rss`：即使相应组件关闭，也会读取导航、日程、收藏和访问记录；缓存过期只判是否命中，没有容量上限或淘汰，多用户/不断更换 URL 会累积条目。需要按实际规模决定按需查询、缓存上限和请求合并。 |
| R14 | P2 / 确认 | `web/src/tools/regex-tool.tsx`：任意正则直接在主线程随输入执行，复杂回溯可卡住页面。需要决定使用 Worker 和超时，还是限制工具支持的输入/表达式。 |
| R15 | P2 / 确认 | `internal/seed/seed.go: EnsureDemo/EnsureTags`：分类或标签删空后，重启会恢复示例；“有私人分类但无公开分类”时也不会补公开示例。需要决定示例只在首次安装出现，还是持续自愈。 |
| R16 | P2 / 确认 | `internal/service/linkshape.go: visibleLink`、`internal/handler/portal.go: Catalog`：一些按 ID 操作只检查所有权；目录接口也包含停用公共项。需确认停用/隐藏是首页显示设置，还是要求同时阻止直接操作的访问控制边界。 |
| R17 | P3 / 确认 | `web/src/pages/me-page.tsx: refreshMine/TagDialog`、`web/src/pages/admin/tags-admin-page.tsx`：修改单个资源会串行刷新多个无关查询；管理标签页直接导入整个个人页面内的对话框。可拆出共享组件，并按变更资源精确、并行刷新。 |
| R18 | P3 / 确认 | `web/src/lib/appearance.ts`、`web/index.html`、`internal/service/appearance.go`：背景图可达 3,500,000 字节，仍随外观 JSON 同步写 localStorage、发送服务器；校验/启动默认逻辑多处重复。是否把图片单独存储，并建立前后端主题契约测试？ |
| R19 | P3 / 确认 | `web/src/pages/calendar-page.tsx: YearGrid`：年视图每月从 1 号连续排七列，没有月首星期偏移。需确认这是数字概览设计，还是应与月视图保持同一周布局。 |
| R20 | P3 / 确认 | `internal/database/database.go`、`internal/model/extra.go`、`web/src/lib/appearance.ts`：旧单档提醒字段、旧主题存储读取和链接环境补齐属于兼容路径；不要仅因“旧”而删除。需先确定仍支持哪些历史数据库/客户端，再做版本化迁移与清理。 |
| R21 | P3 / 确认 | `internal/service/transfer.go`、`internal/static/dist`、构建配置：导航导出仅覆盖公开导航，不是整站备份；生产构建会改写受版本控制的占位 index.html。需决定整站备份/恢复方案，以及是否分离占位文件与生成目录；仓库也未配置自动执行本次检查的 CI。 |

## 验证与边界

- 完整 `go test ./...`、`go vet ./...` 通过。
- `go test -race ./internal/integration ./internal/service` 通过。
- 新增 14 个 Go 顶层回归测试（包含数据库 DSN、HTTP 读取上限、并发收藏、解析和缓存测试）。
- 前端 `pnpm lint`、`pnpm build`（含 TypeScript 检查）通过；Node 内置测试覆盖 7 组边界逻辑，无新增测试依赖。执行入口：`make test-web` 或 `pnpm --dir web test`，需要 Node.js 22.6+。
- Swagger 已重新生成，现有路由覆盖测试通过；Go 二进制编译通过。
- 2026-11-17 使用 Chrome 对运行中的 Vite + Go 开发实例完成浏览器回归：首页、筛选、链接详情、JSON to TS、Base64、月/年日历、日程弹窗、链接/分类/用户设置、明暗主题、未登录路由保护和 iPhone 16 尺寸布局均可用。创建临时普通用户、个人分类/链接、收藏、参数化公开链接并实际打开参数 URL，删除返回结果和首页缓存刷新均正确；测试账号及全部临时数据已清理，管理员会话与首页已恢复。补充验证普通书签与参数链接均在浏览器新标签页打开，原导航页保持不变。
- 浏览器控制台唯一错误是 Gmail 站点 favicon 被 Chrome 以 `ERR_BLOCKED_BY_RESPONSE.NotSameSite` 拦截；页面已回退为字母图标，不影响导航。该告警属于第三方 favicon/浏览器策略，未修改应用代码。
- Docker 守护进程未运行，未验证镜像构建；未做外部天气/RSS 服务的实时可用性、第三方依赖漏洞库扫描、压力测试及历史生产库迁移演练。
- 构建生成的占位页改动已恢复；既有业务数据和部署状态未变更。修改保留在工作区，没有提交或推送。
