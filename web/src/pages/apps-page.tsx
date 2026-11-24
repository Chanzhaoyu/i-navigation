import { Show, createSignal, createMemo, Loading, For } from 'solid-js'
import { Dynamic } from '@solidjs/web'

import { useParams } from '@solidjs/router'
import { ArrowLeft, ChevronRight, Pin, Search } from '@lucide/solid'

import { SiteHeader } from '@/components/site-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useToolPins } from '@/lib/tool-pins'
import { findTool, toolCategories, tools, type ToolCategory } from '@/tools/registry'

export function AppsPage() {
  const routeParams = useParams()
  const tool = createMemo(() => (routeParams.toolId ? findTool(routeParams.toolId) : undefined))
  const [query, setQuery] = createSignal('')
  const [category, setCategory] = createSignal<ToolCategory | '全部'>('全部')
  const toolPins = useToolPins()
  const needle = createMemo(() => (query().trim().toLowerCase()))
  const visible = createMemo(() => (tools.filter((item) =>
    (category() === '全部' || item.category === category()) &&
    `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(needle()),
  )))

  return (
    <div class="interior min-h-svh">
      <SiteHeader />
      <main class="workspace-frame interior-main mx-auto">
        {routeParams.toolId ? (
          <>
            <a href="/apps" class="interior-back"><ArrowLeft aria-hidden="true" />全部应用</a>
            <Show when={tool()} keyed fallback={<h1 class="workspace-title">找不到这个应用</h1>}>{(selected) => (
              <>
                <header class="interior-heading">
                  <div class="flex min-w-0 items-center gap-3">
                    <span class="interior-icon" data-tone={selected.category}><Dynamic component={selected.icon} aria-hidden="true" /></span>
                    <div>
                      <h1>{selected.name}</h1>
                      <p>{selected.description}</p>
                    </div>
                  </div>
                  <Button variant="outline" aria-pressed={(toolPins.pinned(selected.id)) ? 'true' : 'false'} onClick={() => toolPins.toggle(selected.id)}>
                    <Pin class={toolPins.pinned(selected.id) ? 'fill-current' : ''} />
                    {toolPins.pinned(selected.id) ? '已固定' : '固定到快捷工具'}
                  </Button>
                </header>
                <div class="interior-panel max-w-5xl p-4 sm:p-6">
                  <Loading fallback={<Skeleton class="h-36" />}>
                    <Dynamic component={selected.component} />
                  </Loading>
                </div>
              </>
            )}</Show>
          </>
        ) : (
          <>
            <header class="interior-heading">
              <h1>应用中心</h1>
              <div class="relative w-full sm:max-w-64">
                <Search aria-hidden="true" class="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input type="search" value={query()} onValueChange={setQuery} placeholder="搜索应用" aria-label="搜索应用" class="h-10 rounded-full bg-card ps-9" />
              </div>
            </header>
            <div class="interior-filters" role="group" aria-label="应用分类">
              <For each={(['全部', ...toolCategories] as const)} keyed={(name) => name}>{(name) => (
                <Button type="button" aria-pressed={(category() === name()) ? 'true' : 'false'} variant={category() === name() ? 'default' : 'outline'} class="rounded-full" onClick={() => setCategory(name())}>
                  {name()}
                </Button>
              )}</For>
            </div>
            {visible().length > 0 ? (
              <div class="app-directory">
                <For each={visible()} keyed={(item) => item.id}>{(item) => (
                  <article class="interior-panel app-tile">
                    <a href={`/apps/${item().id}`} class="app-tile-link">
                      <span class="interior-icon" data-tone={item().category}><Dynamic component={item().icon} aria-hidden="true" /></span>
                      <span class="min-w-0">
                        <span class="block wrap-anywhere font-semibold">{item().name}</span>
                        <span class="mt-1 block text-xs leading-relaxed text-muted-foreground">{item().description}</span>
                      </span>
                      <ChevronRight aria-hidden="true" class="ms-auto size-4 shrink-0 text-muted-foreground" />
                    </a>
                    <Button variant="ghost" size="icon-sm" class="me-2 shrink-0" aria-label={`固定 ${item().name}`} aria-pressed={(toolPins.pinned(item().id)) ? 'true' : 'false'} onClick={() => toolPins.toggle(item().id)}>
                      <Pin class={toolPins.pinned(item().id) ? 'fill-current text-primary' : 'text-muted-foreground'} />
                    </Button>
                  </article>
                )}</For>
              </div>
            ) : <p class="interior-panel p-8 text-center text-sm text-muted-foreground">没有匹配的应用。</p>}
          </>
        )}
      </main>
    </div>
  )
}
