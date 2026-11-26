import { Suspense, useState } from 'react'
import { Link } from '@tanstack/react-router'

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useToolPins } from '@/lib/tool-pins'
import { cn } from '@/lib/utils'
import { findTool, tools } from '@/tools/registry'

export function ToolsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { pins } = useToolPins()
  const pinned = pins.map((id) => findTool(id)).filter((tool) => tool != null)
  const list = pinned.length > 0 ? pinned : tools.slice(0, 4)
  const [current, setCurrent] = useState(list[0]?.id ?? tools[0]!.id)
  const tool = list.find((item) => item.id === current) ?? list[0] ?? tools[0]!
  const Icon = tool.icon
  const Panel = tool.component

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(54rem,90dvh)] w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden bg-card p-0 sm:max-w-none">
        <DialogHeader className="shrink-0 border-b py-3 ps-4 pe-10">
          <DialogTitle>应用</DialogTitle>
          <DialogDescription>固定的应用会出现在这里。</DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[13rem_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]">
          <aside className="flex min-h-0 min-w-0 gap-1 overflow-auto border-b p-2 md:flex-col md:border-r md:border-b-0">
            {list.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={item.id === tool.id}
                onClick={() => setCurrent(item.id)}
                className={cn(
                  'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm',
                  item.id === tool.id ? 'bg-primary/12 font-medium text-primary' : 'hover:bg-muted',
                )}
              >
                <item.icon className="size-4" />
                {item.name}
              </button>
            ))}
            <Button variant="ghost" size="sm" className="mt-auto justify-start" asChild>
              <Link to="/apps" onClick={() => onOpenChange(false)}>
                全部应用
              </Link>
            </Button>
          </aside>
          <div className="min-h-0 min-w-0 overflow-auto p-4">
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
