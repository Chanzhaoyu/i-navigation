import { createSignal, createMemo, For } from 'solid-js'
import { useNavigate } from '@solidjs/router'
import { Copy, Ellipsis, Info, Pencil, Star, StickyNote } from '@lucide/solid'
import { toast } from '@/components/ui/toast'

import { LinkDrawer } from '@/components/link-drawer'
import { LinkLabel } from '@/components/link-label'
import { ParamDialog } from '@/components/param-dialog'
import { AppIcon } from '@/components/site-icon'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'
import { getToken } from '@/lib/api'
import { hostnameOf } from '@/lib/format'
import { fillTemplate, hasParams, mergedValues } from '@/lib/link-template'
import { renderNote } from '@/lib/note'
import type { PublicLink } from '@/lib/types'
import { recordVisit } from '@/lib/visits'

export function LinkCard(props: {
  link: PublicLink
  favorited: boolean
  owned: boolean
  onToggleFavorite: () => void
  onEdit: () => void
}) {
  const navigate = useNavigate()
  const [paramsOpen, setParamsOpen] = createSignal(false)
  const [drawer, setDrawer] = createSignal(false)
  const noted = createMemo(() => Boolean(props.link.publicNote || props.link.privateNote))

  function favorite() {
    if (!getToken()) {
      navigate('/admin/login?redirect=%2F')
      return
    }
    props.onToggleFavorite()
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(props.link.url)
      toast.success('已复制链接')
    } catch {
      toast.error('复制失败')
    }
  }

  function openLink(immediate: boolean) {
    if (hasParams(props.link) && !immediate) {
      setParamsOpen(true)
      return
    }
    const values = mergedValues(props.link)
    recordVisit(props.link.id)
    window.open(fillTemplate(props.link.url, values), '_blank', 'noopener,noreferrer')
  }

  const actions = createMemo(() => [
    { id: 'copy', label: '复制链接', icon: Copy, run: () => void copy() },
    { id: 'favorite', label: props.favorited ? '取消收藏' : '收藏', icon: Star, run: favorite },
    { id: 'details', label: '查看详情', icon: Info, run: () => setDrawer(true) },
    ...(props.owned ? [{ id: 'edit', label: '编辑', icon: Pencil, run: props.onEdit }] : []),
  ])

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger tabindex={0} render={(attributes) => <article {...attributes} class="nav-card" />}>
          <HoverCard delay={550}>
            <HoverCardTrigger
              href={fillTemplate(props.link.url, mergedValues(props.link))}
              target="_blank"
              rel="noopener noreferrer"
              class="nav-card-link"
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey) {
                  event.preventDefault()
                  openLink(true)
                  return
                }
                if (hasParams(props.link)) {
                  event.preventDefault()
                  openLink(false)
                  return
                }
                recordVisit(props.link.id)
              }}
              onAuxClick={(event) => {
                if (event.button === 1) recordVisit(props.link.id)
              }}
            >
              <AppIcon
                name={props.link.name}
                icon={props.link.icon}
                url={props.link.url}
                class="nav-card-icon"
                linkFallback
              />
              <span class="min-w-0 flex-1">
                <span class="flex items-center gap-1.5">
                  <span class="truncate text-sm font-semibold tracking-tight">{props.link.name}</span>
                  {props.favorited && (
                    <Star class="size-3 shrink-0 fill-amber-400 text-amber-500" aria-label="已收藏" />
                  )}
                  {noted() && <StickyNote class="size-3 shrink-0 text-muted-foreground" aria-label="有备注" />}
                </span>
                <span class="mt-1 flex min-w-0 items-center gap-1.5">
                  <LinkLabel label={props.link.label} color={props.link.labelColor} />
                  <span class="truncate text-xs text-muted-foreground">
                    {props.link.description || hostnameOf(props.link.url)}
                  </span>
                </span>
              </span>
            </HoverCardTrigger>
            <HoverCardContent align="start" class="w-72 text-sm">
              <p class="font-medium">{props.link.name}</p>
              <p class="mt-1 text-xs text-muted-foreground">{props.link.description || hostnameOf(props.link.url)}</p>
              <div class="mt-2 flex flex-wrap items-center gap-1.5">
                <LinkLabel label={props.link.label} color={props.link.labelColor} />
                {props.owned && <span class="text-xs text-muted-foreground">我的链接</span>}
                {hasParams(props.link) && <span class="text-xs text-muted-foreground">打开时填写参数</span>}
              </div>
              {props.link.publicNote && (
                <div class="prose-note mt-2 text-xs" innerHTML={renderNote(props.link.publicNote)} />
              )}
              {props.link.privateNote && (
                <p class="mt-2 text-xs text-muted-foreground">我的备注：{props.link.privateNote}</p>
              )}
            </HoverCardContent>
          </HoverCard>
          <DropdownMenu>
            <DropdownMenuTrigger
              type="button"
              aria-label={`${props.link.name}的操作`}
              data-variant="ghost"
              data-size="icon-sm"
              class="ui-button nav-card-menu"
            >
              <Ellipsis />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="max-h-[var(--available-height)] w-44 overflow-y-auto">
              <For each={actions()}>
                {({ id, label, icon: Icon, run }) => (
                  <DropdownMenuItem value={id} onSelect={run}>
                    <Icon />
                    {label}
                  </DropdownMenuItem>
                )}
              </For>
            </DropdownMenuContent>
          </DropdownMenu>
        </ContextMenuTrigger>
        <ContextMenuContent class="max-h-[var(--available-height)] overflow-y-auto">
          <ContextMenuItem value="open" onSelect={() => openLink(true)}>
            直接打开
          </ContextMenuItem>
          <ContextMenuSeparator />
          <For each={actions()}>
            {({ id, label, icon: Icon, run }) => (
              <ContextMenuItem value={id} onSelect={run}>
                <Icon />
                {label}
              </ContextMenuItem>
            )}
          </For>
        </ContextMenuContent>
      </ContextMenu>
      {paramsOpen() && <ParamDialog link={props.link} open onOpenChange={setParamsOpen} />}
      {drawer() && (
        <LinkDrawer open link={props.link} onOpenChange={setDrawer} owned={props.owned} onEdit={props.onEdit} />
      )}
    </>
  )
}
