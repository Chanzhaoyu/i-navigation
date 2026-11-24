import { Show, createSignal, createMemo, createEffect, For } from 'solid-js'
import { ArrowUpRight } from '@lucide/solid'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { Tag } from '@/lib/types'

export function TagStrip(props: { tags: Tag[] }) {
  let scroller: HTMLDivElement | null = null
  const [overflow, setOverflow] = createSignal(false)
  const publicTags = createMemo(() => (props.tags.filter((tag) => tag.ownerId == null)))
  const mine = createMemo(() => (props.tags.filter((tag) => tag.ownerId != null)))

  createEffect(() => [props.tags], () => {
    const node = scroller
    if (!node) return
    const check = () => setOverflow(node.scrollWidth > node.clientWidth + 8)
    check()
    const observer = new ResizeObserver(check)
    observer.observe(node)
    return () => observer.disconnect()
  })


  return (
    <Show when={props.tags.length > 0}>
    <nav aria-label="常用入口" class="workspace-shortcuts">
      <span aria-hidden="true" class="shrink-0 text-xs font-medium">常用入口</span>
      <div ref={(element) => { scroller = element }} class="flex min-w-0 items-center gap-3 overflow-x-auto p-1">
        <TagGroup label={mine().length > 0 ? '公共' : undefined} tags={publicTags()} />
        <TagGroup label={publicTags().length > 0 ? '我的' : undefined} tags={mine()} />
      </div>
      {(overflow() || props.tags.length > 8) && (
        <DropdownMenu>
          <DropdownMenuTrigger data-variant="ghost" data-size="xs" class="ui-button shrink-0">
              更多
            </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="max-h-80 w-56 overflow-auto">
            {publicTags().length > 0 && <DropdownMenuLabel>公共</DropdownMenuLabel>}
            <For each={publicTags()} keyed={(tag) => tag.id}>{(tag) => (
              <TagMenuItem tag={tag()} />
            )}</For>
            {mine().length > 0 && publicTags().length > 0 && <DropdownMenuSeparator />}
            {mine().length > 0 && <DropdownMenuLabel>我的</DropdownMenuLabel>}
            <For each={mine()} keyed={(tag) => tag.id}>{(tag) => (
              <TagMenuItem tag={tag()} />
            )}</For>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </nav>
    </Show>
  )
}

function TagGroup(props: { tags: Tag[]; label?: string }) {
  return (
    <Show when={props.tags.length > 0}>
    <div class="flex shrink-0 items-center gap-2">
      {props.label && <span class="mr-1 text-xs">{props.label}</span>}
      <For each={props.tags} keyed={(tag) => tag.id}>{(tag) => (
        <a
          href={tag().url}
          target="_blank"
          rel="noreferrer noopener"
          class="workspace-shortcut"
        >
          {tag().name}<ArrowUpRight class="size-3.5" aria-hidden="true" />
        </a>
      )}</For>
    </div>
    </Show>
  )
}

function TagMenuItem(props: { tag: Tag }) {
  return (
    <DropdownMenuItem value={String(props.tag.id)} render={(attributes) => <a {...attributes} href={props.tag.url} target="_blank" rel="noreferrer noopener" />}>
        {props.tag.name}
      </DropdownMenuItem>
  )
}
