const BASE = 'http://127.0.0.1:4317'
const routes = ['/', '/calendar', '/changelog', '/apps', '/me', '/admin/links', '/admin/categories', '/admin/tags', '/admin/calendar', '/admin/transfer', '/admin/settings']
const sizes = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
]

const task = await taskSpace('isee audit')
const page = task.page('p1')
const out = []

for (const theme of ['light', 'dark']) {
  for (const size of sizes) {
    await page.cdp('Emulation.setDeviceMetricsOverride', {
      width: size.width, height: size.height, deviceScaleFactor: 1, mobile: size.name === 'mobile',
    })
    await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: size.name === 'mobile', maxTouchPoints: 5 })
    for (const route of routes) {
      await page.goto(BASE + route, { timeout: 40000 })
      await page.evaluate((t) => {
        const root = document.documentElement
        root.classList.toggle('dark', t === 'dark')
        try {
          const raw = JSON.parse(localStorage.getItem('nav.appearance') || 'null')
          if (raw) { raw.appearance.mode = t; localStorage.setItem('nav.appearance', JSON.stringify(raw)) }
          const guest = JSON.parse(localStorage.getItem('nav.guestAppearance') || 'null')
          if (guest) { guest.mode = t; localStorage.setItem('nav.guestAppearance', JSON.stringify(guest)) }
        } catch {}
      }, theme)
      await page.reload({ timeout: 40000 })
      await page.waitForFunction(() => document.documentElement !== null && document.body !== null, undefined, { timeout: 20000 })
      await page.waitForTimeout(1400)
      await page.evaluate((t) => document.documentElement.classList.toggle('dark', t === 'dark'), theme)
      await page.waitForTimeout(250)

      const report = await page.evaluate(() => {
        const parse = (str) => {
          const m = str.match(/oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\)/)
          if (m) return { type: 'oklch', l: +m[1], c: +m[2], h: +m[3], a: m[4] ? (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]) : 1 }
          const r = str.match(/rgba?\(([\d.]+),?\s*([\d.]+),?\s*([\d.]+)(?:,?\s*([\d.]+))?\)/)
          if (r) return { type: 'rgb', r: +r[1], g: +r[2], b: +r[3], a: r[4] !== undefined ? +r[4] : 1 }
          return null
        }
        const oklchToRgb = ({ l, c, h }) => {
          const hr = h * Math.PI / 180
          const a = c * Math.cos(hr), b = c * Math.sin(hr)
          const l_ = l + 0.3963377774 * a + 0.2158037573 * b
          const m_ = l - 0.1055613458 * a - 0.0638541728 * b
          const s_ = l - 0.0894841775 * a - 1.2914855480 * b
          const L = l_ ** 3, M = m_ ** 3, S = s_ ** 3
          const enc = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)
          return [
            enc(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S),
            enc(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S),
            enc(-0.0041960863 * L - 0.7034186147 * M + 1.7076147010 * S),
          ]
        }
        const toRGB = (str) => {
          const p = parse(str)
          if (!p) return null
          return p.type === 'oklch' ? oklchToRgb(p) : [p.r, p.g, p.b]
        }
        const lum = ([r, g, b]) => {
          const f = (v) => { v = Math.min(255, Math.max(0, v)) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
        }
        const ratio = (a, b) => { const L1 = lum(a), L2 = lum(b); const [hi, lo] = L1 > L2 ? [L1, L2] : [L2, L1]; return (hi + 0.05) / (lo + 0.05) }
        const bgOf = (el) => {
          let n = el
          while (n && n !== document.documentElement) {
            const c = getComputedStyle(n).backgroundColor
            const p = parse(c)
            if (p && p.a > 0.5) return toRGB(c)
            n = n.parentElement
          }
          return toRGB(getComputedStyle(document.body).backgroundColor) || [255, 255, 255]
        }
        const contrast = []
        const seen = new Set()
        document.querySelectorAll('p,h1,h2,h3,h4,span,a,time,label,kbd,button,div,th,td').forEach((el) => {
          const text = (el.textContent || '').trim()
          if (!text || el.children.length) return
          const cs = getComputedStyle(el)
          if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return
          const r = el.getBoundingClientRect()
          if (r.width < 2 || r.height < 2) return
          const key = cs.color + '|' + cs.fontSize + '|' + text.slice(0, 8)
          if (seen.has(key)) return
          seen.add(key)
          const fg = toRGB(cs.color)
          if (!fg) return
          const cr = ratio(fg, bgOf(el))
          const size = parseFloat(cs.fontSize)
          const weight = +cs.fontWeight || 400
          const large = size >= 24 || (size >= 18.66 && weight >= 700)
          if (cr < (large ? 3 : 4.5)) contrast.push({ text: text.slice(0, 18), cr: +cr.toFixed(2), size: +size.toFixed(1) })
        })

        const effectiveBox = (el) => {
          const r0 = el.getBoundingClientRect()
          const cx0 = r0.x + r0.width / 2
          const cy0 = r0.y + r0.height / 2
          const inView = cy0 > 0 && cy0 < innerHeight && cx0 > 0 && cx0 < innerWidth
          if (!inView) el.scrollIntoView({ block: 'center', inline: 'nearest' })
          const r = el.getBoundingClientRect()
          const cx = r.x + r.width / 2
          const cy = r.y + r.height / 2
          const owns = (x, y) => {
            const t = document.elementFromPoint(x, y)
            return !!t && (t === el || el.contains(t))
          }
          const ray = (dx, dy) => { let d = 0; while (d < 40 && owns(cx + dx * (d + 1), cy + dy * (d + 1))) d++; return d }
          const w = r.width + ray(-1, 0) + ray(1, 0)
          const h = r.height + ray(0, -1) + ray(0, 1)
          return { w, h, scrolled: !inView }
        }
        const scrollBack = scrollY
        const targets = []
        document.querySelectorAll('button,a,[role="button"],summary,input[type=checkbox],[data-slot="switch"]').forEach((el) => {
          const r = el.getBoundingClientRect()
          if (r.width < 1 || r.height < 1) return
          const cs = getComputedStyle(el)
          if (cs.visibility === 'hidden' || cs.display === 'none') return
          if (r.height >= 24 && r.width >= 16) return
          const box = effectiveBox(el)
          if (box.w < 16 || box.h < 24) targets.push({ w: Math.round(box.w), h: Math.round(box.h), txt: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 16) })
        })
        window.scrollTo(0, scrollBack)

        const clipped = []
        document.querySelectorAll('h1,h2,h3,p,span,a').forEach((el) => {
          if (el.children.length) return
          const cs = getComputedStyle(el)
          if (cs.overflow === 'visible' || cs.textOverflow === 'ellipsis') return
          if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) clipped.push((el.textContent || '').slice(0, 18))
        })

        const root = document.documentElement
        const clientW = root.clientWidth
        window.scrollTo(1, window.scrollY)
        const canScrollX = window.scrollX > 0
        window.scrollTo(0, window.scrollY)
        const over = canScrollX ? root.scrollWidth - clientW : 0
        const wide = over > 0
          ? [...document.querySelectorAll('*')].filter((el) => {
              const b = el.getBoundingClientRect()
              return b.width > 0 && b.right > clientW + 1
            }).slice(0, 6).map((el) => ({ tag: el.tagName, cls: String(el.className).slice(0, 44), right: Math.round(el.getBoundingClientRect().right) }))
          : []
        return {
          overflowX: root ? over : -1,
          wide,
          contrast: contrast.slice(0, 6),
          contrastCount: contrast.length,
          smallTargets: targets.slice(0, 6),
          smallTargetCount: targets.length,
          clipped: clipped.slice(0, 4),
          cards: document.querySelectorAll('.nav-card').length,
        }
      })
      out.push({ theme, size: size.name, route, ...report })
    }
  }
}

await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: false })
await page.cdp('Emulation.clearDeviceMetricsOverride', {})
const fs = await import('node:fs/promises')
await fs.writeFile('/tmp/audit-report.json', JSON.stringify(out, null, 1))
const bad = out.filter(r => r.contrastCount || r.overflowX || r.clipped.length || r.smallTargetCount)
console.log(`路由 ${out.length} 项，问题 ${bad.length} 项`)
for (const b of bad) console.log(b.theme, b.size, b.route, `contrast=${b.contrastCount}`, `overflow=${b.overflowX}`, `clipped=${b.clipped.length}`, `targets=${b.smallTargetCount}`)
await task.finish({ keep: [] })
