import { Suspense, useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { Pin } from 'lucide-react'

import { SiteHeader } from '@/components/site-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToolPins } from '@/lib/tool-pins'
import { cn } from '@/lib/utils'
import { findTool, toolCategories, tools, type ToolCategory } from '@/tools/registry'

export function AppsPage() {
  const params = useParams({ strict: false }) as { toolId?: string }
  const tool = params.toolId ? findTool(params.toolId) : undefined
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<ToolCategory | '全部'>('全部')
  const { pinned, toggle } = useToolPins()
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return tools.filter((item) => {
      if (category !== '全部' && item.category !== category) return false
      if (!needle) return true
      return `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(needle)
    })
  }, [query, category])

  return (
    <div className="min-h-svh bg-background">
      <SiteHeader />
      <div className="mx-auto grid max-w-[100rem] md:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="border-b p-3 md:sticky md:top-12 md:h-[calc(100vh-3rem)] md:overflow-y-auto md:border-r md:border-b-0">
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索应用" aria-label="搜索应用" />
          <nav className="mt-3 grid gap-1 text-sm" aria-label="应用分类">
            <CategoryButton label="全部" count={tools.length} active={category === '全部'} onClick={() => setCategory('全部')} />
            {toolCategories.map((item) => (
              <CategoryButton
                key={item}
                label={item}
                count={tools.filter((tool) => tool.category === item).length}
                active={category === item}
                onClick={() => setCategory(item)}
              />
            ))}
          </nav>
        </aside>
        <main className="min-w-0 p-4 md:p-6">
          {params.toolId && !tool && <p className="text-sm text-muted-foreground">没有这个应用。</p>}
          {tool && (
            <div>
              <div className="mb-4 flex items-center gap-3">
                <tool.icon className="size-5" />
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">{tool.name}</h1>
                  <p className="text-sm text-muted-foreground">{tool.description}</p>
                </div>
                <Button variant={pinned(tool.id) ? 'secondary' : 'outline'} size="sm" className="ml-auto" onClick={() => toggle(tool.id)}>
                  <Pin />
                  {pinned(tool.id) ? '已钉住' : '钉到快捷启动'}
                </Button>
              </div>
              <Suspense fallback={<p className="text-sm text-muted-foreground">正在打开…</p>}>
                <tool.component />
              </Suspense>
            </div>
          )}
          {!params.toolId && (
            <div>
              <h1 className="text-xl font-semibold tracking-tight">应用中心</h1>
              <p className="mt-1 text-sm text-muted-foreground">钉住的工具会出现在首页的快捷启动里。</p>
              <div className="nav-grid mt-4 grid sm:grid-cols-2 xl:grid-cols-3">
                {visible.map((item) => (
                  <div key={item.id} className="nav-card flex items-start gap-3 rounded-xl px-3">
                    <item.icon className="mt-0.5 size-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <Link to="/apps/$toolId" params={{ toolId: item.id }} className="font-medium hover:underline">
                        {item.name}
                      </Link>
                      <p className="truncate text-[12px] text-muted-foreground">{item.description}</p>
                    </div>
                    <Button variant="ghost" size="icon-sm" aria-label={pinned(item.id) ? '取消钉住' : '钉住'} onClick={() => toggle(item.id)}>
                      <Pin className={pinned(item.id) ? 'fill-current' : ''} />
                    </Button>
                  </div>
                ))}
              </div>
              {visible.length === 0 && <p className="mt-6 text-sm text-muted-foreground">没有匹配的应用。</p>}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

function CategoryButton({
  label,
  count,
  active,
  onClick,
}: {
  label: string
  count: number
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center justify-between rounded-md px-2.5 py-1.5 text-left',
        active ? 'bg-primary/12 font-medium text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      {label}
      <span className="text-[11px] tabular-nums opacity-70">{count}</span>
    </button>
  )
}
