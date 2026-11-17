import { useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Copy, ExternalLink, Pencil, Star, StickyNote } from 'lucide-react'
import { toast } from 'sonner'

import { LinkDrawer } from '@/components/link-drawer'
import { ParamDialog } from '@/components/param-dialog'
import { AppIcon } from '@/components/site-icon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'
import { getToken } from '@/lib/api'
import { hostnameOf } from '@/lib/format'
import { defaultEnv, envFor, fillTemplate, hasParams, mergedValues, type LinkEnv } from '@/lib/link-template'
import { renderNote } from '@/lib/note'
import type { PublicLink } from '@/lib/types'
import { recordVisit } from '@/lib/visits'

export function LinkCard({
  link,
  currentEnv,
  favorited,
  owned,
  onToggleFavorite,
  onEdit,
}: {
  link: PublicLink
  currentEnv: string
  favorited: boolean
  owned: boolean
  onToggleFavorite: () => void
  onEdit: () => void
}) {
  const navigate = useNavigate()
  const [paramsOpen, setParamsOpen] = useState(false)
  const [picked, setPicked] = useState<LinkEnv | null>(null)
  const [drawer, setDrawer] = useState(false)
  const target = envFor(link, currentEnv)
  const envs = link.envs?.length ? link.envs : [defaultEnv(link)]
  const hasEnvChoice = envs.length > 1
  const noted = Boolean(link.publicNote || link.privateNote)

  function favorite() {
    if (!getToken()) {
      void navigate({ to: '/admin/login', search: { redirect: '/' } })
      return
    }
    onToggleFavorite()
  }

  async function copy(url = target.url) {
    try {
      await navigator.clipboard.writeText(url)
      toast.success('已复制链接')
    } catch {
      toast.error('复制失败')
    }
  }

  function openEnv(env: LinkEnv, immediate: boolean) {
    if (hasParams(link) && !immediate) {
      setPicked(env)
      setParamsOpen(true)
      return
    }
    const values = mergedValues(link)
    recordVisit(link.id)
    window.open(fillTemplate(env.url, values), '_blank', 'noopener,noreferrer')
  }

  return (
    <>
      <ContextMenu>
        <HoverCard openDelay={400}>
          <ContextMenuTrigger asChild>
            <div className="nav-card group relative flex min-w-0 items-center gap-2.5 rounded-lg">
              <HoverCardTrigger asChild>
              <a
                href={fillTemplate(target.url, mergedValues(link))}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5"
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey) {
                    event.preventDefault()
                    openEnv(target, true)
                    return
                  }
                  if (hasParams(link)) {
                    event.preventDefault()
                    openEnv(target, false)
                    return
                  }
                  recordVisit(link.id)
                }}
                onAuxClick={(event) => {
                  if (event.button === 1) recordVisit(link.id)
                }}
              >
                <AppIcon name={link.name} icon={link.icon} url={link.url} className="size-8 rounded-lg text-sm" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1">
                    <span className="truncate text-sm font-medium">{link.name}</span>
                    {owned && <Badge variant="outline" className="h-4 px-1 text-[10px]">我的</Badge>}
                    {hasParams(link) && <Badge variant="secondary" className="h-4 px-1 text-[10px]">可扩展</Badge>}
                    {noted && <StickyNote className="size-3 text-muted-foreground" />}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1">
                    {hasEnvChoice &&
                      envs.map((env) => (
                        <span
                          key={env.name}
                          className="size-1.5 rounded-full"
                          style={{ background: env.color || '#2563eb' }}
                          title={env.name}
                        />
                      ))}
                    <span className="truncate text-[12px] text-muted-foreground">{link.description || hostnameOf(target.url)}</span>
                  </span>
                </span>
              </a>
              </HoverCardTrigger>
              <span className="absolute inset-y-1 right-1 hidden items-center rounded-md bg-card/95 pl-1 group-hover:flex group-focus-within:flex">
                {hasEnvChoice &&
                  envs.map((env) => (
                    <button
                      key={env.name}
                      type="button"
                      aria-label={`打开 ${env.name} 环境`}
                      className="rounded-full px-1.5 py-0.5 text-[10px] text-white"
                      style={{ background: env.color || '#2563eb' }}
                      onClick={(event) => {
                        event.preventDefault()
                        event.stopPropagation()
                        openEnv(env, event.metaKey || event.ctrlKey)
                      }}
                    >
                      {env.name}
                    </button>
                  ))}
                <IconButton label="复制" onClick={() => void copy(target.url)}><Copy /></IconButton>
                <IconButton label={favorited ? '取消收藏' : '收藏'} onClick={favorite}><Star className={favorited ? 'fill-current' : ''} /></IconButton>
                {owned && <IconButton label="编辑" onClick={onEdit}><Pencil /></IconButton>}
                <IconButton label="详情" onClick={() => setDrawer(true)}><ExternalLink /></IconButton>
              </span>
            </div>
          </ContextMenuTrigger>
          <HoverCardContent className="w-72 text-sm">
            <p className="font-medium">{link.name}</p>
            <p className="mt-1 text-xs text-muted-foreground">{link.description || '没有描述'}</p>
            {hasEnvChoice && (
              <div className="mt-2 flex flex-wrap gap-1">
                {envs.map((env) => (
                  <span key={env.name} className="rounded-full px-2 py-0.5 text-[10px] text-white" style={{ background: env.color || '#2563eb' }}>
                    {env.name}
                  </span>
                ))}
              </div>
            )}
            {link.publicNote && <div className="prose-note mt-2 text-xs" dangerouslySetInnerHTML={{ __html: renderNote(link.publicNote) }} />}
            {link.privateNote && <p className="mt-2 text-xs text-muted-foreground">我的备注：{link.privateNote}</p>}
          </HoverCardContent>
        </HoverCard>
        <ContextMenuContent>
          <ContextMenuItem onSelect={() => openEnv(target, true)}>打开</ContextMenuItem>
          <ContextMenuItem onSelect={() => void copy(target.url)}>复制链接</ContextMenuItem>
          <ContextMenuItem onSelect={favorite}>{favorited ? '取消收藏' : '收藏'}</ContextMenuItem>
          <ContextMenuItem onSelect={() => setDrawer(true)}>详情</ContextMenuItem>
          {owned && (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem onSelect={onEdit}>编辑</ContextMenuItem>
            </>
          )}
        </ContextMenuContent>
      </ContextMenu>
      {paramsOpen && (
        <ParamDialog
          key={`${link.id}-${picked?.name ?? 'default'}`}
          link={link}
          env={picked}
          open
          onOpenChange={setParamsOpen}
        />
      )}
      {drawer && (
        <LinkDrawer
          open
          link={link}
          onOpenChange={setDrawer}
          currentEnv={currentEnv}
          owned={owned}
          onEdit={onEdit}
        />
      )}
    </>
  )
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onClick()
      }}
    >
      {children}
    </Button>
  )
}
