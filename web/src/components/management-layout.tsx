import { useEffect, useRef, type ReactNode } from 'react'

import { SiteHeader } from '@/components/site-header'

export function ManagementLayout({ label, title, navigation, children }: {
  label: string
  title: string
  navigation: ReactNode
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
    <div className="interior min-h-svh">
      <SiteHeader />
      <div className="workspace-frame interior-main management-layout mx-auto">
        <aside className="management-rail">
          <p>{label}</p>
          <nav ref={navigationRef} className="management-nav" aria-label={label}>{navigation}</nav>
        </aside>
        <main className="min-w-0">
          <header className="interior-heading"><h1>{title}</h1></header>
          {children}
        </main>
      </div>
    </div>
  )
}
