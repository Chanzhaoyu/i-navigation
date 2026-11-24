import { Suspense, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { ArrowLeft, ChevronRight, Pin, Search } from 'lucide-react'

import { SiteHeader } from '@/components/site-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useToolPins } from '@/lib/tool-pins'
import { findTool, toolCategories, tools, type ToolCategory } from '@/tools/registry'

export function AppsPage() {
  const { toolId } = useParams({ strict: false })
  const tool = toolId ? findTool(toolId) : undefined
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<ToolCategory | '全部'>('全部')
  const { pinned, toggle } = useToolPins()
  const needle = query.trim().toLowerCase()
  const visible = tools.filter((item) =>
    (category === '全部' || item.category === category) &&
    `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(needle),
  )

  return (
    <div className="interior min-h-svh">
      <SiteHeader />
      <main className="workspace-frame interior-main mx-auto">
        {toolId ? (
          <>
            <Link to="/apps" className="interior-back"><ArrowLeft aria-hidden />全部应用</Link>
            {tool ? (
              <>
                <header className="interior-heading">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="interior-icon" data-tone={tool.category}><tool.icon aria-hidden /></span>
                    <div>
                      <h1>{tool.name}</h1>
                      <p>{tool.description}</p>
                    </div>
                  </div>
                  <Button variant="outline" aria-pressed={pinned(tool.id)} onClick={() => toggle(tool.id)}>
                    <Pin className={pinned(tool.id) ? 'fill-current' : ''} />
                    {pinned(tool.id) ? '已固定' : '固定到快捷工具'}
                  </Button>
                </header>
                <div className="interior-panel max-w-5xl p-4 sm:p-6">
                  <Suspense fallback={<Skeleton className="h-36" />}>
                    <tool.component key={tool.id} />
                  </Suspense>
                </div>
              </>
            ) : <h1 className="workspace-title">找不到这个应用</h1>}
          </>
        ) : (
          <>
            <header className="interior-heading">
              <h1>应用中心</h1>
              <div className="relative w-full sm:max-w-64">
                <Search aria-hidden className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索应用" aria-label="搜索应用" className="h-10 rounded-full bg-card ps-9" />
              </div>
            </header>
            <div className="interior-filters" role="group" aria-label="应用分类">
              {(['全部', ...toolCategories] as const).map((name) => (
                <Button key={name} type="button" aria-pressed={category === name} variant={category === name ? 'default' : 'outline'} className="rounded-full" onClick={() => setCategory(name)}>
                  {name}
                </Button>
              ))}
            </div>
            {visible.length > 0 ? (
              <div className="app-directory">
                {visible.map((item) => (
                  <article key={item.id} className="interior-panel app-tile">
                    <Link to="/apps/$toolId" params={{ toolId: item.id }} className="app-tile-link">
                      <span className="interior-icon" data-tone={item.category}><item.icon aria-hidden /></span>
                      <span className="min-w-0">
                        <span className="block wrap-anywhere font-semibold">{item.name}</span>
                        <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{item.description}</span>
                      </span>
                      <ChevronRight aria-hidden className="ms-auto size-4 shrink-0 text-muted-foreground" />
                    </Link>
                    <Button variant="ghost" size="icon-sm" className="me-2 shrink-0" aria-label={`固定 ${item.name}`} aria-pressed={pinned(item.id)} onClick={() => toggle(item.id)}>
                      <Pin className={pinned(item.id) ? 'fill-current text-primary' : 'text-muted-foreground'} />
                    </Button>
                  </article>
                ))}
              </div>
            ) : <p className="interior-panel p-8 text-center text-sm text-muted-foreground">没有匹配的应用。</p>}
          </>
        )}
      </main>
    </div>
  )
}
