import { Dynamic } from '@solidjs/web'
import { createSignal, createMemo, Loading, untrack, For } from 'solid-js'
import { dynamicComponent } from 'solid-js'

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ButtonLink } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useToolPins } from '@/lib/tool-pins'
import { cn } from '@/lib/utils'
import { findTool, tools } from '@/tools/registry'

export function ToolsDialog(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const toolPins = useToolPins()
  const pinned = createMemo(() => (toolPins.pins.map((id) => findTool(id)).filter((tool) => tool != null)))
  const list = createMemo(() => (pinned().length > 0 ? pinned() : tools.slice(0, 4)))
  const [current, setCurrent] = createSignal(untrack(() => list()[0]?.id ?? tools[0]!.id))
  const tool = createMemo(() => (list().find((item) => item.id === current()) ?? list()[0] ?? tools[0]!))
  const Icon = dynamicComponent(() => tool().icon)
  const Panel = dynamicComponent(() => tool().component)

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent class="flex h-[min(40rem,85dvh)] flex-col gap-0 overflow-hidden bg-card p-0 sm:max-w-4xl">
        <DialogHeader class="shrink-0 border-b py-3 ps-4 pe-10">
          <DialogTitle>应用</DialogTitle>
          <DialogDescription>固定的应用会出现在这里。</DialogDescription>
        </DialogHeader>
        <div class="grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[12rem_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]">
          <aside class="flex min-h-0 min-w-0 gap-1 overflow-auto border-b p-2 md:flex-col md:border-r md:border-b-0">
            <For each={list()} keyed={(item) => item.id}>{(item) => (
              <button
                type="button"
                aria-pressed={(item().id === tool().id) ? 'true' : 'false'}
                onClick={() => setCurrent(item().id)}
                class={cn(
                  'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm',
                  item().id === tool().id ? 'bg-primary/12 font-medium text-primary' : 'hover:bg-muted',
                )}
              >
                <Dynamic component={item().icon} class="size-4" />
                {item().name}
              </button>
            )}</For>
            <ButtonLink variant="ghost" size="sm" class="mt-auto justify-start" href="/apps" onClick={() => props.onOpenChange(false)}>
                全部应用
              </ButtonLink>
          </aside>
          <div class="min-h-0 min-w-0 overflow-auto p-4">
            <div class="mb-3 flex items-center gap-2">
              <Icon class="size-4" />
              <h2 class="font-medium">{tool().name}</h2>
            </div>
            <Loading fallback={<Skeleton class="h-40" />}>
              <Panel />
            </Loading>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
