import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'

import { chromium } from 'playwright-core'

const root = fileURLToPath(new URL('../../', import.meta.url))
const password = 'navigation-integration-test'
let base
let database
let server
let browser

before(async () => {
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const { port } = listener.address()
  await new Promise((resolve) => listener.close(resolve))
  base = `http://127.0.0.1:${port}`
  database = await mkdtemp(join(tmpdir(), 'navigation-browser-'))
  server = spawn(join(root, 'bin/navigation'), [], {
    cwd: database,
    env: {
      ...process.env,
      APP_ENV: 'production',
      APP_PORT: String(port),
      DATABASE_PATH: join(database, 'navigation.db'),
      JWT_SECRET: 'browser-test-only',
      ADMIN_USERNAME: 'admin',
      ADMIN_PASSWORD: password,
      CORS_ORIGINS: base,
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  let startupError = ''
  server.stderr.on('data', (text) => { startupError += text })
  server.on('error', (error) => { startupError = error.message })
  for (let attempt = 0; attempt < 100; attempt++) {
    const ready = await fetch(base + '/api/settings/branding').then((response) => response.ok).catch(() => false)
    if (ready) break
    if (startupError || attempt === 99) throw new Error('Could not start the embedded build. Run make build first. ' + startupError)
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH })
})

after(async () => {
  await browser?.close()
  if (server?.pid && server.exitCode === null && server.signalCode === null) {
    const stopped = once(server, 'exit')
    server.kill('SIGTERM')
    await stopped
  }
  if (database) await rm(database, { recursive: true, force: true })
})

async function openPage(t, viewport = { width: 1440, height: 960 }) {
  const context = await browser.newContext({ viewport })
  t.after(() => context.close())
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === base) return route.continue()
    return route.abort()
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource:')) errors.push(message.text())
  })
  t.after(() => assert.deepEqual(errors, []))
  page.setDefaultTimeout(12_000)
  return page
}

async function login(page, username = 'admin') {
  await page.getByLabel('用户名', { exact: true }).fill(username)
  await page.getByLabel('密码', { exact: true }).fill(password)
  await page.getByRole('button', { name: '进入导航', exact: true }).click()
}

