export function isHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export function linkAddressError(raw: string) {
  const url = raw.trim()
  if (!url) return '请填写链接地址'
  if ([...url].length > 2048) return '链接地址最多 2048 个字'
  const expanded = url.replace(/\{\{[A-Za-z_][A-Za-z0-9_]*\}\}/g, 'x')
  if (expanded.includes('{{') || expanded.includes('}}')) return '模板变量格式有误，例如 {{id}}'
  if (!/^https?:\/\/[^/\s?#]/i.test(expanded) || !isHttpUrl(expanded)) return '请填写完整的 http:// 或 https:// 地址'
}

export function addressOf(value: string) {
  try {
    const url = new URL(value)
    const path = `${url.pathname === '/' ? '' : url.pathname}${url.search}${url.hash}`
    return `${url.host}${path}`
  } catch {
    return value
  }
}

export function hostnameOf(value: string) {
  try {
    return new URL(value).hostname.replace(/^www\./, '')
  } catch {
    return value
  }
}

const tones = [
  'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100',
  'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100',
  'bg-sky-100 text-sky-950 dark:bg-sky-950 dark:text-sky-100',
  'bg-rose-100 text-rose-950 dark:bg-rose-950 dark:text-rose-100',
  'bg-violet-100 text-violet-950 dark:bg-violet-950 dark:text-violet-100',
]

export function letterTone(name: string) {
  let hash = 0
  for (const char of name) hash = (hash + char.charCodeAt(0)) % tones.length
  return tones[hash] ?? tones[0]
}
