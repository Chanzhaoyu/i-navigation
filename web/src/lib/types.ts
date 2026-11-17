// 这些类型对应 Go 的 DTO（internal/model/dto.go）。
// JSON 用 camelCase，和后端的 json 标签一致。
// 没有用 orval 生成客户端：接口很少，手写更适合对照着读。说明见 README。

export type User = {
  id: number
  username: string
  displayName: string
  icon: string
  role: 'admin' | 'user'
  createdAt: string
}

export type Branding = {
  name: string
  icon: string
}

export type LoginResult = {
  token: string
  user: User
}

export type Category = {
  id: number
  name: string
  icon: string
  sort: number
  enabled: boolean
  ownerId: number | null
  linkCount: number
  createdAt: string
  updatedAt: string
}

export type LinkEnv = {
  id: number
  name: string
  url: string
  color: string
  isDefault: boolean
  sort: number
}

export type LinkParam = {
  key: string
  label: string
  defaultValue: string
  type: 'text' | 'number' | 'select' | string
  options: string[]
  required: boolean
  sort: number
}

export type LinkRecord = {
  id: number
  categoryId: number
  categoryName: string
  name: string
  url: string
  description: string
  publicNote: string
  icon: string
  sort: number
  enabled: boolean
  ownerId: number | null
  envs: LinkEnv[]
  params: LinkParam[]
  createdAt: string
  updatedAt: string
}

export type PublicLink = {
  id: number
  name: string
  url: string
  description: string
  publicNote: string
  privateNote: string
  icon: string
  sort: number
  ownerId: number | null
  envs: LinkEnv[]
  params: LinkParam[]
  paramValues: Record<string, string>
}

export type PublicCategory = {
  id: number
  name: string
  icon: string
  sort: number
  ownerId: number | null
  links: PublicLink[]
}

export type Tag = {
  id: number
  ownerId: number | null
  name: string
  url: string
  icon: string
  sort: number
  enabled: boolean
}

export type Quote = {
  text: string
  from: string
  source: string
  date: string
}

export type CalendarEvent = {
  id: number
  ownerId: number | null
  title: string
  notes: string
  kind: 'birthday' | 'todo' | 'event'
  allDay: boolean
  eventDate: string
  startTime: string
  endTime: string
  repeatYearly: boolean
  countdown: boolean
  remindBeforeMinutes: number
  reminderMinutes: number[]
  calendar: 'gregorian' | 'lunar'
  month: number
  day: number
}

export type FeedItem = {
  id: number
  feedId: number
  date: string
  title: string
  isOff: boolean | null
}

export type ChangelogEntry = {
  id: number
  version: string
  title: string
  summary: string
  body: string
  published: boolean
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export type ChangelogInput = {
  version: string
  title: string
  summary: string
  body: string
}

export type CalendarFeed = {
  id: number
  name: string
  url: string
  kind: string
  builtin: boolean
  enabled: boolean
  lastError: string
}

export type CategoryInput = {
  name: string
  icon: string
  enabled: boolean
}

export type LinkInput = {
  categoryId: number
  name: string
  url: string
  description: string
  publicNote?: string
  icon: string
  enabled: boolean
  envs?: { name: string; url: string; color: string; isDefault: boolean }[]
  params?: { key: string; label: string; defaultValue: string; type: string; options: string[]; required: boolean }[]
}

export type Envelope<T> = {
  code: number
  message: string
  data: T
}

export type TransferResult = {
  categoriesCreated: number
  categoriesReused: number
  linksCreated: number
  linksSkipped: number
  tagsCreated: number
  tagsSkipped: number
}

export type WidgetType = 'weather' | 'rss' | 'todo' | 'recent' | 'random'

export type WidgetSettings = {
  location?: string
  latitude?: number
  longitude?: number
  rssUrl?: string
}

export type WidgetPreference = {
  type: WidgetType
  enabled: boolean
  settings: WidgetSettings
}

export type WidgetPreferences = {
  items: WidgetPreference[]
}

export type WeatherWidget = {
  location: string
  condition: string
  temperature: number
  high: number
  low: number
  isDay: boolean
  updatedAt: string
}

export type RSSWidget = {
  title: string
  items: { title: string; url: string; published: string }[]
}

export type WidgetLink = {
  id: number
  name: string
  url: string
  description: string
  icon: string
  sort: number
  ownerId: number | null
  categoryName: string
  envs: LinkEnv[]
  params: LinkParam[]
  paramValues: Record<string, string>
}

export type WidgetData = {
  weather: WeatherWidget | null
  weatherError: string
  rss: RSSWidget | null
  rssError: string
  todos: CalendarEvent[]
  recent: WidgetLink[]
  favorites: WidgetLink[]
}

export type WeatherPlace = {
  name: string
  admin1: string
  country: string
  latitude: number
  longitude: number
}

export type LoginSession = {
  id: number
  userAgent: string
  ip: string
  createdAt: string
  lastSeenAt: string
  expiresAt: string
  current: boolean
}
