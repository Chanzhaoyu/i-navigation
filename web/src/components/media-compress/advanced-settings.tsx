import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ChevronDown, ChevronRight } from 'lucide-react'

type AdvancedSettingsProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
  summary?: ReactNode
  extra?: ReactNode
  disabled?: boolean
}

export function AdvancedSettings({
  open,
  onOpenChange,
  children,
  summary,
  extra,
  disabled,
}: AdvancedSettingsProps) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className="grid gap-0">
      <div className="flex items-center justify-between gap-2">
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            className="h-auto gap-1.5 px-0 py-0.5 text-sm font-medium text-muted-foreground hover:bg-transparent hover:text-foreground"
          >
            {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
            高级设置
          </Button>
        </CollapsibleTrigger>
        {extra ?? (summary ? (
          <span className="min-w-0 truncate text-xs text-muted-foreground">{summary}</span>
        ) : null)}
      </div>
      <CollapsibleContent className="grid gap-4 pt-3">{children}</CollapsibleContent>
    </Collapsible>
  )
}
