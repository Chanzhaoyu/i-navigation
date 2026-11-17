import { useEffect, useRef, useState } from 'react'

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
    <nav aria-label="常用入口" className="flex min-w-0 flex-1 items-center gap-2">
      <span aria-hidden="true" className="shrink-0 text-xs font-medium text-muted-foreground">常用入口</span>
      <div ref={scroller} className="flex min-w-0 flex-1 items-center gap-3 overflow-x-auto p-0.5">
        <TagGroup label={mine.length > 0 ? '公共' : undefined} tags={publicTags} />
        <TagGroup label={publicTags.length > 0 ? '我的' : undefined} tags={mine} />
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
    </nav>
  )
}

function TagGroup({ tags, label }: { tags: Tag[]; label?: string }) {
  if (!tags.length) return null
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {label && <span className="mr-1 text-xs text-muted-foreground">{label}</span>}
      {tags.map((tag) => (
        <a
          key={tag.id}
          href={tag.url}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex min-h-8 shrink-0 items-center rounded-md px-2 text-[0.8125rem] font-medium hover:bg-muted hover:text-primary hover:underline"
        >
          {tag.name}
        </a>
      ))}
    </div>
  )
}

function TagMenuItem({ tag }: { tag: Tag }) {
  return (
    <DropdownMenuItem asChild>
      <a href={tag.url} target="_blank" rel="noreferrer noopener">
        {tag.name}
      </a>
    </DropdownMenuItem>
  )
}