test('embedded guest routes, command search and persisted appearance', async (t) => {
  const page = await openPage(t)
  await page.goto(base)
  await page.getByRole('heading', { name: '链接目录' }).waitFor()
  const search = page.getByRole('button', { name: '搜索链接' })
  await search.focus()
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k')
  const command = page.getByRole('dialog', { name: '命令面板' })
  await command.getByPlaceholder('搜索链接、页面或操作').fill('Wikipedia')
  await command.getByText('Wikipedia', { exact: true }).waitFor()
  await command.getByText('Gmail', { exact: true }).waitFor({ state: 'hidden' })
  await page.keyboard.press('Escape')
  assert.equal(await command.getByPlaceholder('搜索链接、页面或操作').inputValue(), '')
  await page.keyboard.press('Escape')
  await command.waitFor({ state: 'hidden' })
  assert.equal(await search.evaluate((element) => element === document.activeElement), true)

  await page.getByRole('button', { name: '外观', exact: true }).click()
  const theme = page.getByRole('dialog', { name: '外观' })
  await theme.getByRole('button', { name: '深色', exact: true }).click()
  await page.locator('html.dark').waitFor()
  await page.reload()
  await page.getByRole('heading', { name: '链接目录' }).waitFor()
  assert.equal(await page.locator('html').evaluate((element) => element.classList.contains('dark')), true)

  for (const [path, heading] of [
    ['/apps', '应用中心'],
    ['/apps/base64', 'Base64'],
    ['/calendar', '日历'],
    ['/changelog', '更新日志'],
    ['/不存在', '找不到这个页面'],
  ]) {
    await page.goto(base + path)
    await page.getByRole('heading', { name: heading, exact: true }).first().waitFor()
  }

  await page.goto(base + '/apps/base64')
  const input = page.getByRole('textbox', { name: 'Base64 文本' })
  await input.fill('Solid')
  await page.getByRole('button', { name: '编码', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('[aria-label="Base64 文本"]')?.value === 'U29saWQ=')
})

test('narrow navigation and link directory fit the viewport', async (t) => {
  const page = await openPage(t, { width: 390, height: 844 })
  await page.goto(base)
  await page.getByRole('heading', { name: '链接目录' }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  const nav = page.getByRole('button', { name: '站点导航' })
  await nav.click()
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '应用' }).click()
  await page.getByRole('heading', { name: '应用中心' }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
})

test('sign-in returns to requested page, saves public links and updates the home directory', async (t) => {
  const page = await openPage(t)
  await page.goto(base + '/admin/links?new=true')
  await page.waitForURL('**/admin/login?redirect=*')
  await login(page)
  await page.waitForURL('**/admin/links?new=true')
  const dialog = page.getByRole('dialog', { name: '新建链接' })
  await dialog.getByLabel('名称', { exact: true }).fill('Solid 2 迁移测试链接')
  await dialog.getByLabel('链接', { exact: true }).fill('https://example.com/solid/{{region}}')
  await dialog.getByText('更多选项', { exact: true }).click()
  await dialog.getByRole('button', { name: '添加', exact: true }).click()
  const parameter = dialog.getByRole('textbox', { name: '参数名', exact: true })
  await parameter.pressSequentially('region')
  assert.equal(await parameter.inputValue(), 'region')
  await dialog.getByRole('textbox', { name: '默认值', exact: true }).fill('cn')
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  await page.getByText('Solid 2 迁移测试链接', { exact: true }).waitFor()
  await page.getByRole('button', { name: '编辑 Solid 2 迁移测试链接' }).click()
  const editing = page.getByRole('dialog', { name: '编辑链接' })
  await editing.getByLabel('名称', { exact: true }).fill('Solid 2 书签已编辑')
  await editing.getByRole('button', { name: '保存', exact: true }).click()
  await editing.waitFor({ state: 'hidden' })
  await page.getByText('Solid 2 书签已编辑', { exact: true }).waitFor()
  await page.getByRole('link', { name: '返回首页' }).click()
  await page.getByRole('link', { name: /Solid 2 书签已编辑/ }).click()
  const parameters = page.getByRole('dialog', { name: 'Solid 2 书签已编辑' })
  await parameters.getByText('https://example.com/solid/cn', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await parameters.waitFor({ state: 'hidden' })

  await page.getByRole('button', { name: '账号菜单' }).click()
  await page.getByRole('menuitem', { name: '退出登录' }).click()
  await page.getByRole('heading', { name: '登录', exact: true }).waitFor()
})

test('management routing preserves search parameters and category sorting works by keyboard and pointer', async (t) => {
  const page = await openPage(t)
  await page.goto(base + '/admin/categories')
  await login(page)
  await page.getByRole('heading', { name: '分类', exact: true }).waitFor()
  const list = page.getByRole('region', { name: '公开分类', exact: true })
  const handles = list.getByRole('button', { name: /^拖动 / })
  await handles.first().waitFor()
  const original = await handles.evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')))
  assert.ok(original.length > 1)
  await handles.first().focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  await page.waitForFunction(({ first, second }) => {
    const handles = document.querySelectorAll('[data-slot="sortable-handle"]')
    return handles[0]?.getAttribute('aria-label') === second && handles[1]?.getAttribute('aria-label') === first
  }, { first: original[0], second: original[1] })
  await page.reload()
  await handles.first().waitFor()
  assert.equal(await handles.first().getAttribute('aria-label'), original[1])

  const start = await handles.first().boundingBox()
  const target = await handles.nth(1).boundingBox()
  assert.ok(start && target)
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
  await page.mouse.down()
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2 + 8, { steps: 3 })
  await page.mouse.move(target.x + target.width / 2, target.y + target.height * 0.8, { steps: 12 })
  const saved = page.waitForResponse((response) => response.url().endsWith('/api/admin/reorder/categories'))
  await page.mouse.up()
  assert.equal((await saved).ok(), true)
  await page.reload()
  await handles.first().waitFor()
  assert.equal(await handles.first().getAttribute('aria-label'), original[0])

  for (const [path, heading] of [
    ['/admin/tags', '标签'],
    ['/admin/calendar', '日程'],
    ['/admin/changelog', '更新日志'],
    ['/admin/transfer', '导入导出'],
    ['/admin/settings', '用户与设置'],
    ['/me?section=library', '我的分类与链接'],
    ['/me?section=hidden', '隐藏的公共内容'],
    ['/me?section=appearance', '外观'],
    ['/me?section=sessions', '登录设备'],
    ['/me?section=account', '账号设置'],
  ]) {
    await page.goto(base + path)
    await page.getByRole('heading', { name: heading, exact: true }).first().waitFor()
  }
})


test('a regular account can manage private bookmarks and cannot enter admin pages', async (t) => {
  const created = await fetch(base + '/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'navigation-owner', password }),
  })
  assert.equal(created.ok, true)
  const page = await openPage(t)
  await page.goto(base + '/admin/links')
  await login(page, 'navigation-owner')
  await page.waitForURL('**/me')
  await page.getByRole('link', { name: '我的分类与链接' }).click()
  await page.waitForURL('**/me?section=library')
  await page.getByRole('button', { name: '新建分类', exact: true }).click()
  const category = page.getByRole('dialog', { name: '新建分类' })
  await category.getByRole('textbox', { name: '分类名' }).fill('个人测试分类')
  await category.getByRole('button', { name: '保存', exact: true }).click()
  await category.waitFor({ state: 'hidden' })
  await page.getByText('个人测试分类', { exact: true }).waitFor()

  await page.getByRole('button', { name: '新建链接', exact: true }).click()
  const link = page.getByRole('dialog', { name: '新建链接' })
  await link.getByLabel('分类', { exact: true }).click()
  await page.getByRole('option', { name: '个人测试分类', exact: true }).click()
  await link.getByLabel('名称', { exact: true }).fill('个人测试书签')
  await link.getByLabel('链接', { exact: true }).fill('https://example.com/private')
  await link.getByRole('button', { name: '保存', exact: true }).click()
  await link.waitFor({ state: 'hidden' })
  await page.getByText('个人测试书签', { exact: true }).waitFor()
  await page.getByRole('link', { name: '返回首页' }).click()
  await page.getByRole('link', { name: /个人测试书签/ }).waitFor()

  const guest = await openPage(t)
  await guest.goto(base)
  await guest.getByRole('heading', { name: '链接目录' }).waitFor()
  assert.equal(await guest.getByRole('link', { name: /个人测试书签/ }).count(), 0)
})


test('a failed navigation request shows a retry action and recovers', async (t) => {
  const page = await openPage(t)
  let available = false
  await page.route('**/api/navigation', (route) => available ? route.continue() : route.fulfill({
    status: 500,
    json: { code: 500, message: '测试请求失败', data: null },
  }))
  await page.goto(base)
  await page.getByText('导航没有加载出来', { exact: true }).waitFor()
  available = true
  await page.getByRole('button', { name: '重试', exact: true }).click()
  await page.getByRole('link', { name: /Wikipedia/ }).waitFor()
})
