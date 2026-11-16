import { toast } from 'sonner'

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
import { envFor, fillTemplate, mergedValues, missingRequired } from '@/lib/link-template'
import type { PublicCategory } from '@/lib/types'

export function CommandPalette({
  open,
  onOpenChange,
  categories,
  currentEnv,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: PublicCategory[]
  currentEnv: string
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
            {category.links.map((link) => {
              const env = envFor(link, currentEnv)
              return (
                <CommandItem
                  key={link.id}
                  value={`${category.name} ${link.name} ${link.description} ${link.url} ${(link.envs ?? []).map((env) => env.url).join(' ')}`}
                  onSelect={() => {
                    const values = mergedValues(link)
                    const missing = missingRequired(link, values)
                    if (missing.length > 0) {
                      toast.error(`请先在首页卡片里填写${missing.map((item) => item.label || item.key).join('、')}`)
                      onOpenChange(false)
                      return
                    }
                    window.open(fillTemplate(env.url, values), '_blank', 'noopener,noreferrer')
                    onOpenChange(false)
                  }}
                >
                  <SiteIcon name={link.name} icon={link.icon} url={link.url} className="size-7 rounded-lg text-xs" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{link.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {hostnameOf(env.url)}
                    </span>
                  </span>
                </CommandItem>
              )
            })}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  )
}
