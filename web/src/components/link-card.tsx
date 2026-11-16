import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Copy, ExternalLink, Pencil, Star } from 'lucide-react'
import { toast } from 'sonner'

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
import { getToken } from '@/lib/api'
import { hostnameOf } from '@/lib/format'
import type { PublicLink } from '@/lib/types'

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

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <a
          href={link.url}
          target="_blank"
          rel="noreferrer noopener"
          className="nav-card group relative flex min-w-0 items-center gap-2.5 rounded-lg px-2.5"
        >
          <AppIcon name={link.name} icon={link.icon} url={link.url} className="size-8 rounded-lg text-sm" />
          <span className="min-w-0 pr-1">
            <span className="flex items-center gap-1">
              <span className="truncate text-sm font-medium">{link.name}</span>
              {owned && (
                <Badge variant="outline" className="h-4 px-1 text-[10px]">
                  我的
                </Badge>
              )}
            </span>
            <span className="block truncate text-[12px] text-muted-foreground">{link.description || hostnameOf(link.url)}</span>
          </span>
          <span className="ml-auto hidden shrink-0 items-center group-hover:flex">
            <IconButton label="复制链接" onClick={copy}>
              <Copy />
            </IconButton>
            <IconButton label="新标签打开" onClick={() => window.open(link.url, '_blank', 'noopener')}>
              <ExternalLink />
            </IconButton>
            <IconButton label={favorited ? '取消收藏' : '收藏'} onClick={favorite}>
              <Star className={favorited ? 'fill-current' : ''} />
            </IconButton>
            {owned && (
              <IconButton label="编辑" onClick={onEdit}>
                <Pencil />
              </IconButton>
            )}
          </span>
        </a>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => window.open(link.url, '_blank', 'noopener')}>新标签打开</ContextMenuItem>
        <ContextMenuItem onSelect={() => void copy()}>复制链接</ContextMenuItem>
        <ContextMenuItem onSelect={favorite}>{favorited ? '取消收藏' : '收藏'}</ContextMenuItem>
        {owned && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem onSelect={onEdit}>编辑</ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  )
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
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
