import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Copy, Ellipsis, Info, Pencil, Star, StickyNote } from 'lucide-react'
import { toast } from 'sonner'

import { LinkDrawer } from '@/components/link-drawer'
import { LinkLabel } from '@/components/link-label'
import { ParamDialog } from '@/components/param-dialog'
import { AppIcon } from '@/components/site-icon'
import { Button } from '@/components/ui/button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'
import { getToken } from '@/lib/api'
import { hostnameOf } from '@/lib/format'
import { fillTemplate, hasParams, mergedValues } from '@/lib/link-template'
import { renderNote } from '@/lib/note'
import type { PublicLink } from '@/lib/types'
import { recordVisit } from '@/lib/visits'

export function LinkCard({
  link,
  favorited,
  owned,
  onToggleFavorite,
  onEdit,
}: {
  link: PublicLink
  favorited: boolean
  owned: boolean
  onToggleFavorite: () => void
  onEdit: () => void
}) {
  const navigate = useNavigate()
  const [paramsOpen, setParamsOpen] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const noted = Boolean(link.publicNote || link.privateNote)

  function favorite() {
    if (!getToken()) {
      void navigate({ to: '/admin/login', search: { redirect: '/' } })
      return
    }
    onToggleFavorite()
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link.url)
      toast.success('已复制链接')
    } catch {
      toast.error('复制失败')
    }
  }

  function openLink(immediate: boolean) {
    if (hasParams(link) && !immediate) {
      setParamsOpen(true)
      return
    }
    const values = mergedValues(link)
    recordVisit(link.id)
    window.open(fillTemplate(link.url, values), '_blank', 'noopener,noreferrer')
  }

  const actions = [
    { label: '复制链接', icon: Copy, run: () => void copy() },
    { label: favorited ? '取消收藏' : '收藏', icon: Star, run: favorite },
    { label: '查看详情', icon: Info, run: () => setDrawer(true) },
    ...(owned ? [{ label: '编辑', icon: Pencil, run: onEdit }] : []),
  ]

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <article className="nav-card">
            <HoverCard openDelay={550}>
              <HoverCardTrigger asChild>
                <a
                  href={fillTemplate(link.url, mergedValues(link))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nav-card-link"
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey) {
                      event.preventDefault()
                      openLink(true)
                      return
                    }
                    if (hasParams(link)) {
                      event.preventDefault()
                      openLink(false)
                      return
                    }
                    recordVisit(link.id)
                  }}
                  onAuxClick={(event) => {
                    if (event.button === 1) recordVisit(link.id)
                  }}
                >
                  <AppIcon name={link.name} icon={link.icon} url={link.url} className="nav-card-icon" linkFallback />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold tracking-tight">{link.name}</span>
                      {favorited && <Star className="size-3 shrink-0 fill-amber-400 text-amber-500" aria-label="已收藏" />}
                      {noted && <StickyNote className="size-3 shrink-0 text-muted-foreground" aria-label="有备注" />}
                    </span>
                    <span className="mt-1 flex min-w-0 items-center gap-1.5">
                      <LinkLabel label={link.label} color={link.labelColor} />
                      <span className="truncate text-xs text-muted-foreground">{link.description || hostnameOf(link.url)}</span>
                    </span>
                  </span>
                </a>
              </HoverCardTrigger>
              <HoverCardContent align="start" className="w-72 text-sm">
                <p className="font-medium">{link.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">{link.description || hostnameOf(link.url)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <LinkLabel label={link.label} color={link.labelColor} />
                  {owned && <span className="text-xs text-muted-foreground">我的链接</span>}
                  {hasParams(link) && <span className="text-xs text-muted-foreground">打开时填写参数</span>}
                </div>
                {link.publicNote && <div className="prose-note mt-2 text-xs" dangerouslySetInnerHTML={{ __html: renderNote(link.publicNote) }} />}
                {link.privateNote && <p className="mt-2 text-xs text-muted-foreground">我的备注：{link.privateNote}</p>}
              </HoverCardContent>
            </HoverCard>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" type="button" className="nav-card-menu" aria-label={`${link.name}的操作`}>
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-44 overflow-y-auto">
                {actions.map(({ label, icon: Icon, run }) => (
                  <DropdownMenuItem key={label} onSelect={run}><Icon />{label}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </article>
        </ContextMenuTrigger>
        <ContextMenuContent className="max-h-[var(--radix-context-menu-content-available-height)] overflow-y-auto">
          <ContextMenuItem onSelect={() => openLink(true)}>直接打开</ContextMenuItem>
          <ContextMenuSeparator />
          {actions.map(({ label, icon: Icon, run }) => (
            <ContextMenuItem key={label} onSelect={run}><Icon />{label}</ContextMenuItem>
          ))}
        </ContextMenuContent>
      </ContextMenu>
      {paramsOpen && (
        <ParamDialog
          link={link}
          open
          onOpenChange={setParamsOpen}
        />
      )}
      {drawer && (
        <LinkDrawer
          open
          link={link}
          onOpenChange={setDrawer}
          owned={owned}
          onEdit={onEdit}
        />
      )}
    </>
  )
}
