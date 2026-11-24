import type { JSX } from '@solidjs/web'

import { Label } from '@/components/ui/label'

export function Field(props: {
  label: string
  for: string
  hint?: string
  error?: string
  children: JSX.Element
}) {
  return (
    <div class="grid gap-1.5">
      <Label for={props.for}>{props.label}</Label>
      {props.children}
      {props.error ? (
        <p id={`${props.for}-message`} class="text-xs text-destructive">{props.error}</p>
      ) : props.hint ? (
        <p id={`${props.for}-message`} class="text-xs text-muted-foreground">{props.hint}</p>
      ) : null}
    </div>
  )
}
