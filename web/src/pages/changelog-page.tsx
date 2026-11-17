import { useQuery } from '@tanstack/react-query'
import { History, Sparkles } from 'lucide-react'

import { SiteHeader } from '@/components/site-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { renderNote } from '@/lib/note'
import { queryKeys } from '@/lib/query'

export function ChangelogPage() {
  const changelog = useQuery({ queryKey: queryKeys.changelog, queryFn: api.changelog })

  return (
    <div className="min-h-svh bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:py-16">
        <header className="mb-10 flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
            <History className="size-6" />
          </span>
          <div>
            <h1 className="font-heading text-3xl tracking-tight sm:text-4xl">更新日志</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              功能改进、体验调整和重要修复都会记录在这里。
            </p>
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

        {changelog.isSuccess && changelog.data.length > 0 && (
          <div className="relative grid gap-5 before:absolute before:inset-y-5 before:left-[1.15rem] before:w-px before:bg-border sm:pl-14 sm:before:left-[1.65rem]">
            {changelog.data.map((entry) => (
              <article
                key={entry.id}
                className="relative rounded-2xl border bg-card px-5 py-5 shadow-[0_18px_50px_-38px_rgb(0_0_0/0.45)] sm:px-6"
              >
                <span className="absolute top-6 -left-[2.85rem] hidden size-[1.1rem] rounded-full border-4 border-background bg-primary sm:block" />
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{entry.version}</Badge>
                  {entry.publishedAt && (
                    <time
                      dateTime={entry.publishedAt}
                      className="text-xs text-muted-foreground"
                    >
                      {formatPublishedAt(entry.publishedAt)}
                    </time>
                  )}
                </div>
                <h2 className="mt-3 font-heading text-2xl tracking-tight">{entry.title}</h2>
                {entry.summary && <p className="mt-2 text-sm leading-6 text-muted-foreground">{entry.summary}</p>}
                <div
                  className="mt-5 text-sm leading-7 [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_p+p]:mt-3"
                  dangerouslySetInnerHTML={{ __html: renderNote(entry.body) }}
                />
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

function formatPublishedAt(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date)
}
