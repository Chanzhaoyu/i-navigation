import { Compass } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

import { AppIcon } from '@/components/site-icon'
import { AUTH_CHANGED_EVENT, api, getToken } from '@/lib/api'
import { queryKeys } from '@/lib/query'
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

export function BrandingProvider({ children }: { children: ReactNode }) {
  const [initialSite] = useState<Branding>(() => ({ ...fallback, name: document.title || fallback.name }))
  const [loggedIn, setLoggedIn] = useState(() => !!getToken())
  useEffect(() => {
    const sync = () => setLoggedIn(!!getToken())
    window.addEventListener(AUTH_CHANGED_EVENT, sync)
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, sync)
  }, [])
  const site = useQuery({ queryKey: queryKeys.siteBranding, queryFn: api.branding })
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn })
  const profile = {
    displayName: me.data?.displayName?.trim() ?? '',
    icon: me.data?.icon?.trim() ?? '',
  }
  const currentSite = site.data ?? initialSite
  const siteName = site.data?.name
  const value: BrandingContextValue = {
    site: currentSite,
    profile,
    name: profile.displayName || currentSite.name,
    icon: profile.icon || currentSite.icon,
  }

  useEffect(() => {
    if (!siteName) return
    document.title = siteName
    try {
      localStorage.setItem('nav.siteTitle', siteName)
    } catch {
      // 浏览器禁用存储时，仍可使用服务端返回的站点标题。
    }
  }, [siteName])

  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>
}

export function useBranding() {
  return useContext(BrandingContext)
}

export function BrandLogo({
  className,
  compassFallback = false,
  iconClassName,
  textClassName,
}: {
  className?: string
  compassFallback?: boolean
  iconClassName?: string
  textClassName?: string
}) {
  const { name, icon } = useBranding()
  return (
    <span className={className ?? 'flex min-w-0 items-center gap-2'}>
      {icon ? (
        <AppIcon name={name} icon={icon} className={iconClassName ?? 'size-8 rounded-lg text-base'} />
      ) : compassFallback ? (
        <span className="workspace-brand-mark"><Compass aria-hidden /></span>
      ) : null}
      <span className={textClassName ?? 'truncate font-heading text-xl tracking-tight'}>{name}</span>
    </span>
  )
}
