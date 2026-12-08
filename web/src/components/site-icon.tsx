import { Braces, ChartNoAxesColumn, Link2, Monitor, PanelsTopLeft, Server, Smartphone } from 'lucide-react'
import { createElement, useEffect, useState } from 'react'

import { lucideIcon } from '@/components/lucide-catalog'
import { letterTone } from '@/lib/format'
import { cn } from '@/lib/utils'

let remoteIconsAllowed = typeof window === 'undefined'
const listeners = new Set<() => void>()
// 同一个站点图标 404 一次后就不再为每条链接重复请求。
const failedOrigins = new Set<string>()

function allowRemoteIcons() {
  if (remoteIconsAllowed) return
  remoteIconsAllowed = true
  for (const notify of listeners) notify()
  listeners.clear()
}

if (typeof window !== 'undefined' && !remoteIconsAllowed) {
  if (document.readyState === 'complete') queueMicrotask(allowRemoteIcons)
  else window.addEventListener('load', allowRemoteIcons, { once: true })
}

export function useRemoteIconsReady() {
  const [ready, setReady] = useState(remoteIconsAllowed)
  useEffect(() => {
    if (ready) return
    const notify = () => setReady(true)
    listeners.add(notify)
    if (remoteIconsAllowed) notify()
    return () => { listeners.delete(notify) }
  }, [ready])
  return ready
}

export type ParsedIcon =
  | { kind: 'lucide'; name: string }
  | { kind: 'emoji'; text: string }
  | { kind: 'favicon' }
  | { kind: 'image'; src: string }
  | { kind: 'empty' }

export function parseIcon(raw: string | undefined | null): ParsedIcon {
  const value = (raw ?? '').trim()
  if (!value || value === 'favicon') return value === 'favicon' ? { kind: 'favicon' } : { kind: 'empty' }
  if (value.startsWith('lucide:')) return { kind: 'lucide', name: value.slice('lucide:'.length) }
  if (value.startsWith('emoji:')) return { kind: 'emoji', text: value.slice('emoji:'.length) || '✦' }
  if (value.startsWith('url:')) return { kind: 'image', src: value.slice('url:'.length) }
  if (
    value.startsWith('http://') ||
    value.startsWith('https://') ||
    value.startsWith('data:image/') ||
    value.startsWith('/')
  ) {
    return { kind: 'image', src: value }
  }
  return { kind: 'emoji', text: value }
}

export function faviconSrc(url: string) {
  try {
    return `${new URL(url).origin}/favicon.ico`
  } catch {
    return ''
  }
}

type AppIconProps = {
  name?: string
  icon?: string
  url?: string
  linkFallback?: boolean
  className?: string
}

export function AppIcon({ name = '', icon = '', url, className, linkFallback }: AppIconProps) {
  const parsed = parseIcon(icon)
  const [failedSrc, setFailedSrc] = useState('')
  const remoteReady = useRemoteIconsReady()
  const box = cn(
    'grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-secondary text-lg leading-none',
    className,
  )

  if (parsed.kind === 'lucide') {
    const Icon = lucideIcon(parsed.name)
    if (Icon) {
      return (
        <span className={box}>
          {createElement(Icon, { className: 'size-[58%]' })}
        </span>
      )
    }
    if (!linkFallback) {
      return (
        <span className={cn(box, 'text-sm font-semibold', letterTone(name || '?'))}>
          <Letter name={name} />
        </span>
      )
    }
  }

  if (parsed.kind === 'emoji') {
    return <span className={box}>{parsed.text}</span>
  }

  const src =
    parsed.kind === 'image' ? parsed.src : parsed.kind === 'favicon' || (parsed.kind === 'empty' && url) ? (url ? faviconSrc(url) : '') : ''

  const isRemote = /^https?:\/\//i.test(src)
  const origin = isRemote ? (() => {
    try { return new URL(src).origin } catch { return '' }
  })() : ''
  if (!src || failedSrc === src || (isRemote && (!remoteReady || (origin !== '' && failedOrigins.has(origin))))) {
    const symbol = linkFallback && linkSymbols.find(({ match }) => match.test(name))
    if (linkFallback) {
      const Icon = symbol ? symbol.icon : Link2
      return <span aria-hidden="true" className={cn(box, 'link-symbol')}><Icon /></span>
    }
    return (
      <span className={cn(box, 'text-sm font-semibold', letterTone(name || '?'))}>
        <Letter name={name} />
      </span>
    )
  }

  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      fetchPriority="low"
      referrerPolicy="no-referrer"
      className={cn(box, 'object-contain p-1.5')}
      onError={() => {
        setFailedSrc(src)
        if (origin) failedOrigins.add(origin)
      }}
    />
  )
}

function Letter({ name }: { name: string }) {
  return <>{(name || '?').slice(0, 1).toUpperCase()}</>
}

const linkSymbols = [
  { match: /swagger|api|接口/i, icon: Braces },
  { match: /client|desktop|客户端|桌面/i, icon: Monitor },
  { match: /idata|数据/i, icon: ChartNoAxesColumn },
  { match: /server|服务端/i, icon: Server },
  { match: /app|mobile|手机|移动/i, icon: Smartphone },
  { match: /admin|管理|control/i, icon: PanelsTopLeft },
]
