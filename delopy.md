# Windows 单 exe 部署（端口 3333）

本项目可以把 React 前端静态文件嵌入 Go 程序，最后部署一个 Windows `.exe`。运行后同一个 Go 进程提供页面和 API，不需要 IIS 托管前端，也不需要 Caddy 反向代理。

访问地址示例：`http://nav.iseeteam.top:3333/`

> `.exe` 内含前端和后端程序；数据库、JWT 密钥等运行配置仍放在旁边的 `.env` 中。SQLite 数据库文件单独保存在服务器上，升级时不能删除。

## 服务器目录

以下按当前服务器目录填写：

```text
D:\Apps\iSee.Navigation.Next\
  navigation.exe
  .env
  ecosystem.windows.config.cjs
  data\nav.db          # 首次启动后自动创建
```

## 一、本地构建 Windows x64 exe

本地需要安装与 `go.mod` 兼容的 Go、Node.js 22 和 pnpm。在仓库根目录执行：

```bash
cd /Users/redon/Code/isee-navigation

cd web
pnpm install --frozen-lockfile
pnpm build
cd ..

rm -rf internal/static/dist
mkdir -p internal/static/dist bin
cp -R web/dist/. internal/static/dist/
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -tags embeddist -trimpath -ldflags="-s -w" -o bin/navigation.exe ./cmd/server
```

如果服务器是 Windows ARM64，将 `GOARCH=amd64` 改成 `GOARCH=arm64`。构建成功后，只需把 `bin/navigation.exe` 复制到服务器的 `D:\Apps\iSee.Navigation.Next\navigation.exe`。`web/dist` 不需要另外上传。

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
```

请替换 JWT 密钥和管理员初始密码。初始管理员只在数据库为空时创建；以后修改 `.env` 中的 `ADMIN_PASSWORD` 不会重置已有账号的密码。运行 PM2 的 Windows 用户必须能读写项目目录。

## 三、配置 PM2 运行 exe

在 `D:\Apps\iSee.Navigation.Next\ecosystem.windows.config.cjs` 创建以下文件：

```js
const path = require("node:path");

module.exports = {
  apps: [
    {
      name: "isee-navigation",
      cwd: __dirname,
      script: path.join(__dirname, "navigation.exe"),
      interpreter: "none",
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      watch: false,
      restart_delay: 2000,
      max_restarts: 10,
      min_uptime: "10s",
      time: true,
      env: {
        APP_ENV: "production",
        APP_PORT: "3333",
        GIN_MODE: "release",
      },
    },
  ],
};
```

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

## 四、开放端口并访问

在 Windows Defender 防火墙和云服务器安全组中允许 TCP 入站端口 `3333`。不再需要通过 IIS 的 8800 端口访问这个版本。浏览器打开：

```text
http://nav.iseeteam.top:3333/
```

域名解析仍指向同一服务器即可；URL 中显式使用 `:3333`。此方式是 HTTP。如果需要 HTTPS，应在之后配置反向代理和证书。

## 五、Windows 重启后恢复 PM2

以运行 PM2 的同一个 Windows 用户执行一次：

```powershell
pm2 save
```

然后在 Windows「任务计划程序」创建该用户登录时运行的任务：程序填写 `pm2.cmd` 的完整路径，参数填写 `resurrect`。可运行 `where.exe pm2` 查询 `pm2.cmd` 的位置。任务必须使用首次启动 PM2 时的同一用户。

## 六、更新程序

1. 本地重新执行「一、本地构建 Windows x64 exe」。
2. 备份服务器上的 `data\nav.db`。
3. 用新 `navigation.exe` 替换服务器上的旧文件。
4. 重启并检查：

```powershell
cd D:\Apps\iSee.Navigation.Next
pm2 restart isee-navigation
pm2 logs isee-navigation --lines 100
```

保留服务器的 `.env` 和 `data\nav.db`。部署包不需要 Node.js 或前端静态目录；Node.js/PM2 只用于管理 Go exe 的运行进程。

## 常见问题

- **PM2 报 Script not found**：确认文件实际位于 `D:\Apps\iSee.Navigation.Next\navigation.exe`，并且配置中的 `script` 指向该路径。
- **本机健康检查失败**：运行 `pm2 status` 和 `pm2 logs isee-navigation --lines 100`；确认 `.env` 和 PM2 配置里的端口是 `3333`。
- **服务器本机可访问，外网打不开**：检查 Windows 防火墙和云安全组是否都开放 TCP `3333`。
- **页面打开但 `/api/...` 失败**：本地构建时必须复制 `web/dist` 到 `internal/static/dist`，并使用 `-tags embeddist` 编译。
- **重启后数据消失**：确认 `DATABASE_PATH` 指向固定的数据目录，更新时不要删除 `data\nav.db`。
