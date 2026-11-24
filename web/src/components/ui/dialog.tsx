import type { JSX } from '@solidjs/web'
import { X } from '@lucide/solid'
import { DialogBackdrop, DialogClose, DialogContent as UiDialogContent } from '@ui-sdk/solid/dialog'
import { omit, type ComponentProps } from 'solid-js'

import { cn } from '@/lib/utils'

export { Dialog, DialogDescription, DialogTitle } from '@ui-sdk/solid/dialog'

export function DialogContent(props: ComponentProps<typeof UiDialogContent>) {
  const rest = omit(props, 'children', 'class')
  return (
    <>
      <DialogBackdrop class="ui-backdrop" />
      <UiDialogContent {...rest} class={cn('ui-dialog', props.class)}>
        {props.children}
        <DialogClose class="ui-panel-close" aria-label="关闭">
          <X aria-hidden="true" />
        </DialogClose>
      </UiDialogContent>
    </>
  )
}

export function DialogHeader(props: JSX.HTMLAttributes<HTMLDivElement>) {
  return <div {...props} class={cn('ui-panel-header', props.class)} />
}

export function DialogFooter(props: JSX.HTMLAttributes<HTMLDivElement>) {
  return <div {...props} class={cn('ui-panel-footer', props.class)} />
}
