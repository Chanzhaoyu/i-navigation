import type { CSSProperties } from 'react'

export function LinkLabel({ label, color }: { label?: string; color?: string }) {
  if (!label) return null
  return (
    <span className="nav-link-label" style={{ '--link-label-color': color || 'var(--primary)' } as CSSProperties} title={label}>
      <span className="truncate">{label}</span>
    </span>
  )
}
