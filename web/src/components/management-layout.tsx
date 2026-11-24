import type { JSX } from '@solidjs/web'
import { createEffect } from 'solid-js'

import { SiteHeader } from '@/components/site-header'

export function ManagementLayout(props: {
  label: string
  title: string
  navigation: JSX.Element
  children: JSX.Element
}) {
  let navigationRef: HTMLElement | null = null

  createEffect(() => props.title, () => {
    const nav = navigationRef
    const active = nav?.querySelector('[aria-current="page"]')
    if (!nav || !active) return
    const rail = nav.getBoundingClientRect()
    const link = active.getBoundingClientRect()
    if (link.right > rail.right) nav.scrollLeft += link.right - rail.right + 4
    if (link.left < rail.left) nav.scrollLeft -= rail.left - link.left + 4
  })

  return (
    <div class="interior min-h-svh">
      <SiteHeader />
      <div class="workspace-frame interior-main management-layout mx-auto">
        <aside class="management-rail">
          <p>{props.label}</p>
          <nav ref={(element) => { navigationRef = element }} class="management-nav" aria-label={props.label}>{props.navigation}</nav>
        </aside>
        <main class="min-w-0">
          <header class="interior-heading"><h1>{props.title}</h1></header>
          {props.children}
        </main>
      </div>
    </div>
  )
}
