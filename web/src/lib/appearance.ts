// 外观是一份普通 JSON。登录用户存账号，游客存 localStorage。
// index.html 里有一份更短的启动脚本，只负责在 React 出来之前写上 data-*，避免闪一下旧颜色。
// 改字段时两边一起改。

export type PresetId = 'zinc' | 'paper' | 'moss' | 'midnight' | 'rose' | 'sea'
export type ThemeMode = 'light' | 'dark' | 'system'
export type Radius = 'none' | 'sm' | 'md' | 'lg'
export type Density = 'compact' | 'comfortable'
export type CardStyle = 'plain' | 'outline' | 'glass'
export type BannerStyle = 'image' | 'tint' | 'off'
export type BackgroundKind = 'solid' | 'gradient' | 'image'

export type Appearance = {
  preset: PresetId
  mode: ThemeMode
  accent: string
  radius: Radius
  density: Density
  card: CardStyle
  background: BackgroundKind
  backgroundColor: string
  backgroundImage: string
  backgroundBlur: number
  backgroundOverlay: number
  bannerStyle: BannerStyle
  bannerImage: string
  bannerWeather: boolean
}

export const defaultAppearance: Appearance = {
  preset: 'zinc',
  mode: 'system',
  accent: '',
  radius: 'md',
  density: 'comfortable',
  card: 'outline',
  background: 'solid',
  backgroundColor: '',
  backgroundImage: '',
  backgroundBlur: 8,
  backgroundOverlay: 55,
  bannerStyle: 'tint',
  bannerImage: '',
  bannerWeather: false,
}

export const bannerPresets = [
  { image: '', preview: '/banners/alpine-preview.webp', name: '山湖晨光' },
  { image: '/banners/coast.webp', preview: '/banners/coast-preview.webp', name: '雾海松岸' },
  { image: '/banners/sandstone.webp', preview: '/banners/sandstone-preview.webp', name: '砂岩日落' },
  { image: '/banners/orbit.webp', preview: '/banners/orbit-preview.webp', name: '蓝色地平线' },
  { image: '/banners/prism.webp', preview: '/banners/prism-preview.webp', name: '琉璃光带' },
] as const

export const presets: { id: PresetId; label: string; swatch: string }[] = [
  { id: 'zinc', label: '默认', swatch: '#2563eb' },
  { id: 'paper', label: '纸张', swatch: '#3f6f62' },
  { id: 'moss', label: '墨绿', swatch: '#1f7a4d' },
  { id: 'midnight', label: '午夜', swatch: '#6d28d9' },
  { id: 'rose', label: '玫瑰', swatch: '#e11d48' },
  { id: 'sea', label: '海盐', swatch: '#0e7490' },
]

export const accentSwatches = [
  '#ef4444',
  '#f97316',
  '#f59e0b',
  '#eab308',
  '#84cc16',
  '#22c55e',
  '#10b981',
  '#14b8a6',
  '#06b6d4',
  '#0ea5e9',
  '#3b82f6',
  '#2563eb',
  '#6366f1',
  '#8b5cf6',
  '#a855f7',
  '#d946ef',
  '#ec4899',
  '#f43f5e',
  '#78716c',
  '#64748b',
  '#475569',
  '#334155',
  '#1e293b',
  '#0f172a',
]

const STORAGE_KEY = 'nav.appearance'
const GUEST_STORAGE_KEY = 'nav.guestAppearance'

export type StoredAppearance = {
  appearance: Appearance
  source: 'user' | 'site'
  pending?: boolean
}

