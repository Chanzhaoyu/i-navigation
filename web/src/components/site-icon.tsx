import { createSignal, createMemo, dynamicComponent, Match, Switch } from 'solid-js'
import { Braces, ChartNoAxesColumn, Monitor, PanelsTopLeft, Server, Smartphone } from '@lucide/solid'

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
  class?: string
}

export function AppIcon(props: AppIconProps) {
  const parsed = createMemo(() => parseIcon(props.icon ?? ''))
  const [failedSrc, setFailedSrc] = createSignal('')
  const box = createMemo(() =>
    cn(
      'grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-secondary text-lg leading-none',
      props.class,
    ),
  )

  const Icon = dynamicComponent(() => {
    const icon = parsed()
    return icon.kind === 'lucide' ? lucideIcon(icon.name) : undefined
  })
  const emoji = createMemo(() => {
    const icon = parsed()
    return icon.kind === 'emoji' ? icon.text : ''
  })
  const src = createMemo(() => {
    const icon = parsed()
    if (icon.kind === 'image') return icon.src
    if (icon.kind === 'favicon' || icon.kind === 'empty') return props.url ? faviconSrc(props.url) : ''
    return ''
  })
  const symbol = createMemo(() => props.linkFallback && linkSymbols.find(({ match }) => match.test(props.name ?? '')))
  const Symbol = dynamicComponent(() => {
    const entry = symbol()
    return entry ? entry.icon : undefined
  })

  return (
    <Switch>
      <Match when={parsed().kind === 'lucide' && lucideIcon((parsed() as { name: string }).name)}>
        <span class={box()}>
          <Icon class="size-[58%]" />
        </span>
      </Match>
      <Match when={emoji()}>
        <span class={box()}>{emoji()}</span>
      </Match>
      <Match when={src() && failedSrc() !== src()}>
        <img
          src={src()}
          alt=""
          referrerpolicy="no-referrer"
          class={cn(box(), 'object-contain p-1.5')}
          onError={() => setFailedSrc(src())}
        />
      </Match>
      <Match when={symbol()}>
        <span
          aria-hidden="true"
          class={cn(
            box(),
            'link-symbol bg-[color-mix(in_srgb,var(--symbol-ink)_14%,var(--card))]',
            (symbol() || undefined)?.tone,
          )}
        >
          <Symbol />
        </span>
      </Match>
      <Match when={true}>
        <span class={cn(box(), 'text-sm font-semibold', letterTone(props.name || '?'))}>
          <Letter name={props.name ?? ''} />
        </span>
      </Match>
    </Switch>
  )
}

function Letter(props: { name: string }) {
  return <>{(props.name || '?').slice(0, 1).toUpperCase()}</>
}

const linkSymbols = [
  { match: /swagger|api|接口/i, icon: Braces, tone: 'symbol-green' },
  { match: /client|desktop|客户端|桌面/i, icon: Monitor, tone: 'symbol-blue' },
  { match: /idata|数据/i, icon: ChartNoAxesColumn, tone: 'symbol-purple' },
  { match: /server|服务端/i, icon: Server, tone: 'symbol-slate' },
  { match: /app|mobile|手机|移动/i, icon: Smartphone, tone: 'symbol-orange' },
  { match: /admin|管理|control/i, icon: PanelsTopLeft, tone: 'symbol-teal' },
]
