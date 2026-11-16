import { useEffect, useState } from 'react'

import { SiteIcon } from '@/components/site-icon'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { hostnameOf } from '@/lib/format'
import type { PublicCategory } from '@/lib/types'

export function useCommandPalette() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((value) => !value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return { open, setOpen }
}

export function CommandPalette({
  open,
  onOpenChange,
  categories,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: PublicCategory[]
}) {
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="搜索链接"
      description="按名称、描述或域名搜索"
    >
      <CommandInput placeholder="搜索名称、描述或域名" />
      <CommandList>
        <CommandEmpty>没有匹配的链接</CommandEmpty>
        {categories.map((category) => (
          <CommandGroup key={category.id} heading={category.name}>
            {category.links.map((link) => (
              <CommandItem
                key={link.id}
                value={`${category.name} ${link.name} ${link.description} ${link.url} ${(link.envs ?? []).map((env) => env.url).join(' ')}`}
                onSelect={() => {
                  window.open(link.url, '_blank', 'noopener,noreferrer')
                  onOpenChange(false)
                }}
              >
                <SiteIcon name={link.name} icon={link.icon} url={link.url} className="size-7 rounded-lg text-xs" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{link.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {hostnameOf(link.url)}
                  </span>
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  )
}
