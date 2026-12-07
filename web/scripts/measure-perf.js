const URLS = ['http://127.0.0.1:8793/', 'http://127.0.0.1:8794/']

const task = await taskSpace('perf measure')
const page = task.page('p1')
const results = []

for (const url of URLS) {
  const client = await page.cdp('Network.enable', {})
  void client
  await page.cdp('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  })
  await page.cdp('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

  await page.cdp('Network.clearBrowserCache', {})
  await page.goto('about:blank')
  await page.goto(url, { timeout: 90000 })
  await page.waitForFunction(() => document.querySelectorAll('.nav-card').length > 0, undefined, { timeout: 60000 })
  await page.waitForTimeout(1500)

  const m = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0]
    const paint = Object.fromEntries(performance.getEntriesByType('paint').map(p => [p.name, Math.round(p.startTime)]))
    const lcp = performance.getEntriesByType('largest-contentful-paint').slice(-1)[0]
    const res = performance.getEntriesByType('resource')
    const sum = k => res.reduce((s, r) => s + (r[k] || 0), 0)
    const longTasks = performance.getEntriesByType('longtask') || []
    return {
      fcp: paint['first-contentful-paint'],
      lcp: lcp ? Math.round(lcp.startTime) : null,
      domContentLoaded: Math.round(nav.domContentLoadedEventEnd),
      load: Math.round(nav.loadEventEnd),
      requests: res.length + 1,
      transferredKB: Math.round((sum('encodedBodySize') + nav.encodedBodySize) / 1024),
      decodedKB: Math.round((sum('decodedBodySize') + nav.decodedBodySize) / 1024),
      longTasks: longTasks.length,
      tbtMs: Math.round(longTasks.reduce((s, t) => s + Math.max(0, t.duration - 50), 0)),
      cards: document.querySelectorAll('.nav-card').length,
    }
  })
  results.push({ url, ...m })
  await page.cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
  await page.cdp('Emulation.setCPUThrottlingRate', { rate: 1 })
}

console.log(JSON.stringify(results, null, 1))
await page.cdp('Emulation.clearDeviceMetricsOverride', {})
await task.finish({ keep: [] })
