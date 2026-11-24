import type { CSSProperties } from 'react'

import { linkEnvironment, linkEnvironments } from '@/lib/link-environment'

export function LinkLabel({ label, color }: { label?: string; color?: string }) {
  if (!label) return null
  const environment = linkEnvironment(label)
  return (
    <span className="nav-link-label" data-environment={environment} style={!environment && color ? { '--link-label-color': color } as CSSProperties : undefined} title={label}>
      <span className="truncate">{environment ? linkEnvironments[environment].label : label}</span>
    </span>
  )
}
