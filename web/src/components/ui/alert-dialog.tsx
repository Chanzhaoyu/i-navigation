import {
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent as UiAlertDialogContent,
} from '@ui-sdk/solid/alert-dialog'
import { omit, type ComponentProps } from 'solid-js'

import { cn } from '@/lib/utils'

export { AlertDialog, AlertDialogDescription, AlertDialogTitle } from '@ui-sdk/solid/alert-dialog'
export { DialogFooter as AlertDialogFooter, DialogHeader as AlertDialogHeader } from './dialog'

export function AlertDialogContent(props: ComponentProps<typeof UiAlertDialogContent>) {
  return (
    <>
      <AlertDialogBackdrop class="ui-backdrop" />
      <UiAlertDialogContent {...props} class={cn('ui-dialog ui-alert', props.class)} />
    </>
  )
}

export function AlertDialogCancel(props: ComponentProps<typeof AlertDialogClose>) {
  return <AlertDialogClose {...props} value="cancel" class={cn('ui-button', props.class)} data-variant="outline" />
}

export function AlertDialogAction(
  props: ComponentProps<typeof AlertDialogClose> & { variant?: 'default' | 'destructive' },
) {
  const rest = omit(props, 'variant')
  return (
    <AlertDialogClose
      {...rest}
      value="confirm"
      class={cn('ui-button', props.class)}
      data-variant={props.variant ?? 'default'}
    />
  )
}
