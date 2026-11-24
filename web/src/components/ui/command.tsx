import type { JSX } from '@solidjs/web'
import {
  Command,
  CommandGroup as UiCommandGroup,
  CommandGroupLabel,
  CommandInput as UiCommandInput,
} from '@ui-sdk/solid/command'
import { Search } from '@lucide/solid'
import type { ComponentProps } from 'solid-js'

import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog'

export { CommandEmpty, CommandItem, CommandList, CommandSeparator } from '@ui-sdk/solid/command'

export function CommandDialog(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  children: JSX.Element
}) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent class="ui-command-dialog">
        <DialogTitle class="sr-only">{props.title}</DialogTitle>
        <DialogDescription class="sr-only">{props.description}</DialogDescription>
        <Command filter="contains">{props.children}</Command>
      </DialogContent>
    </Dialog>
  )
}

export function CommandInput(props: ComponentProps<typeof UiCommandInput>) {
  return (
    <div class="ui-command-search">
      <Search aria-hidden="true" />
      <UiCommandInput {...props} aria-label="搜索链接、页面或操作" />
    </div>
  )
}

export function CommandGroup(props: { heading: string; children: JSX.Element }) {
  return (
    <UiCommandGroup>
      <CommandGroupLabel>{props.heading}</CommandGroupLabel>
      {props.children}
    </UiCommandGroup>
  )
}
