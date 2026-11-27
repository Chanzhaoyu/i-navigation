# Windows 单目录部署（端口 3333）

本项目可以把 React 前端静态文件嵌入 Go 程序，发布包同时附带 Windows `ffmpeg.exe`。运行后同一个 Go 进程提供页面和 API，不需要 IIS 托管前端，也不需要 Caddy 反向代理。两个 exe 必须放在同一目录，视频压缩才能直接使用，不依赖服务器 PATH。如果想让域名直接走 80/443、地址里不带 `:3333`，再按「五、IIS 反向代理到 80 端口」加一个 IIS 站点即可。

访问地址示例：`http://nav.iseeteam.top:3333/`；配好 IIS 反代后为 `http://nav.iseeteam.top/`

> `navigation.exe` 内含前端和后端程序，`ffmpeg.exe` 负责视频转码；数据库、JWT 密钥等运行配置仍放在旁边的 `.env` 中。SQLite 数据库文件单独保存在服务器上，升级时不能删除。

## 服务器目录

以下按当前服务器目录填写：

```text
D:\Apps\iSee.Navigation.Next\
  navigation.exe
  ffmpeg.exe
  .env
  ecosystem.windows.config.cjs
  THIRD_PARTY_NOTICES.md
  data\nav.db          # 首次启动后自动创建
  iis\web.config       # 可选：IIS 反向代理用，见第五节
```

## 一、本地构建 Windows 发布包

本地需要安装与 `go.mod` 兼容的 Go、Node.js 22、pnpm、`zip` 和 `unzip`。在仓库根目录执行：

```bash
cd /Users/redon/Code/isee-navigation
make package-windows
```

产物：

```text
release/isee-navigation-<版本>-windows-amd64.zip
release/isee-navigation-<版本>-windows-amd64.zip.sha256
```

上传前可以核对 SHA256：

```powershell
Get-FileHash .\release\isee-navigation-<版本>-windows-amd64.zip -Algorithm SHA256
# 和同名 .sha256 文件里的值比较
```

如果服务器是 Windows ARM64：

```bash
make package-windows WIN_ARCH=arm64
```

打包脚本默认从 BtbN/FFmpeg-Builds 下载带 H.264 编码能力的 GPL 静态 `ffmpeg.exe`。如果公司有审核过的二进制，可以指定：

```bash
FFMPEG_BIN=/absolute/path/to/ffmpeg.exe make package-windows
```

压缩包内已经包含 `navigation.exe`、`ffmpeg.exe`、`.env.example`、Windows PM2 配置和部署文档。不要把 `navigation.exe` 单独复制走；两个 exe 必须保持同目录。

上传到服务器后，用 PowerShell 解压并覆盖程序文件：

```powershell
$zip = "D:\Downloads\isee-navigation-<版本>-windows-amd64.zip"
Expand-Archive -Path $zip -DestinationPath "D:\Apps\iSee.Navigation.Next\release" -Force
Copy-Item "D:\Apps\iSee.Navigation.Next\release\isee-navigation-*\navigation.exe" "D:\Apps\iSee.Navigation.Next\" -Force
Copy-Item "D:\Apps\iSee.Navigation.Next\release\isee-navigation-*\ffmpeg.exe" "D:\Apps\iSee.Navigation.Next\" -Force
Copy-Item "D:\Apps\iSee.Navigation.Next\release\isee-navigation-*\ecosystem.windows.config.cjs" "D:\Apps\iSee.Navigation.Next\" -Force
```

首次部署时把 `.env.example` 复制为 `.env` 再修改；升级时不要覆盖服务器已有的 `.env` 和 `data\nav.db`。

## 二、在服务器配置 `.env`

在 `D:\Apps\iSee.Navigation.Next\.env` 新建文件：

```dotenv
APP_ENV=production
APP_PORT=3333
DATABASE_PATH=D:/Apps/iSee.Navigation.Next/data/nav.db
JWT_SECRET=替换成一段足够长的随机密钥
JWT_EXPIRE_HOURS=72
ADMIN_USERNAME=admin
ADMIN_PASSWORD=替换成强密码
# 用域名访问时填站点完整源。IIS 没保留 Host 头时必需，见第五节第 2 步
CORS_ORIGINS=http://nav.iseeteam.top
# 一般不需要填；留空会自动使用同目录 ffmpeg.exe
FFMPEG_PATH=
# 转码临时目录；建议指向数据盘，避免系统临时目录被大视频占满
COMPRESS_TMP_DIR=D:/Apps/iSee.Navigation.Next/tmp
# 默认单任务串行，避免占满 CPU；可按机器配置调整到 1–8
COMPRESS_MAX_CONCURRENCY=1
```

