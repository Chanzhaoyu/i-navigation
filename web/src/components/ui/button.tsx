import type { JSX } from '@solidjs/web'
import { Button as UiButton } from '@ui-sdk/solid/button'
import { omit, type ComponentProps } from 'solid-js'

import { cn } from '@/lib/utils'

type Appearance = {
  variant?: 'default' | 'outline' | 'secondary' | 'ghost' | 'destructive' | 'link'
  size?: 'default' | 'xs' | 'sm' | 'lg' | 'icon' | 'icon-xs' | 'icon-sm' | 'icon-lg'
}

export function Button(props: ComponentProps<typeof UiButton> & Appearance) {
  const rest = omit(props, 'class', 'variant', 'size')
  return (
    <UiButton
      {...rest}
      class={cn('ui-button', props.class)}
      data-variant={props.variant ?? 'default'}
      data-size={props.size ?? 'default'}
    />
  )
}

export function ButtonLink(props: JSX.AnchorHTMLAttributes<HTMLAnchorElement> & Appearance) {
  const rest = omit(props, 'class', 'variant', 'size')
  return (
    <a
      {...rest}
      class={cn('ui-button', props.class)}
      data-variant={props.variant ?? 'default'}
      data-size={props.size ?? 'default'}
    />
  )
}
