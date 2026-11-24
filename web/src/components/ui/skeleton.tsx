import type { JSX } from '@solidjs/web'

import { cn } from '@/lib/utils'

export function Skeleton(props: JSX.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      class={cn('ui-skeleton animate-pulse motion-reduce:animate-none', props.class)}
      aria-hidden="true"
    />
  )
}