请替换 JWT 密钥和管理员初始密码。初始管理员只在数据库为空时创建；以后修改 `.env` 中的 `ADMIN_PASSWORD` 不会重置已有账号的密码。运行 PM2 的 Windows 用户必须能读写项目目录。

## 三、配置 PM2 运行 exe

发布包已经包含 `ecosystem.windows.config.cjs`，直接使用即可，不需要在服务器手写。配置把工作目录固定为 exe 所在目录，因此程序会读取同目录的 `.env`，也会自动找到同目录的 `ffmpeg.exe`。

PowerShell 启动和检查：

```powershell
cd D:\Apps\iSee.Navigation.Next
pm2 delete isee-navigation
pm2 start .\ecosystem.windows.config.cjs
pm2 status
pm2 logs isee-navigation --lines 100
Invoke-WebRequest http://127.0.0.1:3333/api/health
```

`.env` 中的 `APP_PORT=3333` 和 PM2 环境变量都设为 3333，确保服务监听该端口。PM2 保持单实例，不要增加 `instances` 或执行 `pm2 scale`。

登录后打开 `/apps/compress` 并切到「视频压缩」。状态接口能显示 FFmpeg 版本和编码器信息，就说明同目录 `ffmpeg.exe` 已被程序发现。

## 四、开放端口并访问

在 Windows Defender 防火墙和云服务器安全组中允许 TCP 入站端口 `3333`。不再需要通过 IIS 的 8800 端口访问这个版本。浏览器打开：

```text
http://nav.iseeteam.top:3333/
```

域名解析仍指向同一服务器即可；URL 中显式使用 `:3333`。此方式是 HTTP。如果想让域名直接走 80 端口（英文地址里不带端口），按下面第五节配置 IIS 反向代理；需要 HTTPS 时也在那一步之后加证书。

配好反代后，外网只需要开放 80（以及之后的 443），`3333` 的入站规则可以删掉。

## 五、IIS 反向代理到 80 端口

用 IIS 在 80 端口接住域名，把全部请求转给本机的 `127.0.0.1:3333`。前端和后端同源、页面全部使用相对路径，所以不需要配置 `VITE_API_BASE`，也不需要处理 CORS，更不用改程序。

### 1. 安装两个 IIS 模块

按顺序安装，装完执行一次 `iisreset`：

| 模块 | 用途 | 下载 |
| --- | --- | --- |
| URL Rewrite 2.1 | 写重写规则 | https://www.iis.net/downloads/microsoft/url-rewrite |
| Application Request Routing 3.0 (ARR) | 真正的代理转发 | https://www.iis.net/downloads/microsoft/application-request-routing |

在 IIS 管理器中能看到 **URL Rewrite** 和 **Application Request Routing Cache** 两个图标即为装好。

### 2. 开启代理（最容易漏的一步）

IIS 管理器点**服务器节点**（不是站点）→ 双击 **Application Request Routing Cache** → 右侧 **Server Proxy Settings…** → 勾选 **Enable proxy** → **Apply**。

不开这一步，重写到外部地址会直接返回 404。

同一个 **Server Proxy Settings** 页面把 **Time-out (seconds)** 改为 `600`。视频转码可能持续数分钟，ARR 默认超时会导致大文件在转码结束前断线。

顺便让 ARR 把原始 `Host` 头原样转给 exe（强烈建议）：

```powershell
& "$env:windir\system32\inetsrv\appcmd.exe" set config /section:system.webServer/proxy /preserveHostHeader:"True" /commit:apphost
```

默认 ARR 会把 `Host` 改写成 `127.0.0.1:3333`。Vite 打包出来的 `<script type="module" crossorigin>` 和 `fetch` 请求都会带 `Origin` 头，后端 CORS 中间件发现 `Origin` 与 `Host` 不一致、又不在 `CORS_ORIGINS` 里，会直接返回 403——表现就是首页能打开，但控制台里所有 `/assets/*.js`、`.css`、字体全是 403，页面白屏。

### 3. 新建网站

1. 网站 → 添加网站，名称 `isee-navigation`。
2. 物理路径用**已存在的**空目录，例如 `D:\Apps\iSee.Navigation.Next\iis`（这里只放 `web.config`）。IIS 不会自动创建目录，路径不存在时请求会异常报错。
3. 绑定：类型 `http`、IP `全部未分配`、端口 `80`、主机名 `nav.iseeteam.top`。