export function normalizeAppearance(raw: Partial<Appearance> | null | undefined): Appearance {
  const next = { ...defaultAppearance, ...raw }
  if (!presets.some((item) => item.id === next.preset)) next.preset = 'zinc'
  if (next.mode !== 'light' && next.mode !== 'dark' && next.mode !== 'system') next.mode = 'system'
  if (!['none', 'sm', 'md', 'lg'].includes(next.radius)) next.radius = 'md'
  if (next.density !== 'compact' && next.density !== 'comfortable') next.density = 'comfortable'
  if (!['plain', 'outline', 'glass'].includes(next.card)) next.card = 'outline'
  if (!['solid', 'gradient', 'image'].includes(next.background)) next.background = 'solid'
  if (!['image', 'tint', 'off'].includes(next.bannerStyle)) next.bannerStyle = 'tint'
  next.bannerWeather = next.bannerWeather === true
  if (!/^#[0-9a-fA-F]{6}$/.test(next.accent)) next.accent = ''
  const backgroundColor = typeof next.backgroundColor === 'string' ? next.backgroundColor.trim().toLowerCase() : ''
  next.backgroundColor = /^#[0-9a-f]{6}$/.test(backgroundColor) ? backgroundColor : ''
  const bannerImage = typeof next.bannerImage === 'string' ? next.bannerImage.trim() : ''
  const validBannerImage = bannerImage === ''
    || bannerPresets.some(({ image }) => image === bannerImage)
    || bannerImage.startsWith('https://')
    || bannerImage.startsWith('http://')
    || bannerImage.startsWith('data:image/jpeg;base64,')
  next.bannerImage = validBannerImage && bannerImage.length <= 450_000 ? bannerImage : ''
  const backgroundImage = typeof next.backgroundImage === 'string' ? next.backgroundImage.trim() : ''
  const validBackgroundImage = backgroundImage === ''
    || backgroundImage.startsWith('https://')
    || backgroundImage.startsWith('http://')
    || backgroundImage.startsWith('data:image/')
  next.backgroundImage = validBackgroundImage && backgroundImage.length <= 3_500_000 ? backgroundImage : ''
  next.backgroundBlur = clamp(Number(next.backgroundBlur) || 0, 0, 24)
  next.backgroundOverlay = clamp(Number(next.backgroundOverlay) || 0, 0, 90)
  return next
}

export function readStored(): StoredAppearance | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const legacy = localStorage.getItem('theme')
      if (legacy === 'light' || legacy === 'dark' || legacy === 'system') {
        return { appearance: { ...defaultAppearance, mode: legacy }, source: 'site' }
      }
      return null
    }
    const parsed = JSON.parse(raw) as StoredAppearance
    return {
      appearance: normalizeAppearance(parsed.appearance),
      source: parsed.source === 'user' ? 'user' : 'site',
      pending: parsed.pending === true,
    }
  } catch {
    return null
  }
}

export function writeStored(appearance: Appearance, source: 'user' | 'site', pending = false) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ appearance, source, pending }))
    localStorage.setItem('theme', appearance.mode)
  } catch {
    // 浏览器禁用存储或大图超出配额时，本次外观仍然生效，只是无法跨刷新记住。
  }
}

export function readGuestAppearance(): Appearance | null {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY)
    return raw ? normalizeAppearance(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export function writeGuestAppearance(appearance: Appearance) {
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(appearance))
  } catch {
    // 当前会话仍可使用。
  }
}

export function clearStoredAppearance() {
  localStorage.removeItem(STORAGE_KEY)
  localStorage.removeItem('theme')
}

export function resolveMode(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'system') return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  return mode
}

export function accentForeground(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16)
  const red = (value >> 16) & 255
  const green = (value >> 8) & 255
  const blue = value & 255
  const luma = (red * 299 + green * 587 + blue * 114) / 1000
  return luma > 160 ? '#18181b' : '#ffffff'
}

function backgroundForeground(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16)
  const [red, green, blue] = [16, 8, 0].map((shift) => {
    const channel = ((value >> shift) & 255) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue
  return luminance > 0.179 ? '#000000' : '#ffffff'
}

// 把外观写到 <html> 上。颜色本身在 index.css 里按 data-preset 切换。
export function applyAppearance(appearance: Appearance) {
  const root = document.documentElement
  const look = normalizeAppearance(appearance)
  root.dataset.preset = look.preset
  root.dataset.radius = look.radius
  root.dataset.density = look.density
  root.dataset.card = look.card
  root.dataset.bg = look.background
  if (look.accent) {
    root.dataset.accent = 'custom'
    root.style.setProperty('--accent-custom', look.accent)
    root.style.setProperty('--accent-foreground-custom', accentForeground(look.accent))
  } else {
    delete root.dataset.accent
    root.style.removeProperty('--accent-custom')
    root.style.removeProperty('--accent-foreground-custom')
  }
  if (look.background === 'solid' && look.backgroundColor) {
    root.dataset.customBackground = ''
    root.style.setProperty('--background-custom', look.backgroundColor)
    root.style.setProperty('--background-custom-foreground', backgroundForeground(look.backgroundColor))
  } else {
    delete root.dataset.customBackground
    root.style.removeProperty('--background-custom')
    root.style.removeProperty('--background-custom-foreground')
  }
  if (look.background === 'image' && look.backgroundImage) {
    root.style.setProperty('--bg-image', `url(${JSON.stringify(look.backgroundImage)})`)
    root.style.setProperty('--bg-blur', `${look.backgroundBlur}px`)
    root.style.setProperty('--bg-overlay', String(look.backgroundOverlay / 100))
  } else {
    root.style.removeProperty('--bg-image')
    root.style.removeProperty('--bg-blur')
    root.style.removeProperty('--bg-overlay')
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}
