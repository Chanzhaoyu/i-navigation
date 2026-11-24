import type { ReactNode } from 'react'

import { Label } from '@/components/ui/label'

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string
  htmlFor: string
  hint?: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <p id={`${htmlFor}-message`} className="text-xs text-destructive">{error}</p>
      ) : hint ? (
        <p id={`${htmlFor}-message`} className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  )
}