80 端口上已有 `Default Web Site` 不影响：带主机名的绑定更精确，会优先匹配。

> 不要把物理路径设成程序目录（`navigation.exe`、`.env`、`data\nav.db` 所在处）。现在 rewrite 会接住所有请求，但规则一旦失效，`.env` 里的 JWT 密钥和管理员密码就可能被直接下载。

### 4. 放置 `web.config`

在 `D:\Apps\iSee.Navigation.Next\iis\web.config` 写入：

```xml
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <system.webServer>
    <rewrite>
      <rules>
        <!-- 不想公开接口文档就保留这条，不需要可以删掉 -->
        <rule name="BlockSwagger" stopProcessing="true">
          <match url="^swagger(/.*)?$" />
          <action type="CustomResponse" statusCode="404" statusReason="Not Found" statusDescription="Not Found" />
        </rule>

        <rule name="ReverseProxyToNavigation" stopProcessing="true">
          <match url="(.*)" />
          <action type="Rewrite" url="http://127.0.0.1:3333/{R:1}" />
        </rule>
      </rules>
    </rewrite>
    <security>
      <requestFiltering>
        <!-- 视频压缩单文件上限 500MB，多留 multipart 开销 -->
        <requestLimits maxAllowedContentLength="530000000" />
      </requestFiltering>
    </security>
  </system.webServer>
</configuration>
```

注意：

- 这里故意不写 `serverVariables`（如 `X-Forwarded-Proto`）：设置它需要先在 URL Rewrite → 查看服务器变量里加白名单，否则报 500.50。程序用 `Authorization` 头认证、不写 cookie、不生成绝对 URL，用不到这些头。
- ARR 默认会带上 `X-Forwarded-For`，会话记录里的客户端 IP 仍是真实 IP。
- `BlockSwagger` 规则是可选的，只是别把 `/swagger` 暴露到公网。

### 5. 验证

```powershell
curl.exe -i -H "Host: nav.iseeteam.top" http://127.0.0.1/api/health
```

返回 JSON 就说明代理通了，浏览器打开 `http://nav.iseeteam.top/`。DNS 不用改，A 记录已经指向这台服务器。

判断请求走到了哪一层：响应头有 `X-Powered-By: ARR/3.0` 说明经过了 ARR；返回体是 Go 的 `404 page not found` 说明请求已经到达 exe（只是路径不存在）；返回的是 IIS 的 404/500 页面则说明请求还没出 IIS。

### 6. 收尾：端口与防火墙

在云安全组和 Windows 防火墙中放开 TCP `80`，然后删掉之前为直连开放的 `3333` 入站规则。程序监听的是 `0.0.0.0:3333`，但反代走的是本机回环，不受入站规则影响。规则不删的话，外网仍能绕过域名直接访问 exe，等于反代白做。

### 7. 之后再加 HTTPS

给站点加 443 绑定并挂证书（win-acme 申请 Let's Encrypt 最省事），然后在 `web.config` 的 `BlockSwagger` 之后、`ReverseProxyToNavigation` 之前加一条跳转规则：

```xml
<rule name="RedirectToHttps" stopProcessing="true">
  <match url="(.*)" />
  <conditions>
    <add input="{HTTPS}" pattern="off" />
  </conditions>
  <action type="Redirect" url="https://{HTTP_HOST}/{R:1}" redirectType="Permanent" />
</rule>
```

前端全相对路径、登录用 `Authorization` 头而非 cookie，所以上 HTTPS 不需要改应用配置，也不用处理 cookie 域和 Secure。在这个配置完成前，域名只用 `http://`，访问 `https://` 会失败。

## 六、Windows 重启后恢复 PM2

以运行 PM2 的同一个 Windows 用户执行一次：

```powershell
pm2 save
```

然后在 Windows「任务计划程序」创建该用户登录时运行的任务：程序填写 `pm2.cmd` 的完整路径，参数填写 `resurrect`。可运行 `where.exe pm2` 查询 `pm2.cmd` 的位置。任务必须使用首次启动 PM2 时的同一用户。

## 七、更新程序

1. 本地执行 `make package-windows` 生成新的完整发布包。
2. 备份服务器上的 `data\nav.db`。
3. 解压新包，同时替换 `navigation.exe`、`ffmpeg.exe` 和 `ecosystem.windows.config.cjs`。
4. 保留已有 `.env`，对照包内 `.env.example` 手动合并新增配置。
5. 重启并检查：

```powershell
cd D:\Apps\iSee.Navigation.Next
pm2 restart isee-navigation
pm2 logs isee-navigation --lines 100
```

