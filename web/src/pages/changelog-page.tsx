import { createMemo, For } from 'solid-js'

import { History, Sparkles } from '@lucide/solid'

import { SiteHeader } from '@/components/site-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { formatChangelogTime } from '@/lib/changelog-time'
import { renderNote } from '@/lib/note'
import { useAppQuery, queryKeys } from '@/lib/query'
import type { ChangelogEntry } from '@/lib/types'

export function ChangelogPage() {
  const changelog = useAppQuery(() => ({ queryKey: queryKeys.changelog, queryFn: api.changelog }))
  const byYear = new Map<string, ChangelogEntry[]>()
  for (const entry of changelog.data ?? []) {
    const date = entry.releaseAt ?? entry.publishedAt
    const year = date ? new Date(date).getFullYear() : NaN
    const label = Number.isNaN(year) ? '未注明日期' : String(year)
    const group = byYear.get(label)
    if (group) group.push(entry)
    else byYear.set(label, [entry])
  }

  return (
    <div class="interior min-h-svh">
      <SiteHeader />
      <main class="workspace-frame interior-main mx-auto">
        <header class="interior-heading">
          <div class="flex items-center gap-3">
            <span class="interior-icon"><History aria-hidden="true" /></span>
            <h1>更新日志</h1>
          </div>
        </header>

        {changelog.isLoading && (
          <div class="grid gap-4" aria-label="正在加载更新日志">
            <Skeleton class="h-40 rounded-2xl" />
            <Skeleton class="h-40 rounded-2xl" />
          </div>
        )}

        {changelog.isError && (
          <div class="rounded-2xl border bg-card p-6" role="alert">
            <p class="font-medium">更新日志暂时无法加载</p>
            <p class="mt-1 text-sm text-muted-foreground">{(changelog.error as Error).message}</p>
            <Button class="mt-4" variant="outline" onClick={() => void changelog.refetch()}>
              重试
            </Button>
          </div>
        )}

        {changelog.isSuccess && changelog.data.length === 0 && (
          <div class="rounded-2xl border border-dashed bg-card px-6 py-14 text-center">
            <Sparkles class="mx-auto size-6 text-muted-foreground" />
            <p class="mt-3 font-medium">还没有公开更新</p>
            <p class="mt-1 text-sm text-muted-foreground">新版本发布后会出现在这里。</p>
          </div>
        )}

        {byYear.size > 0 && (
          <div class="changelog-layout">
            {byYear.size > 1 && (
              <nav aria-label="按年份查看更新" class="changelog-years">
                <For each={[...byYear.keys()]} keyed={(year) => year}>{(year) => (
                  <a href={`#releases-${year()}`}>{year()}</a>
                )}</For>
              </nav>
            )}
            <div class="min-w-0 space-y-6">
              <For each={[...byYear]}>{([year, entries]) => (
                <section id={`releases-${year}`} aria-labelledby={`year-${year}`} class="changelog-year">
                  <h2 id={`year-${year}`} class="mb-2 text-base font-semibold tracking-tight">{year}</h2>
                  <div class="interior-panel divide-y">
                    <For each={entries} keyed={(entry) => entry.id}>{(entry) => <ReleaseEntry entry={entry()} />}</For>
                  </div>
                </section>
              )}</For>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

function ReleaseEntry(props: { entry: ChangelogEntry }) {
  const date = createMemo(() => (props.entry.releaseAt ?? props.entry.publishedAt))

  return (
    <article class="px-4 py-4 sm:px-6">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 class="min-w-0 wrap-anywhere font-semibold tracking-tight">{props.entry.title}</h3>
        {props.entry.version !== props.entry.title && <Badge variant="secondary">{props.entry.version}</Badge>}
      </div>
      {date() && <time datetime={date() ?? undefined} class="mt-1 block text-xs tabular-nums text-muted-foreground">{formatChangelogTime(date() ?? '')}</time>}
      {props.entry.summary && <p class="mt-2 wrap-anywhere text-sm leading-6 text-muted-foreground">{props.entry.summary}</p>}
      {props.entry.body !== props.entry.title && (
        <div
          class="mt-2 min-w-0 wrap-anywhere text-sm leading-7 [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_p+p]:mt-3"
          innerHTML={renderNote(props.entry.body)}
        />
      )}
    </article>
  )
}
