import { useEffect, useRef, useState } from 'react'

import { AppIcon } from '@/components/site-icon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { Tag } from '@/lib/types'

export function TagStrip({ tags }: { tags: Tag[] }) {
  const scroller = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState(false)
  const publicTags = tags.filter((tag) => tag.ownerId == null)
  const mine = tags.filter((tag) => tag.ownerId != null)

  useEffect(() => {
    const node = scroller.current
    if (!node) return
    const check = () => setOverflow(node.scrollWidth > node.clientWidth + 8)
    check()
    const observer = new ResizeObserver(check)
    observer.observe(node)
    return () => observer.disconnect()
  }, [tags])

  if (!tags.length) return null

  return (
    <div className="border-b bg-background/70">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2">
        <div ref={scroller} className="flex min-w-0 flex-1 items-center gap-4 overflow-x-auto">
          <TagGroup label="公共" tags={publicTags} />
          {mine.length > 0 && <TagGroup label="我的" tags={mine} mine />}
        </div>
        {(overflow || tags.length > 8) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="shrink-0">
                更多
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-80 w-56 overflow-auto">
              {publicTags.length > 0 && <DropdownMenuLabel>公共</DropdownMenuLabel>}
              {publicTags.map((tag) => (
                <TagMenuItem key={tag.id} tag={tag} />
              ))}
              {mine.length > 0 && publicTags.length > 0 && <DropdownMenuSeparator />}
              {mine.length > 0 && <DropdownMenuLabel>我的</DropdownMenuLabel>}
              {mine.map((tag) => (
                <TagMenuItem key={tag.id} tag={tag} />
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  )
}

function TagGroup({ tags, label, mine = false }: { tags: Tag[]; label: string; mine?: boolean }) {
  if (!tags.length) return null
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <span className="px-1 text-[11px] tracking-wide text-muted-foreground">{label}</span>
      {tags.map((tag) => (
        <a
          key={tag.id}
          href={tag.url}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-card py-1 pr-2.5 pl-1.5 text-xs hover:border-primary/40"
        >
          <AppIcon name={tag.name} icon={tag.icon || 'favicon'} url={tag.url} className="size-5 rounded-full bg-transparent p-0 text-[11px]" />
          {tag.name}
          {mine && (
            <Badge variant="secondary" className="h-4 px-1 text-[10px]">
              我的
            </Badge>
          )}
        </a>
      ))}
    </div>
  )
}

function TagMenuItem({ tag }: { tag: Tag }) {
  return (
    <DropdownMenuItem asChild>
      <a href={tag.url} target="_blank" rel="noreferrer noopener" className="flex items-center gap-2">
        <AppIcon name={tag.name} icon={tag.icon || 'favicon'} url={tag.url} className="size-5 rounded-md bg-transparent p-0 text-[11px]" />
        {tag.name}
      </a>
    </DropdownMenuItem>
  )
}