不要只替换 `navigation.exe`。新旧版本可能依赖不同 FFmpeg 参数，`ffmpeg.exe` 应和 `navigation.exe` 一起更新。服务器只需要 PM2 来守护进程，不需要 Go、Node.js 或前端静态目录。

## 常见问题

- **PM2 报 Script not found**：确认文件实际位于 `D:\Apps\iSee.Navigation.Next\navigation.exe`，并且配置中的 `script` 指向该路径。
- **本机健康检查失败**：运行 `pm2 status` 和 `pm2 logs isee-navigation --lines 100`；确认 `.env` 和 PM2 配置里的端口是 `3333`。
- **服务器本机可访问，外网打不开**：检查 Windows 防火墙和云安全组是否都开放 TCP `3333`。
- **页面打开但 `/api/...` 失败**：确认服务器上运行的是 `make package-windows` 生成的 `navigation.exe`，不是普通 `go build` 的纯 API 产物。
- **视频页提示视频压缩不可用**：确认 `ffmpeg.exe` 与 `navigation.exe` 在同一目录；如果仍不可用，在 `.env` 里显式设置 `FFMPEG_PATH=D:/Apps/iSee.Navigation.Next/ffmpeg.exe` 后重启 PM2。当前版本要求 FFmpeg 4.4+；MP4 需要 `libx264`，WebM 需要 `libvpx-vp9`。
- **转码时磁盘占满**：把 `COMPRESS_TMP_DIR` 指向容量足够的数据盘；单个 500MB 输入在转码期间还会生成输出文件。
- **上传大视频返回 413**：IIS 的 `web.config` 必须使用新的 `maxAllowedContentLength="530000000"`；Nginx 使用 `client_max_body_size 520m`。
- **转码到一半报 502/504**：IIS ARR 的超时改为 600 秒；Nginx 设置 `proxy_read_timeout 600s` 和 `proxy_send_timeout 600s`。
- **重启后数据消失**：确认 `DATABASE_PATH` 指向固定的数据目录，更新时不要删除 `data\nav.db`。
- **反代后 404 或空白页**：第五节第 2 步的 **Enable proxy** 没开。
- **反代后报 500.19**：`web.config` 本身没被正确解析。看错误页的「错误代码」：`0x8007000d` 多半是 XML 写坏或整段配置粘了两遍，`0x80070021` 是配置节被锁，`0x80070005` 是 `IIS_IUSRS` 没有读取权限。另外确认 URL Rewrite 模块已安装。
- **IIS 里站点建好但请求异常**：物理路径必须是**已存在**的目录，IIS 不会自动创建。
- **站点物理路径能不能指向程序目录**：不能。`.env` 和 `data\nav.db` 有被直接下载的风险，用独立空目录只放 `web.config`。
- **浏览器打不开，但服务器上 curl 正常**：先确认地址栏是 `http://` 而不是 `https://`——目前只配了 80，没有 443 绑定。Chrome 的「始终使用安全连接」会把 `nav.iseeteam.top` 自动升级成 HTTPS，可在该页选择继续访问 HTTP，或直接按第五节第 7 步配好证书。
- **浏览器报 `ERR_TUNNEL_CONNECTION_FAILED`**：本机代理软件（Clash、Surge 等）接管了域名解析（`dig` 出来是 `198.18.x.x` 之类的假 IP）。把 `nav.iseeteam.top` 加入代理的直连规则，或临时关闭系统代理再试。
- **配好反代后外网仍能用 `:3333` 访问**：`3333` 的公网入站规则没删，见第五节第 6 步。
- **反代后报 502 / 500.50**：exe 没在运行，先看 `pm2 status` 和 `pm2 logs isee-navigation`；确认 `.env` 里的端口与 `web.config` 里的 `127.0.0.1:3333` 一致。
- **首页能开但 `/api/...` 404**：`web.config` 里 `(.*)` 与 `{R:1}` 被改动，或规则顺序被别的规则截断。
- **页面白屏，控制台里 `/assets/*.js` 全是 403**：ARR 没保留 Host 头，后端 CORS 中间件把带 `Origin` 的请求当成跨域拒绝了。执行第五节第 2 步的 `preserveHostHeader` 命令；或在 `.env` 里把 `CORS_ORIGINS` 设成站点的完整源（如 `http://nav.iseeteam.top`），然后 `pm2 restart isee-navigation`。
- **跳转后地址里出现 `127.0.0.1:3333`**：在 ARR 的 Server Proxy Settings 里勾上 **Reverse rewrite host in response headers**。
