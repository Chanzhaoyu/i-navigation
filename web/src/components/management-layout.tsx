import { useEffect, useRef, type ReactNode } from 'react'

import { SiteHeader } from '@/components/site-header'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export function ManagementMobileSelect({ label, value, options, onChange }: {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="workspace-select w-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start" className="workspace-select-content">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function ManagementLayout({ label, title, description, navigation, mobileNavigation, sidebarExtra, measure = 'max-w-5xl', children }: {
  label: string
  title: string
  description?: string
  navigation: ReactNode
  mobileNavigation?: ReactNode
  sidebarExtra?: ReactNode
  /** 标题和内容共用的阅读宽度，保证左右边缘对齐。 */
  measure?: string
  children: ReactNode
}) {
  const navigationRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const nav = navigationRef.current
    const active = nav?.querySelector('[aria-current="page"]')
    if (!nav || !active) return
    const rail = nav.getBoundingClientRect()
    const link = active.getBoundingClientRect()
    if (link.right > rail.right) nav.scrollLeft += link.right - rail.right + 4
    if (link.left < rail.left) nav.scrollLeft -= rail.left - link.left + 4
  }, [title])

  return (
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
            </header>
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
