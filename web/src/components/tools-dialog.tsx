import { Suspense, useState } from 'react'

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { findTool, tools } from '@/tools/registry'

export function ToolsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [current, setCurrent] = useState(tools[0]!.id)
  const tool = findTool(current)
  const Icon = tool.icon
  const Panel = tool.component

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(640px,85vh)] flex-col gap-0 overflow-hidden bg-card p-0 sm:max-w-4xl">
        <DialogHeader className="border-b px-4 py-3">
          <DialogTitle>应用</DialogTitle>
          <DialogDescription>常用小工具。新工具在 web/src/tools/registry.tsx 登记即可。</DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 flex-1 md:grid-cols-[200px_minmax(0,1fr)]">
          <aside className="flex gap-1 overflow-x-auto border-b p-2 md:flex-col md:overflow-y-auto md:border-r md:border-b-0">
            {tools.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCurrent(item.id)}
                className={cn(
                  'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm',
                  item.id === tool.id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                )}
              >
                <item.icon className="size-4" />
                {item.name}
              </button>
            ))}
          </aside>
          <div className="min-h-0 overflow-y-auto p-4">
            <div className="mb-3 flex items-center gap-2">
              <Icon className="size-4" />
              <h2 className="font-medium">{tool.name}</h2>
            </div>
            <Suspense fallback={<Skeleton className="h-40" />}>
              <Panel />
            </Suspense>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
