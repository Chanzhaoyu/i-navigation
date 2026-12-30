import { clearStoredAppearance, type Appearance } from './appearance.ts'
import type {
  CalendarEvent,
  CalendarFeed,
  Branding,
  Category,
  CategoryInput,
  ChangelogEntry,
  ChangelogInput,
  Envelope,
  FeedItem,
  LinkInput,
  LinkRecord,
  LoginResult,
  LoginSession,
  Poetry,
  PublicCategory,
  Tag,
  TransferResult,
  User,
  WeatherPlace,
  WidgetData,
  WidgetPreferences,
} from '@/lib/types'

const TOKEN_KEY = 'nav.token'
export const AUTH_CHANGED_EVENT = 'nav:auth-changed'

const API_BASE = (import.meta.env?.VITE_API_BASE ?? '').replace(/\/+$/, '')

function apiUrl(path: string) {
  return API_BASE ? `${API_BASE}${path}` : path
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token)
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT))
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
  clearStoredAppearance()
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT))
}

export class ApiError extends Error {
  status: number
  code: number

  constructor(status: number, code: number, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(apiUrl(path), { ...init, headers })
  let body: Envelope<T> | null = null
  try {
    body = (await response.json()) as Envelope<T>
  } catch {
    body = null
  }

  if (!response.ok || !body || body.code !== 0) {
    if (
      response.status === 401 &&
      token && token === getToken() &&
      !path.endsWith('/api/auth/login') &&
      !path.endsWith('/api/auth/register') &&
      !path.endsWith('/api/me/password')
    ) {
      clearToken()
      if (!window.location.pathname.startsWith('/admin/login')) {
        window.location.assign('/admin/login')
      }
    }
    throw new ApiError(response.status, body?.code ?? response.status, body?.message || '请求失败')
  }
  return body.data
}

type BlobResult = {
  blob: Blob
  filename: string
  originalSize: number
  compressedSize: number
  compressionRatio: number
  skipped: boolean
}

function filenameFromDisposition(value: string | null) {
  if (!value) return ''
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(value)
  if (encoded?.[1]) {
    try {
      return decodeURIComponent(encoded[1])
    } catch {
      return encoded[1]
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(value)
  return plain?.[1] ?? ''
}

function requestBlobWithProgress(
  path: string,
  body: FormData,
  signal: AbortSignal | undefined,
  onUploadProgress?: (percent: number) => void,
) {
  return new Promise<BlobResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', apiUrl(path))
    xhr.responseType = 'blob'
    const token = getToken()
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)

    const cleanup = () => signal?.removeEventListener('abort', abort)
    const abort = () => xhr.abort()
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    signal?.addEventListener('abort', abort, { once: true })

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || event.total <= 0) return
      onUploadProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)))
    }
    xhr.onabort = () => {
      cleanup()
      reject(new DOMException('Aborted', 'AbortError'))
    }
    xhr.onerror = () => {
      cleanup()
      reject(new ApiError(0, 0, '网络连接失败'))
    }
    xhr.onload = async () => {
      cleanup()
      if (xhr.status >= 200 && xhr.status < 300) {
        const originalSize = Number(xhr.getResponseHeader('X-Original-Size'))
        const compressedSize = Number(xhr.getResponseHeader('X-Compressed-Size'))
        const ratioHeader = xhr.getResponseHeader('X-Compression-Ratio')
        const compressionRatio = ratioHeader ? Number(ratioHeader) : 0
        resolve({
          blob: xhr.response as Blob,
          filename: filenameFromDisposition(xhr.getResponseHeader('Content-Disposition')),
          originalSize: Number.isFinite(originalSize) ? originalSize : 0,
          compressedSize: Number.isFinite(compressedSize) ? compressedSize : 0,
          compressionRatio: Number.isFinite(compressionRatio) ? compressionRatio : 0,
          skipped: xhr.getResponseHeader('X-Compression-Skipped') === 'true',
        })
        return
      }
      let body: Envelope<unknown> | null = null
      try {
        body = JSON.parse(await (xhr.response as Blob).text()) as Envelope<unknown>
      } catch {
        body = null
      }
      if (
        xhr.status === 401 &&
        token && token === getToken() &&
        !window.location.pathname.startsWith('/admin/login')
      ) {
        clearToken()
        window.location.assign('/admin/login')
      }
      reject(new ApiError(xhr.status, body?.code ?? xhr.status, body?.message || '处理失败'))
    }
    xhr.send(body)
  })
}

