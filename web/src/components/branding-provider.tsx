import type { JSX } from '@solidjs/web'
import { createSignal, untrack, createMemo, onSettled, createEffect, createContext, useContext } from 'solid-js'
import { Compass } from '@lucide/solid'


import { AppIcon } from '@/components/site-icon'
import { AUTH_CHANGED_EVENT, api, getToken } from '@/lib/api'
import { useAppQuery, queryKeys } from '@/lib/query'
import type { Branding } from '@/lib/types'

type BrandingContextValue = {
  site: Branding
  profile: { displayName: string; icon: string }
  name: string
  icon: string
}

const fallback: Branding = { name: '拾贰', icon: '' }
const BrandingContext = createContext<BrandingContextValue>({
  site: fallback,
  profile: { displayName: '', icon: '' },
  name: fallback.name,
  icon: fallback.icon,
})

export function BrandingProvider(props: { children: JSX.Element }) {
  const initialSite = (() => ({ ...fallback, name: document.title || fallback.name }))()
  const [loggedIn, setLoggedIn] = createSignal(untrack(() => !!getToken()))
  onSettled(() => {
    const sync = () => setLoggedIn(!!getToken())
    window.addEventListener(AUTH_CHANGED_EVENT, sync)
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, sync)
  })
  const site = useAppQuery(() => ({ queryKey: queryKeys.siteBranding, queryFn: api.branding }))
  const me = useAppQuery(() => ({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn() }))
  const profile = createMemo(() => ({
    displayName: loggedIn() ? me.data?.displayName?.trim() ?? '' : '',
    icon: loggedIn() ? me.data?.icon?.trim() ?? '' : '',
  }))
  const currentSite = createMemo(() => (site.data ?? initialSite))
  const siteName = createMemo(() => (site.data?.name))
  const value: BrandingContextValue = {
    get site() { return currentSite() },
    get profile() { return profile() },
    get name() { return profile().displayName || currentSite().name },
    get icon() { return profile().icon || currentSite().icon },
  }

  createEffect(siteName, (name) => {
    if (!name) return
    document.title = name
    try {
      localStorage.setItem('nav.siteTitle', name)
    } catch {
      // 浏览器禁用存储时，仍可使用服务端返回的站点标题。
    }
  })

  return <BrandingContext value={value}>{props.children}</BrandingContext>
}

export function useBranding() {
  return useContext(BrandingContext)
}

export function BrandLogo(props: {
  class?: string
  compassFallback?: boolean
  iconClassName?: string
  textClassName?: string
}) {
  const branding = useBranding()
  return (
    <span class={props.class ?? 'flex min-w-0 items-center gap-2'}>
      {branding.icon ? (
        <AppIcon name={branding.name} icon={branding.icon} class={props.iconClassName ?? 'size-8 rounded-lg text-base'} />
      ) : (props.compassFallback ?? false) ? (
        <span class="workspace-brand-mark"><Compass aria-hidden="true" /></span>
      ) : null}
      <span class={props.textClassName ?? 'truncate font-heading text-xl tracking-tight'}>{branding.name}</span>
    </span>
  )
}
