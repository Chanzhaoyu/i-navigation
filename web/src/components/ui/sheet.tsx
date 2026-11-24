import { X } from '@lucide/solid'
import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent } from '@ui-sdk/solid/drawer'
import { omit, type ComponentProps } from 'solid-js'

import { cn } from '@/lib/utils'

export { DrawerDescription as SheetDescription, DrawerTitle as SheetTitle } from '@ui-sdk/solid/drawer'
export { DialogHeader as SheetHeader } from './dialog'

export function Sheet(props: ComponentProps<typeof Drawer>) {
  return <Drawer {...props} side="right" />
}

export function SheetContent(props: ComponentProps<typeof DrawerContent>) {
  const rest = omit(props, 'children')
  return (
    <>
      <DrawerBackdrop class="ui-backdrop" />
      <DrawerContent {...rest} class={cn('ui-drawer', props.class)}>
        {props.children}
        <DrawerClose class="ui-panel-close" aria-label="关闭">
          <X aria-hidden="true" />
        </DrawerClose>
      </DrawerContent>
    </>
  )
}
