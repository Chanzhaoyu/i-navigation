import { MenuContent } from '@ui-sdk/solid/menu'
import type { ComponentProps } from 'solid-js'

import { cn } from '@/lib/utils'

export {
  Menu as DropdownMenu,
  MenuGroup as DropdownMenuGroup,
  MenuGroupLabel as DropdownMenuLabel,
  MenuItem as DropdownMenuItem,
  MenuSeparator as DropdownMenuSeparator,
  MenuTrigger as DropdownMenuTrigger,
} from '@ui-sdk/solid/menu'

export function DropdownMenuContent(props: ComponentProps<typeof MenuContent>) {
  return <MenuContent sideOffset={6} {...props} class={cn('ui-popup ui-menu', props.class)} />
}
