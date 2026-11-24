import { Braces, ChartNoAxesColumn, Monitor, PanelsTopLeft, Server, Smartphone } from 'lucide-react'
import { createElement, useState } from 'react'

import { lucideIcon } from '@/components/lucide-catalog'
import { letterTone } from '@/lib/format'
import { cn } from '@/lib/utils'

export type ParsedIcon =
  | { kind: 'lucide'; name: string }
  | { kind: 'emoji'; text: string }
  | { kind: 'favicon' }
  | { kind: 'image'; src: string }
  | { kind: 'empty' }

// 存库格式：lucide:github、emoji:🚀、favicon、url:https://...
// 旧数据没有前缀：http(s) 和 data: 当图片，其余符号当 emoji。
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
  const box = cn(
    'grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-secondary text-lg leading-none',
    className,
  )

  if (parsed.kind === 'lucide') {
    const Icon = lucideIcon(parsed.name)
    if (!Icon) {
      return (
        <span className={cn(box, 'text-sm font-semibold', letterTone(name || '?'))}>
          <Letter name={name} />
        </span>
      )
    }
    return (
      <span className={box}>
        {createElement(Icon, { className: 'size-[58%]' })}
      </span>
    )
  }

  if (parsed.kind === 'emoji') {
    return <span className={box}>{parsed.text}</span>
  }

  const src =
    parsed.kind === 'image' ? parsed.src : parsed.kind === 'favicon' || (parsed.kind === 'empty' && url) ? (url ? faviconSrc(url) : '') : ''

  if (!src || failedSrc === src) {
    const symbol = linkFallback && linkSymbols.find(({ match }) => match.test(name))
    if (symbol) {
      const Icon = symbol.icon
      return <span aria-hidden="true" className={cn(box, 'link-symbol bg-[color-mix(in_srgb,var(--symbol-ink)_14%,var(--card))]', symbol.tone)}><Icon /></span>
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
      referrerPolicy="no-referrer"
      className={cn(box, 'object-contain p-1.5')}
      onError={() => setFailedSrc(src)}
    />
  )
}

function Letter({ name }: { name: string }) {
  return <>{(name || '?').slice(0, 1).toUpperCase()}</>
}

const linkSymbols = [
  { match: /swagger|api|接口/i, icon: Braces, tone: 'symbol-green' },
  { match: /client|desktop|客户端|桌面/i, icon: Monitor, tone: 'symbol-blue' },
  { match: /idata|数据/i, icon: ChartNoAxesColumn, tone: 'symbol-purple' },
  { match: /server|服务端/i, icon: Server, tone: 'symbol-slate' },
  { match: /app|mobile|手机|移动/i, icon: Smartphone, tone: 'symbol-orange' },
  { match: /admin|管理|control/i, icon: PanelsTopLeft, tone: 'symbol-teal' },
]
