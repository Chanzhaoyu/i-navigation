import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight, CalendarDays, LayoutGrid, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { CommandPalette, useCommandPalette } from '@/components/command-palette'
import { ToolsDialog } from '@/components/tools-dialog'
import { SiteIcon } from '@/components/site-icon'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api, getToken } from '@/lib/api'
import { hostnameOf } from '@/lib/format'
import { queryKeys } from '@/lib/query'
import { cn } from '@/lib/utils'

function useModLabel() {
  const [label, setLabel] = useState('Ctrl')
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.userAgent)) setLabel('⌘')
  }, [])
  return label
}

export function HomePage() {
  const palette = useCommandPalette()
  const [toolsOpen, setToolsOpen] = useState(false)
  const mod = useModLabel()
  const loggedIn = !!getToken()
  const tags = useQuery({ queryKey: ['tags', loggedIn], queryFn: api.tags })
  const quote = useQuery({ queryKey: ['quote'], queryFn: api.quote })
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn })
  const [query, setQuery] = useState('')
  const [activeId, setActiveId] = useState<number | null>(null)
  const navigation = useQuery({
    queryKey: queryKeys.navigation,
    queryFn: api.navigation,
  })

  const categories = navigation.data ?? []
  const needle = query.trim().toLowerCase()
  const visible = useMemo(() => {
    return categories
      .map((category) => ({
        ...category,
        links: category.links.filter((link) => {
          if (!needle) return true
          return [category.name, link.name, link.description, link.url, hostnameOf(link.url)]
            .join(' ')
            .toLowerCase()
            .includes(needle)
        }),
      }))
      .filter((category) => (needle ? category.links.length > 0 : true))
  }, [categories, needle])

  const linkCount = categories.reduce((sum, category) => sum + category.links.length, 0)

  useEffect(() => {
    if (!visible.length) return
    const nodes = visible
      .map((category) => document.getElementById(`cat-${category.id}`))
      .filter((node): node is HTMLElement => node !== null)
    if (!nodes.length) return
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        const id = hit?.target.id.replace('cat-', '')
        if (id) setActiveId(Number(id))
      },
      { rootMargin: '-20% 0px -55% 0px', threshold: [0.1, 0.4, 1] },
    )
    for (const node of nodes) observer.observe(node)
    return () => observer.disconnect()
  }, [visible])

  function jumpTo(id: number) {
    setActiveId(id)
    document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="relative min-h-svh">
      <div className="bg-dots pointer-events-none fixed inset-0 opacity-80" />
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
          <a href="#top" className="font-heading shrink-0 text-2xl tracking-tight">
            拾贰
          </a>
          <div className="hidden max-w-[28%] items-center gap-1 overflow-x-auto lg:flex">
            {(tags.data ?? []).map((tag) => (
              <a
                key={tag.id}
                href={tag.url}
                target="_blank"
                rel="noreferrer noopener"
                className="shrink-0 rounded-full border bg-card px-2.5 py-1 text-xs hover:border-primary/40"
              >
                {tag.name}
              </a>
            ))}
          </div>
          {quote.data && (
            <p className="hidden min-w-0 flex-1 truncate text-sm text-muted-foreground italic xl:block" title={`${quote.data.text} — ${quote.data.from}`}>
              {quote.data.text}
            </p>
          )}
          <button
            type="button"
            onClick={() => palette.setOpen(true)}
            className="ml-auto hidden h-9 min-w-64 items-center gap-2 rounded-full border bg-card px-3 text-sm text-muted-foreground shadow-sm md:flex"
          >
            <Search className="size-4" />
            <span className="flex-1 text-left">搜索链接</span>
            <kbd className="rounded-md border bg-muted px-1.5 py-0.5 text-[10px]">{mod}K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <Button variant="outline" size="icon" asChild aria-label="日历">
              <Link to="/calendar">
                <CalendarDays />
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => setToolsOpen(true)}>
              <LayoutGrid />
              应用
            </Button>
            <ThemeToggle />
            {me.data?.role === 'admin' && (
              <Button variant="outline" size="sm" asChild>
                <Link to="/admin/links">管理</Link>
              </Button>
            )}
            {loggedIn ? (
              <Button variant="outline" size="sm" asChild>
                <Link to="/me">我的</Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" asChild>
                <Link to="/admin/login">登录</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="relative mx-auto grid max-w-6xl gap-8 px-4 py-8 md:grid-cols-[13rem_minmax(0,1fr)] md:py-12">
        <aside className="hidden md:block">
          <nav className="sticky top-24 space-y-1" aria-label="分类">
            {visible.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => jumpTo(category.id)}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition',
                  activeId === category.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-card hover:text-foreground',
                )}
              >
                <span className="truncate">
                  <span className="mr-2">{category.icon}</span>
                  {category.name}
                </span>
                <span className="text-xs opacity-70">{category.links.length}</span>
              </button>
            ))}
          </nav>
        </aside>

        <div className="min-w-0">
          <section className="mb-8 max-w-2xl">
            <p className="text-xs font-medium tracking-[0.22em] text-primary uppercase">Personal navigation</p>
            <h1 className="font-heading mt-3 text-4xl leading-tight text-balance sm:text-5xl">
              把常去的地方，放在顺手的位置。
            </h1>
            <p className="mt-3 max-w-xl text-muted-foreground">
              拾贰是你自己的导航页。分类、搜索，点一下就走。
            </p>
            <div className="relative mt-6">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="在页面里过滤，或按快捷键打开命令面板"
                className="h-11 rounded-full bg-card pr-16 pl-9 shadow-sm"
                aria-label="过滤链接"
              />
              <button
                type="button"
                onClick={() => palette.setOpen(true)}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full border bg-muted px-2 py-1 text-[11px] text-muted-foreground"
              >
                {mod}K
              </button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              {categories.length} 个分类 · {linkCount} 个链接
            </p>
          </section>

          {visible.length > 0 && (
            <div className="sticky top-16 z-30 -mx-4 mb-6 flex gap-2 overflow-x-auto border-b bg-background/90 px-4 py-2 backdrop-blur md:hidden">
              {visible.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => jumpTo(category.id)}
                  className={cn(
                    'shrink-0 rounded-full border px-3 py-1 text-sm',
                    activeId === category.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card',
                  )}
                >
                  {category.icon} {category.name}
                </button>
              ))}
            </div>
          )}

          {navigation.isLoading && (
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 6 }, (_, index) => (
                <Skeleton key={index} className="h-28 rounded-2xl" />
              ))}
            </div>
          )}

          {navigation.isError && (
            <div className="rounded-2xl border bg-card p-6">
              <p className="font-medium">导航没有加载出来</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {(navigation.error as Error).message}
              </p>
              <Button className="mt-4" variant="outline" onClick={() => navigation.refetch()}>
                重试
              </Button>
            </div>
          )}

          {!navigation.isLoading && !navigation.isError && visible.length === 0 && (
            <div className="rounded-2xl border border-dashed bg-card/70 p-8 text-center">
              <p className="font-heading text-2xl">没有匹配的链接</p>
              <p className="mt-2 text-sm text-muted-foreground">换个词，或者清空搜索。</p>
              {query && (
                <Button className="mt-4" variant="outline" onClick={() => setQuery('')}>
                  清空
                </Button>
              )}
            </div>
          )}

          <div className="space-y-10">
            {visible.map((category) => (
              <section key={category.id} id={`cat-${category.id}`} className="scroll-mt-24">
                <div className="mb-3 flex items-end justify-between gap-3">
                  <h2 className="font-heading text-3xl">
                    <span className="mr-2 text-xl">{category.icon}</span>
                    {category.name}
                  </h2>
                  <span className="text-xs text-muted-foreground">{category.links.length}</span>
                </div>
                {category.links.length === 0 ? (
                  <p className="text-sm text-muted-foreground">这个分类还没有启用的链接。</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {category.links.map((link) => (
                      <a
                        key={link.id}
                        href={link.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="group relative flex gap-3 overflow-hidden rounded-2xl border bg-card p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                      >
                        <span className="absolute inset-x-6 top-0 h-px bg-primary/0 transition group-hover:bg-primary/70" />
                        <SiteIcon name={link.name} icon={link.icon} url={link.url} />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1">
                            <span className="truncate font-medium">{link.name}</span>
                            <ArrowUpRight className="size-4 shrink-0 opacity-0 transition group-hover:opacity-70" />
                          </span>
                          <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">
                            {link.description || '没有描述'}
                          </span>
                          <span className="mt-2 block truncate text-xs text-muted-foreground/80">
                            {hostnameOf(link.url)}
                          </span>
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
      </main>
      <CommandPalette open={palette.open} onOpenChange={palette.setOpen} categories={categories} />
      <ToolsDialog open={toolsOpen} onOpenChange={setToolsOpen} />
    </div>
  )
}
