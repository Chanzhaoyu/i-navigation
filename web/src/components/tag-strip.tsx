import { useEffect, useRef, useState } from 'react'

import { AppIcon } from '@/components/site-icon'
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

export function TagStrip({ tags, bare = false }: { tags: Tag[]; bare?: boolean }) {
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
    <div className={bare ? '' : 'border-b bg-background/80'}>
      <div className={bare ? 'flex h-8 items-center gap-2' : 'mx-auto flex h-8 max-w-[100rem] items-center gap-2 px-3 md:px-5'}>
        <div ref={scroller} className="flex min-w-0 flex-1 items-center gap-4 overflow-x-auto">
          <TagGroup label="公共" tags={publicTags} />
          {mine.length > 0 && <TagGroup label="我的" tags={mine} />}
        </div>
        {(overflow || tags.length > 8) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="xs" className="shrink-0">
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

function TagGroup({ tags, label }: { tags: Tag[]; label: string }) {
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
          className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full border bg-card pr-2 pl-1 text-[11px] hover:border-primary/40"
        >
          <AppIcon name={tag.name} icon={tag.icon || 'favicon'} url={tag.url} className="size-4 rounded-full bg-transparent p-0 text-[10px]" />
          {tag.name}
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
