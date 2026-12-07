import { useQuery } from '@tanstack/react-query'
import { History, Sparkles } from 'lucide-react'

import { SiteHeader } from '@/components/site-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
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
          <div className="flex min-w-0 items-center gap-3">
            <span className="interior-icon"><History aria-hidden /></span>
            <div>
              <h1>更新日志</h1>
              <p>每个版本改了什么，按年份归档。</p>
            </div>
          </div>
        </header>

        {changelog.isLoading && (
          <div className="grid gap-4" aria-label="正在加载更新日志">
            <Skeleton className="h-40 rounded-2xl" />
            <Skeleton className="h-40 rounded-2xl" />
          </div>
        )}

        {changelog.isError && (
          <div className="interior-panel p-6" role="alert">
            <p className="font-medium">更新日志暂时无法加载</p>
            <p className="mt-1 text-sm text-muted-foreground">{(changelog.error as Error).message}</p>
            <Button className="mt-4" variant="outline" onClick={() => void changelog.refetch()}>
              重试
            </Button>
          </div>
        )}

        {changelog.isSuccess && changelog.data.length === 0 && (
          <div className="interior-panel">
            <Empty className="border-0 py-16">
              <EmptyHeader>
                <EmptyMedia variant="icon"><Sparkles aria-hidden /></EmptyMedia>
                <EmptyTitle>还没有公开更新</EmptyTitle>
                <EmptyDescription>新版本发布后会出现在这里。</EmptyDescription>
              </EmptyHeader>
            </Empty>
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
            <div className="flex min-w-0 flex-col gap-7">
              {[...byYear].map(([year, entries]) => (
                <section key={year} id={`releases-${year}`} aria-labelledby={`year-${year}`} className="changelog-year">
                  <h2 id={`year-${year}`} className="mb-2 text-base font-semibold tracking-tight">{year}</h2>
                  <div className="interior-panel divide-y divide-border/70">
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
    <article className="px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h3 className="min-w-0 wrap-anywhere font-semibold tracking-tight">{entry.title}</h3>
        {entry.version !== entry.title && <Badge variant="secondary">{entry.version}</Badge>}
        {date && <time dateTime={date} className="ms-auto shrink-0 text-xs tabular-nums text-muted-foreground">{formatChangelogTime(date)}</time>}
      </div>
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
