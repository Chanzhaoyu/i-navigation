export function safeRedirect(value: unknown, origin: string): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return
  try {
    const url = new URL(value, origin)
    if (url.origin !== origin || url.pathname === '/admin/login') return
    return url.pathname + url.search + url.hash
  } catch {
    return
  }
}