async function download(path: string): Promise<Blob> {
  const headers = new Headers()
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(apiUrl(path), { headers })
  if (!response.ok) {
    if (response.status === 401 && token && token === getToken()) {
      clearToken()
      if (!window.location.pathname.startsWith('/admin/login')) {
        window.location.assign('/admin/login')
      }
    }
    throw new ApiError(response.status, response.status, '下载失败')
  }
  return response.blob()
}

export const api = {
  login(username: string, password: string) {
    return request<LoginResult>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    })
  },
  logout() {
    return request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' })
  },
  sessions() {
    return request<LoginSession[]>('/api/me/sessions')
  },
  revokeSession(id: number) {
    return request<{ id: number }>(`/api/me/sessions/${id}`, { method: 'DELETE' })
  },
  revokeOtherSessions() {
    return request<{ revoked: number }>('/api/me/sessions', { method: 'DELETE' })
  },
  me() {
    return request<User>('/api/auth/me')
  },
  navigation() {
    const prefetchToken = (globalThis as { __navigationPrefetchToken?: string }).__navigationPrefetchToken
    const prefetched = (globalThis as { __navigationPrefetch?: Promise<PublicCategory[] | null> }).__navigationPrefetch
    if (prefetched && prefetchToken === (getToken() ?? '')) {
      ;(globalThis as { __navigationPrefetch?: unknown }).__navigationPrefetch = undefined
      ;(globalThis as { __navigationPrefetchToken?: unknown }).__navigationPrefetchToken = undefined
      return prefetched.then((data) => data ?? request<PublicCategory[]>('/api/navigation'))
    }
    ;(globalThis as { __navigationPrefetch?: unknown }).__navigationPrefetch = undefined
    ;(globalThis as { __navigationPrefetchToken?: unknown }).__navigationPrefetchToken = undefined
    return request<PublicCategory[]>('/api/navigation')
  },
  categories() {
    return request<Category[]>('/api/admin/categories')
  },
  createCategory(input: CategoryInput) {
    return request<Category>('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },
  updateCategory(id: number, input: Partial<CategoryInput>) {
    return request<Category>(`/api/admin/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    })
  },
  deleteCategory(id: number) {
    return request<{ id: number }>(`/api/admin/categories/${id}`, { method: 'DELETE' })
  },
  reorderCategories(ids: number[]) {
    return request<{ ids: number[] }>('/api/admin/reorder/categories', {
      method: 'PUT',
      body: JSON.stringify({ ids }),
    })
  },
  links(categoryId?: number) {
    const query = categoryId ? `?categoryId=${categoryId}` : ''
    return request<LinkRecord[]>(`/api/admin/links${query}`)
  },
  createLink(input: LinkInput) {
    return request<LinkRecord>('/api/admin/links', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },
  updateLink(id: number, input: Partial<LinkInput>) {
    return request<LinkRecord>(`/api/admin/links/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    })
  },
  deleteLink(id: number) {
    return request<{ id: number }>(`/api/admin/links/${id}`, { method: 'DELETE' })
  },
  bulkLinks(ids: number[], action: 'enable' | 'disable' | 'move' | 'delete', categoryId?: number) {
    return request<{ updated: number; deleted: number }>('/api/admin/links/bulk', {
      method: 'POST',
      body: JSON.stringify({ ids, action, categoryId }),
    })
  },
  reorderLinks(ids: number[]) {
    return request<{ ids: number[] }>('/api/admin/reorder/links', {
      method: 'PUT',
      body: JSON.stringify({ ids }),
    })
  },
  register(username: string, password: string) {
    return request<LoginResult>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    })
  },
  registration() {
    return request<{ enabled: boolean }>('/api/settings/registration')
  },
  siteTheme() {
    return request<Appearance>('/api/settings/theme')
  },
  saveSiteTheme(appearance: Appearance) {
    return request<Appearance>('/api/admin/settings/theme', {
      method: 'PUT',
      body: JSON.stringify(appearance),
    })
  },
  preferences() {
    return request<{ saved: boolean; appearance: Appearance }>('/api/me/preferences')
  },
  savePreferences(appearance: Appearance) {
    return request<Appearance>('/api/me/preferences', {
      method: 'PUT',
      body: JSON.stringify(appearance),
    })
  },
  setRegistration(enabled: boolean) {
    return request<{ enabled: boolean }>('/api/admin/settings/registration', {
      method: 'PUT',
      body: JSON.stringify({ enabled }),
    })
  },
  branding() {
    return request<Branding>('/api/settings/branding')
  },
  saveBranding(input: Branding) {
    return request<Branding>('/api/admin/settings/branding', {
      method: 'PUT',
      body: JSON.stringify(input),
    })
  },
  resetBranding() {
    return request<Branding>('/api/admin/settings/branding', { method: 'DELETE' })
  },
  exportTransfer(format: 'json' | 'html') {
    return download(`/api/admin/transfer/export?format=${format}`)
  },
  importTransfer(format: 'json' | 'html', content: string) {
    return request<TransferResult>('/api/admin/transfer/import', {
      method: 'POST',
      body: JSON.stringify({ format, content }),
    })
  },
  updateProfile(input: { displayName: string; icon: string }) {
    return request<User>('/api/me/profile', {
      method: 'PUT',
      body: JSON.stringify(input),
    })
  },
  users() {
    return request<User[]>('/api/admin/users')
  },
  createUser(input: { username: string; password: string; role: 'admin' | 'user' }) {
    return request<User>('/api/admin/users', { method: 'POST', body: JSON.stringify(input) })
  },
  deleteUser(id: number) {
    return request<{ id: number }>(`/api/admin/users/${id}`, { method: 'DELETE' })
  },
  resetUserPassword(id: number, password: string) {
    return request<{ ok: boolean }>(`/api/admin/users/${id}/password`, {
      method: 'PUT',
      body: JSON.stringify({ password }),
    })
  },
  changelog() {
    return request<ChangelogEntry[]>('/api/changelog')
  },
  adminChangelog() {
    return request<ChangelogEntry[]>('/api/admin/changelog')
  },
  createChangelog(input: ChangelogInput) {
    return request<ChangelogEntry>('/api/admin/changelog', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },
  updateChangelog(id: number, input: Partial<ChangelogInput>) {
    return request<ChangelogEntry>(`/api/admin/changelog/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    })
  },
  setChangelogPublished(id: number, published: boolean) {
    return request<ChangelogEntry>(`/api/admin/changelog/${id}/publish`, {
      method: 'PUT',
      body: JSON.stringify({ published }),
    })
  },
  deleteChangelog(id: number) {
    return request<{ id: number }>(`/api/admin/changelog/${id}`, { method: 'DELETE' })
  },
  tags() {
    return request<Tag[]>('/api/tags')
  },
  adminTags() {
    return request<Tag[]>('/api/admin/tags')
  },
  createAdminTag(input: { name: string; url: string; icon?: string; enabled?: boolean }) {
    return request<Tag>('/api/admin/tags', { method: 'POST', body: JSON.stringify(input) })
  },
  updateAdminTag(id: number, input: Partial<{ name: string; url: string; icon: string; enabled: boolean }>) {
    return request<Tag>(`/api/admin/tags/${id}`, { method: 'PUT', body: JSON.stringify(input) })
  },
  deleteAdminTag(id: number) {
    return request<{ id: number }>(`/api/admin/tags/${id}`, { method: 'DELETE' })
  },
  reorderAdminTags(ids: number[]) {
    return request<{ ids: number[] }>('/api/admin/reorder/tags', { method: 'PUT', body: JSON.stringify({ ids }) })
  },
  myTags() {
    return request<Tag[]>('/api/me/tags')
  },
  createMyTag(input: { name: string; url: string; icon?: string; enabled?: boolean }) {
    return request<Tag>('/api/me/tags', { method: 'POST', body: JSON.stringify(input) })
  },
  updateMyTag(id: number, input: Partial<{ name: string; url: string; icon: string; enabled: boolean }>) {
    return request<Tag>(`/api/me/tags/${id}`, { method: 'PUT', body: JSON.stringify(input) })
  },
  deleteMyTag(id: number) {
    return request<{ id: number }>(`/api/me/tags/${id}`, { method: 'DELETE' })
  },
  myCategories() {
    return request<Category[]>('/api/me/categories')
  },
  createMyCategory(input: CategoryInput) {
    return request<Category>('/api/me/categories', { method: 'POST', body: JSON.stringify(input) })
  },
  updateMyCategory(id: number, input: Partial<CategoryInput>) {
    return request<Category>(`/api/me/categories/${id}`, { method: 'PUT', body: JSON.stringify(input) })
  },
  deleteMyCategory(id: number) {
    return request<{ id: number }>(`/api/me/categories/${id}`, { method: 'DELETE' })
  },
  myLinks() {
    return request<LinkRecord[]>('/api/me/links')
  },
  createMyLink(input: LinkInput) {
    return request<LinkRecord>('/api/me/links', { method: 'POST', body: JSON.stringify(input) })
  },
  updateMyLink(id: number, input: Partial<LinkInput>) {
    return request<LinkRecord>(`/api/me/links/${id}`, { method: 'PUT', body: JSON.stringify(input) })
  },
  savePrivateNote(id: number, body: string) {
    return request<{ id: number }>(`/api/me/links/${id}/note`, {
      method: 'PUT',
      body: JSON.stringify({ body }),
    })
  },
  saveParamValues(id: number, values: Record<string, string>) {
    return request<{ id: number }>(`/api/me/links/${id}/params`, {
      method: 'PUT',
      body: JSON.stringify({ values }),
    })
  },
  favorites() {
    return request<{ ids: number[] }>('/api/me/favorites')
  },
  widgetPreferences() {
    return request<WidgetPreferences>('/api/me/widgets')
  },
  saveWidgetPreferences(input: WidgetPreferences) {
    return request<WidgetPreferences>('/api/me/widgets', {
      method: 'PUT',
      body: JSON.stringify(input),
    })
  },
  widgetData() {
    return request<WidgetData>('/api/me/widgets/data')
  },
  searchWeather(query: string) {
    return request<WeatherPlace[]>(`/api/me/widgets/weather/search?q=${encodeURIComponent(query)}`)
  },
  poetry() {
    return request<Poetry>('/api/poetry/random', { cache: 'no-store' })
  },
  compressStatus() {
    return request<{
      video: boolean
      version?: string
      encoders?: { h264: boolean; vp9: boolean }
      maxUploadBytes?: number
      message?: string
      gif?: boolean
      gifVersion?: string
      gifLossy?: boolean
      gifMessage?: string
      maxGifUploadBytes?: number
    }>('/api/tools/compress/status')
  },
  compressVideo(input: {
    file: File
    quality: number
    width: number
    height: number
    fps: number
    format: 'mp4' | 'webm'
    audio: 'compressed' | 'high' | 'mute'
    start: number
    duration: number
  }, signal?: AbortSignal, onUploadProgress?: (percent: number) => void) {
    const body = new FormData()
    body.set('file', input.file)
    body.set('quality', String(input.quality))
    body.set('width', String(input.width))
    body.set('height', String(input.height))
    body.set('fps', String(input.fps))
    body.set('format', input.format)
    body.set('audio', input.audio)
    body.set('start', String(input.start))
    body.set('duration', String(input.duration))
    return requestBlobWithProgress('/api/tools/compress/video', body, signal, onUploadProgress)
  },
  compressGif(input: {
    file: File
    colors: number
    lossy: number
    width: number
    height: number
  }, signal?: AbortSignal, onUploadProgress?: (percent: number) => void) {
    const body = new FormData()
    body.set('file', input.file)
    body.set('colors', String(input.colors))
    body.set('lossy', String(input.lossy))
    body.set('width', String(input.width))
    body.set('height', String(input.height))
    return requestBlobWithProgress('/api/tools/compress/gif', body, signal, onUploadProgress)
  },
  recordVisit(linkId: number) {
    return request<{ linkId: number }>('/api/me/visits', {
      method: 'POST',
      keepalive: true,
      body: JSON.stringify({ linkId }),
    })
  },
  clearVisits() {
    return request<{ deleted: number }>('/api/me/visits', { method: 'DELETE' })
  },
  deleteVisit(linkId: number) {
    return request<{ linkId: number }>(`/api/me/visits/${linkId}`, { method: 'DELETE' })
  },
  addFavorite(linkId: number) {
    return request<{ linkId: number }>('/api/me/favorites', {
      method: 'POST',
      body: JSON.stringify({ linkId }),
    })
  },
  removeFavorite(linkId: number) {
    return request<{ linkId: number }>('/api/me/favorites', {
      method: 'DELETE',
      body: JSON.stringify({ linkId }),
    })
  },
  deleteMyLink(id: number) {
    return request<{ id: number }>(`/api/me/links/${id}`, { method: 'DELETE' })
  },
  bulkMyLinks(ids: number[], action: 'enable' | 'disable' | 'move' | 'delete', categoryId?: number) {
    return request<{ updated: number; deleted: number }>('/api/me/links/bulk', {
      method: 'POST',
      body: JSON.stringify({ ids, action, categoryId }),
    })
  },
  hidden() {
    return request<{ categories: number[]; tags: number[] }>('/api/me/hidden')
  },
  catalog() {
    return request<{ categories: Category[]; tags: Tag[] }>('/api/me/catalog')
  },
  setHidden(kind: 'category' | 'tag', target: number | 'all', hidden: boolean) {
    return request<{ ok: boolean }>('/api/me/hidden', {
      method: hidden ? 'POST' : 'DELETE',
      body: JSON.stringify(target === 'all' ? { kind, all: true } : { kind, itemId: target }),
    })
  },
  calendar(year: number) {
    return request<{ events: CalendarEvent[]; items: FeedItem[] }>(`/api/calendar?year=${year}`)
  },
  countdowns() {
    return request<CalendarEvent[]>('/api/calendar/countdowns')
  },
  myEvents() {
    return request<CalendarEvent[]>('/api/me/events')
  },
  createMyEvent(input: Partial<CalendarEvent> & { title: string; kind: string }) {
    return request<CalendarEvent>('/api/me/events', { method: 'POST', body: JSON.stringify(input) })
  },
  updateMyEvent(id: number, input: Partial<CalendarEvent> & { title: string; kind: string }) {
    return request<CalendarEvent>(`/api/me/events/${id}`, { method: 'PUT', body: JSON.stringify(input) })
  },
  deleteMyEvent(id: number) {
    return request<{ id: number }>(`/api/me/events/${id}`, { method: 'DELETE' })
  },
  dismissEvent(id: number) {
    return request<{ id: number }>(`/api/me/events/${id}/dismiss`, { method: 'POST' })
  },
  undismissEvent(id: number) {
    return request<{ id: number }>(`/api/me/events/${id}/dismiss`, { method: 'DELETE' })
  },
  adminEvents() {
    return request<CalendarEvent[]>('/api/admin/events')
  },
  createAdminEvent(input: Partial<CalendarEvent> & { title: string; kind: string }) {
    return request<CalendarEvent>('/api/admin/events', { method: 'POST', body: JSON.stringify(input) })
  },
  updateAdminEvent(id: number, input: Partial<CalendarEvent> & { title: string; kind: string }) {
    return request<CalendarEvent>(`/api/admin/events/${id}`, { method: 'PUT', body: JSON.stringify(input) })
  },
  deleteAdminEvent(id: number) {
    return request<{ id: number }>(`/api/admin/events/${id}`, { method: 'DELETE' })
  },
  feeds() {
    return request<CalendarFeed[]>('/api/admin/feeds')
  },
  createFeed(input: { name: string; url: string; kind: string }) {
    return request<CalendarFeed>('/api/admin/feeds', { method: 'POST', body: JSON.stringify(input) })
  },
  syncFeed(id: number) {
    return request<{ id: number }>(`/api/admin/feeds/${id}/sync`, { method: 'POST' })
  },
  deleteFeed(id: number) {
    return request<{ id: number }>(`/api/admin/feeds/${id}`, { method: 'DELETE' })
  },
  changePassword(current: string, next: string) {
    return request<LoginResult>('/api/me/password', {
      method: 'PUT',
      body: JSON.stringify({ current, next }),
    })
  },
  reorderMyCategories(ids: number[]) {
    return request<{ ids: number[] }>('/api/me/reorder/categories', {
      method: 'PUT',
      body: JSON.stringify({ ids }),
    })
  },
  reorderMyTags(ids: number[]) {
    return request<{ ids: number[] }>('/api/me/reorder/tags', {
      method: 'PUT',
      body: JSON.stringify({ ids }),
    })
  },
}
