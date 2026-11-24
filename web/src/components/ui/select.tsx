import { Check, ChevronDown } from '@lucide/solid'
import {
  SelectContent as UiSelectContent,
  SelectItem as UiSelectItem,
  SelectItemIndicator,
  SelectTrigger as UiSelectTrigger,
} from '@ui-sdk/solid/select'
import { omit, type ComponentProps } from 'solid-js'

import { cn } from '@/lib/utils'

export { Select, SelectValue } from '@ui-sdk/solid/select'

export function SelectTrigger(props: ComponentProps<typeof UiSelectTrigger> & { size?: 'sm' | 'default' }) {
  const rest = omit(props, 'children', 'size')
  return (
    <UiSelectTrigger {...rest} class={cn('ui-select-trigger', props.class)} data-size={props.size}>
      {props.children}
      <ChevronDown class="ui-select-chevron" aria-hidden="true" />
    </UiSelectTrigger>
  )
}

export function SelectContent(props: ComponentProps<typeof UiSelectContent>) {
  return <UiSelectContent sideOffset={6} {...props} class={cn('ui-popup ui-select-content', props.class)} />
}

export function SelectItem(props: ComponentProps<typeof UiSelectItem>) {
  const rest = omit(props, 'children')
  return (
    <UiSelectItem {...rest} class={cn('ui-option', props.class)}>
      {props.children}
      <SelectItemIndicator>
        <Check aria-hidden="true" />
      </SelectItemIndicator>
    </UiSelectItem>
  )
}
