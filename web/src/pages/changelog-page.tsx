import { useQuery } from '@tanstack/react-query'
import { History, Sparkles } from 'lucide-react'

import { SiteHeader } from '@/components/site-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { formatChangelogTime } from '@/lib/changelog-time'
import { renderNote } from '@/lib/note'
import { queryKeys } from '@/lib/query'
import type { ChangelogEntry } from '@/lib/types'

export function ChangelogPage() {
  const changelog = useQuery({ queryKey: queryKeys.changelog, queryFn: api.changelog })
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
    <div className="interior min-h-svh">
      <SiteHeader />
      <main className="workspace-frame interior-main mx-auto">
        <header className="interior-heading">
          <div className="flex items-center gap-3">
            <span className="interior-icon"><History aria-hidden /></span>
            <h1>更新日志</h1>
          </div>
        </header>

        {changelog.isLoading && (
          <div className="grid gap-4" aria-label="正在加载更新日志">
            <Skeleton className="h-40 rounded-2xl" />
            <Skeleton className="h-40 rounded-2xl" />
          </div>
        )}

        {changelog.isError && (
          <div className="rounded-2xl border bg-card p-6" role="alert">
            <p className="font-medium">更新日志暂时无法加载</p>
            <p className="mt-1 text-sm text-muted-foreground">{(changelog.error as Error).message}</p>
            <Button className="mt-4" variant="outline" onClick={() => void changelog.refetch()}>
              重试
            </Button>
          </div>
        )}

        {changelog.isSuccess && changelog.data.length === 0 && (
          <div className="rounded-2xl border border-dashed bg-card px-6 py-14 text-center">
            <Sparkles className="mx-auto size-6 text-muted-foreground" />
            <p className="mt-3 font-medium">还没有公开更新</p>
            <p className="mt-1 text-sm text-muted-foreground">新版本发布后会出现在这里。</p>
          </div>
        )}

        {byYear.size > 0 && (
          <div className="changelog-layout">
            {byYear.size > 1 && (
              <nav aria-label="按年份查看更新" className="changelog-years">
                {[...byYear.keys()].map((year) => (
                  <a href={`#releases-${year}`} key={year}>{year}</a>
                ))}
              </nav>
            )}
            <div className="min-w-0 space-y-6">
              {[...byYear].map(([year, entries]) => (
                <section key={year} id={`releases-${year}`} aria-labelledby={`year-${year}`} className="changelog-year">
                  <h2 id={`year-${year}`} className="mb-2 text-base font-semibold tracking-tight">{year}</h2>
                  <div className="interior-panel divide-y">
                    {entries.map((entry) => <ReleaseEntry key={entry.id} entry={entry} />)}
                  </div>
                </section>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

function ReleaseEntry({ entry }: { entry: ChangelogEntry }) {
  const date = entry.releaseAt ?? entry.publishedAt

  return (
    <article className="px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="min-w-0 wrap-anywhere font-semibold tracking-tight">{entry.title}</h3>
        {entry.version !== entry.title && <Badge variant="secondary">{entry.version}</Badge>}
      </div>
      {date && <time dateTime={date} className="mt-1 block text-xs tabular-nums text-muted-foreground">{formatChangelogTime(date)}</time>}
      {entry.summary && <p className="mt-2 wrap-anywhere text-sm leading-6 text-muted-foreground">{entry.summary}</p>}
      {entry.body !== entry.title && (
        <div
          className="mt-2 min-w-0 wrap-anywhere text-sm leading-7 [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_p+p]:mt-3"
          dangerouslySetInnerHTML={{ __html: renderNote(entry.body) }}
        />
      )}
    </article>
  )
}
