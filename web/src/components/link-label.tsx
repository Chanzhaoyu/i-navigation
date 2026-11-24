import { Show } from 'solid-js'

export function LinkLabel(props: { label?: string; color?: string }) {
  return (
    <Show when={props.label}>
      <span class="nav-link-label" style={{ '--link-label-color': props.color || 'var(--primary)' }} title={props.label}>
        <span class="truncate">{props.label}</span>
      </span>
    </Show>
  )
}
