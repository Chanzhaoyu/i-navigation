import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { SiteHeader } from '@/components/site-header'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export function ManagementMobileSelect({ label, value, options, onChange }: {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  return (
    <div className="flex items-center gap-3 py-2 text-sm">
      <span className="shrink-0 font-medium" aria-hidden>{label}</span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="workspace-select min-w-0 flex-1" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="start" className="workspace-select-content">
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

const HeadingActionsContext = createContext<HTMLElement | null>(null)

export function ManagementHeadingActions({ children }: { children: ReactNode }) {
  const host = useContext(HeadingActionsContext)
  return host ? createPortal(children, host) : null
}

export function ManagementLayout({ label, title, description, navigation, mobileNavigation, sidebarExtra, measure = 'max-w-5xl', children }: {
  label: string
  title: string
  description?: string
  navigation: ReactNode
  mobileNavigation?: ReactNode
  sidebarExtra?: ReactNode
  measure?: string
  children: ReactNode
}) {
  const navigationRef = useRef<HTMLElement>(null)
  const [actionsHost, setActionsHost] = useState<HTMLDivElement | null>(null)

  useEffect(() => {
    const nav = navigationRef.current
    if (!nav) return
    const active = [...nav.querySelectorAll('[aria-current="page"]')].at(-1)
    if (!active) return
    const rail = nav.getBoundingClientRect()
    const link = active.getBoundingClientRect()
    if (link.right > rail.right) nav.scrollLeft += link.right - rail.right + 4
    if (link.left < rail.left) nav.scrollLeft -= rail.left - link.left + 4
  }, [title, navigation, sidebarExtra])

  return (
    <HeadingActionsContext.Provider value={actionsHost}>
      <div className="workspace interior min-h-svh">
        <SiteHeader />
        <div className="workspace-frame interior-main management-layout mx-auto">
          {mobileNavigation && <div className="management-mobile-nav">{mobileNavigation}</div>}
          <aside className="management-rail">
            <nav ref={navigationRef} className="management-side" data-mobile-navigation={mobileNavigation ? 'true' : undefined} aria-label={label}>
              <p className="workspace-side-heading">{label}</p>
              <div className="management-nav">{navigation}</div>
              {sidebarExtra}
            </nav>
          </aside>
          <main className="min-w-0 pb-12">
            <div className={measure}>
              <header className="workspace-directory-heading management-heading">
                <div className="min-w-0">
                  <h1 className="workspace-title">{title}</h1>
                  {description && <p className="management-description">{description}</p>}
                </div>
                <div ref={setActionsHost} className="management-heading-actions" />
              </header>
              {children}
            </div>
          </main>
        </div>
      </div>
    </HeadingActionsContext.Provider>
  )
}
