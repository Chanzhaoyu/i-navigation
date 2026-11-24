import type { JSX } from '@solidjs/web'
import { omit } from 'solid-js'

import { cn } from '@/lib/utils'

export function Badge(
  props: JSX.HTMLAttributes<HTMLSpanElement> & {
    variant?: 'default' | 'secondary' | 'destructive' | 'outline' | 'ghost' | 'link'
  },
) {
  const rest = omit(props, 'class', 'variant')
  return <span {...rest} class={cn('ui-badge', props.class)} data-variant={props.variant ?? 'default'} />
}
