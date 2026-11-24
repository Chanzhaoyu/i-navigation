import { HoverCardContent as UiHoverCardContent } from '@ui-sdk/solid/hover-card'
import type { ComponentProps } from 'solid-js'

import { cn } from '@/lib/utils'

export { HoverCard, HoverCardTrigger } from '@ui-sdk/solid/hover-card'

export function HoverCardContent(props: ComponentProps<typeof UiHoverCardContent>) {
  return <UiHoverCardContent sideOffset={6} {...props} class={cn('ui-popup ui-hover-card', props.class)} />
}
