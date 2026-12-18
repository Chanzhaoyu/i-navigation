import { Suspense, useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { ArrowLeft, ChevronRight, Pin, Search } from 'lucide-react'

import { SiteHeader } from '@/components/site-header'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useToolPins } from '@/lib/tool-pins'
import { findTool, toolCategories, tools, type ToolCategory } from '@/tools/registry'

type Filter = ToolCategory | '全部'

export function AppsPage() {
  const { toolId } = useParams({ strict: false })
  const tool = toolId ? findTool(toolId) : undefined
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Filter>('全部')
  const { pinned, toggle } = useToolPins()
  const needle = query.trim().toLowerCase()
  const visible = useMemo(() => tools.filter((item) =>
    (category === '全部' || item.category === category) &&
    `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(needle),
  ), [category, needle])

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
                    <Pin data-icon="inline-start" className={pinned(tool.id) ? 'fill-current text-primary' : undefined} />
                    {pinned(tool.id) ? '已固定' : '固定到快捷工具'}
                  </Button>
                </header>
                <div className={tool.id === 'compress' ? 'w-full' : 'interior-panel w-full p-4 sm:p-6'}>
                  <Suspense fallback={<Skeleton className="h-36 rounded-lg" />}>
                    <tool.component key={tool.id} />
                  </Suspense>
                </div>
              </>
            ) : <h1 className="workspace-title">找不到这个应用</h1>}
          </>
        ) : (
          <>
            <header className="interior-heading">
              <div className="min-w-0">
                <h1>应用中心</h1>
                <p>不离开浏览器的小工具，常用的可以固定到顶栏。</p>
              </div>
              <InputGroup className="h-10 w-full rounded-full bg-card sm:max-w-72">
                <InputGroupAddon>
                  <Search aria-hidden />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索应用"
                  aria-label="搜索应用"
                />
              </InputGroup>
            </header>
            <div className="interior-filters">
              <ToggleGroup
                type="single"
                value={category}
                spacing={2}
                onValueChange={(value) => value && setCategory(value as Filter)}
                aria-label="应用分类"
              >
                {(['全部', ...toolCategories] as const).map((name) => (
                  <ToggleGroupItem key={name} value={name} aria-label={name} className="rounded-full px-3.5">
                    {name}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            {visible.length > 0 ? (
              <div className="app-directory">
                {visible.map((item) => (
                  <article key={item.id} className="interior-panel app-tile">
                    <Link to="/apps/$toolId" params={{ toolId: item.id }} className="app-tile-link">
                      <span className="interior-icon" data-tone={item.category}><item.icon aria-hidden /></span>
                      <span className="min-w-0">
                        <span className="block wrap-anywhere font-semibold tracking-tight">{item.name}</span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{item.description}</span>
                      </span>
                      <ChevronRight aria-hidden className="ms-auto size-4 shrink-0 text-muted-foreground/70" />
                    </Link>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="me-2 shrink-0"
                      aria-label={`固定 ${item.name}`}
                      aria-pressed={pinned(item.id)}
                      onClick={() => toggle(item.id)}
                    >
                      <Pin className={pinned(item.id) ? 'fill-current text-primary' : 'text-muted-foreground'} />
                    </Button>
                  </article>
                ))}
              </div>
            ) : (
              <div className="interior-panel">
                <Empty className="border-0 py-12">
                  <EmptyHeader>
                    <EmptyMedia variant="icon"><Search aria-hidden /></EmptyMedia>
                    <EmptyTitle>没有匹配的应用</EmptyTitle>
                    <EmptyDescription>换个关键词，或切回「全部」分类。</EmptyDescription>
                  </EmptyHeader>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => { setQuery(''); setCategory('全部') }}
                  >
                    清除筛选
                  </Button>
                </Empty>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}
