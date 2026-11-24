import { PopoverContent as UiPopoverContent } from '@ui-sdk/solid/popover'
import type { ComponentProps } from 'solid-js'

import { cn } from '@/lib/utils'

export { Popover, PopoverTrigger } from '@ui-sdk/solid/popover'

export function PopoverContent(props: ComponentProps<typeof UiPopoverContent>) {
  return <UiPopoverContent sideOffset={6} {...props} class={cn('ui-popup ui-popover', props.class)} />
}
