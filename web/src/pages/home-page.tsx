import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowDownWideNarrow, CalendarDays, FolderClosed, PanelsTopLeft, Star } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'

import { CommandPalette } from '@/components/command-palette'
import { CountdownStrip } from '@/components/countdown-strip'
import { Field } from '@/components/field'
import { BannerWeather } from '@/components/banner-weather'
import { LinkCard } from '@/components/link-card'
import { AppIcon } from '@/components/site-icon'
import { SiteHeader } from '@/components/site-header'
import { TagStrip } from '@/components/tag-strip'
import { useTheme } from '@/components/theme-provider'
import { ToolsDialog } from '@/components/tools-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { api, getToken } from '@/lib/api'
import { linkAddressError } from '@/lib/format'
import { lunarLabel } from '@/lib/lunar'
import { invalidateNavigation, queryClient, queryKeys } from '@/lib/query'
import { useCommandPalette } from '@/lib/use-command-palette'
import type { PublicCategory, PublicLink } from '@/lib/types'
import { toast } from 'sonner'

type Scope = 'all' | 'public' | 'mine' | 'saved'
type SortMode = 'default' | 'name'

function greeting(name?: string) {
  const hour = new Date().getHours()
  const hello = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'
  return name ? `${hello}，${name}` : hello
}

function todayLabel() {
  const now = new Date()
  const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()]
  return `${now.getMonth() + 1}月${now.getDate()}日 星期${week}`
}

export function HomePage() {
  const palette = useCommandPalette()
  const { appearance: { bannerStyle, bannerImage, bannerWeather } } = useTheme()
  const [toolsOpen, setToolsOpen] = useState(false)
  const loggedIn = !!getToken()
  const tags = useQuery({ queryKey: queryKeys.tags(loggedIn), queryFn: api.tags })
  const quote = useQuery({ queryKey: queryKeys.quote, queryFn: api.quote })
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn })
  const [today] = useState(todayLabel)
  const [todayLunar, setTodayLunar] = useState('')
  useEffect(() => {
    let cancelled = false
    const now = new Date()
    void lunarLabel(now.getFullYear(), now.getMonth() + 1, now.getDate()).then((lunar) => {
      if (!cancelled) setTodayLunar(lunar)
    })
    return () => {
      cancelled = true
    }
  }, [])
  const navigation = useQuery({
    queryKey: queryKeys.navigation,
    queryFn: api.navigation,
  })
  const [scope, setScope] = useState<Scope>('all')
  const [sortMode, setSortMode] = useState<SortMode>('default')
  const [editing, setEditing] = useState<(PublicLink & { categoryId: number }) | null>(null)
  const favorites = useQuery({ queryKey: queryKeys.favorites, queryFn: api.favorites, enabled: loggedIn })
  const favoriteIds = useMemo(() => new Set(favorites.data?.ids ?? []), [favorites.data])
  const [activeId, setActiveId] = useState<number | null>(null)
  const [offset, setOffset] = useState(52)
  const stackRef = useRef<HTMLDivElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const mobileNavRef = useRef<HTMLElement>(null)
  const directoryRef = useRef<HTMLElement>(null)
  const jumpTarget = useRef<number | null>(null)
  const jumpTimer = useRef(0)

  const categories = useMemo(() => navigation.data ?? [], [navigation.data])
  const ordered = useMemo(() => {
    const prepared = categories
      .map((category) => ({
        ...category,
        links: category.links.filter((link) => {
          if (scope === 'saved') return favoriteIds.has(link.id)
          if (scope === 'public') return link.ownerId == null
          if (scope === 'mine') return link.ownerId != null
          return true
        }),
      }))
      .filter((category) => {
        if (scope === 'saved') return category.links.length > 0
        if (scope === 'public') return category.ownerId == null
        if (scope === 'mine') return category.ownerId != null || category.links.length > 0
        return true
      })
    const mine = prepared.filter((category) => category.ownerId != null)
    const shared = prepared.filter((category) => category.ownerId == null)
    return loggedIn ? [...mine, ...shared] : shared
  }, [categories, favoriteIds, loggedIn, scope])
  const linkCount = ordered.reduce((sum, category) => sum + category.links.length, 0)
  const activeCategoryId = ordered.some((category) => category.id === activeId)
    ? activeId
    : (ordered[0]?.id ?? null)

  useEffect(() => {
    const node = stackRef.current
    if (!node) return
    const measure = () => setOffset(Math.ceil(node.getBoundingClientRect().height))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const sections = ordered.flatMap(({ id }) => {
      const node = document.getElementById(`cat-${id}`)
      return node ? [{ id, node }] : []
    })
    let frame = 0
    function pick() {
      frame = 0
      if (jumpTarget.current != null || !sections.length) return
      const atBottom = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
      const visible = atBottom
        ? sections.at(-1)
        : sections.findLast(({ node }) => node.getBoundingClientRect().top <= offset + 40) ?? sections[0]
      if (visible) setActiveId(visible.id)
    }
    function unlock() {
      window.clearTimeout(jumpTimer.current)
      jumpTarget.current = null
    }
    function onScroll() {
      if (jumpTarget.current != null) {
        window.clearTimeout(jumpTimer.current)
        jumpTimer.current = window.setTimeout(unlock, 200)
      } else if (!frame) {
        frame = window.requestAnimationFrame(pick)
      }
    }
    function interrupt() {
      unlock()
      onScroll()
    }
    pick()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('scrollend', unlock)
    window.addEventListener('wheel', interrupt, { passive: true })
    window.addEventListener('touchmove', interrupt, { passive: true })
    return () => {
      window.cancelAnimationFrame(frame)
      unlock()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('scrollend', unlock)
      window.removeEventListener('wheel', interrupt)
      window.removeEventListener('touchmove', interrupt)
    }
  }, [ordered, offset])

  useEffect(() => {
    if (activeCategoryId == null) return
    for (const nav of [sidebarRef.current, mobileNavRef.current]) {
      const button = nav?.querySelector<HTMLElement>(`[data-cat="${activeCategoryId}"]`)
      if (!nav || !button || nav.clientWidth === 0) continue
      const outer = nav.getBoundingClientRect()
      const inner = button.getBoundingClientRect()
      if (inner.bottom > outer.bottom) nav.scrollTop += inner.bottom - outer.bottom + 8
      if (inner.top < outer.top) nav.scrollTop += inner.top - outer.top - 8
      if (inner.right > outer.right) nav.scrollLeft += inner.right - outer.right + 12
      if (inner.left < outer.left) nav.scrollLeft += inner.left - outer.left - 12
    }
  }, [activeCategoryId])

  function jumpTo(id: number) {
    const section = document.getElementById(`cat-${id}`)
    if (!section) return
    setActiveId(id)
    window.clearTimeout(jumpTimer.current)
    jumpTarget.current = id
    jumpTimer.current = window.setTimeout(() => { jumpTarget.current = null }, 200)
    section.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  function selectScope(next: Scope) {
    jumpTarget.current = null
    if (next !== scope) {
      setScope(next)
      setActiveId(null)
    }
    if (directoryRef.current && directoryRef.current.getBoundingClientRect().top < offset + 16) {
      directoryRef.current.scrollIntoView({ behavior: 'instant' })
    }
  }

  const mineCategories = ordered.filter((category) => category.ownerId != null)
  const publicCategories = ordered.filter((category) => category.ownerId == null)
  const quoteLine = quote.data
    ? `「${quote.data.text}」${quote.data.from ? ` — ${quote.data.from}` : ''}`
    : ''

  return (
    <div className="workspace relative min-h-svh">
      <div ref={stackRef} className="sticky top-0 z-40">
        <SiteHeader onSearch={() => palette.setOpen(true)} onTools={() => setToolsOpen(true)} />
        {ordered.length > 0 && (
          <nav ref={mobileNavRef} aria-label="项目分类" className="workspace-mobile-nav flex gap-1.5 overflow-x-auto px-4 py-2 md:hidden">
            {ordered.map((category) => (
              <button
                key={category.id}
                type="button"
                data-cat={category.id}
                aria-current={activeCategoryId === category.id ? 'location' : undefined}
                onClick={() => jumpTo(category.id)}
                className="workspace-category-chip inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs"
              >
                {category.icon && <AppIcon name={category.name} icon={category.icon} className="size-4 rounded p-0" />}
                {category.name}
              </button>
            ))}
          </nav>
        )}
      </div>

      <div className="workspace-frame mx-auto">
        {bannerStyle === 'off' ? (
          tags.data?.length ? <div className="workspace-quick-access"><TagStrip tags={tags.data} /></div> : null
        ) : (
          <section
            className="workspace-hero"
            data-style={bannerStyle}
            style={bannerImage ? { '--banner-image': `url(${JSON.stringify(bannerImage)})` } as CSSProperties : undefined}
            aria-label="今日概览"
          >
            <div className="min-w-0">
              <div className="workspace-date">
                <CalendarDays aria-hidden className="size-4" />
                <span>{today}</span>
                {todayLunar && <span className="workspace-lunar">{todayLunar}</span>}
              </div>
              <h1>{greeting(me.data?.displayName || me.data?.username)}</h1>
              {quoteLine && <p className="workspace-quote">{quoteLine}</p>}
            </div>
            {(tags.data?.length || (loggedIn && bannerWeather)) ? (
              <div className="workspace-hero-actions">
                {loggedIn && bannerWeather && <BannerWeather />}
                <TagStrip tags={tags.data ?? []} />
              </div>
            ) : null}
          </section>
        )}
      </div>

      <div className="workspace-frame workspace-layout mx-auto grid">
        <aside className="hidden min-w-0 md:block">
          <nav ref={sidebarRef} className="workspace-side sticky overflow-y-auto" style={{ top: offset + 12, maxHeight: `calc(100dvh - ${offset + 24}px)` }} aria-label="工作台目录">
            <div className="workspace-side-heading"><PanelsTopLeft aria-hidden className="size-4" />项目分类</div>
            {loggedIn && (
              <button type="button" className="workspace-side-item" aria-pressed={scope === 'saved'} onClick={() => selectScope(scope === 'saved' ? 'all' : 'saved')}>
                <Star className="workspace-side-symbol" aria-hidden />
                <span>我的收藏</span>
                <span className="workspace-count ms-auto">{favoriteIds.size}</span>
              </button>
            )}
            <div className="grid gap-3">
              {loggedIn && <SideGroup label="个人项目" categories={mineCategories} activeId={activeCategoryId} onJump={jumpTo} />}
              <SideGroup label="公共项目" categories={publicCategories} activeId={activeCategoryId} onJump={jumpTo} />
            </div>
          </nav>
        </aside>

        <main className="min-w-0 pb-12">
          <CountdownStrip />
          <section ref={directoryRef} className="workspace-directory" style={{ scrollMarginTop: offset + 16 }} aria-labelledby="directory-heading">
            <div className="workspace-directory-heading">
              <div>
                {bannerStyle === 'off'
                  ? <h1 id="directory-heading" className="workspace-title">链接目录</h1>
                  : <h2 id="directory-heading" className="workspace-title">链接目录</h2>}
                <p className="mt-1 text-xs tabular-nums text-muted-foreground">{ordered.length} 个分类 <span className="mx-1 opacity-60">·</span> {linkCount} 个链接</p>
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-2" role="group" aria-label="链接目录设置">
                <Select value={sortMode} onValueChange={(value) => setSortMode(value as SortMode)}>
                  <SelectTrigger className="workspace-select" aria-label="排序">
                    <ArrowDownWideNarrow className="size-3.5 shrink-0" aria-hidden />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">默认排序</SelectItem>
                    <SelectItem value="name">按名称</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {loggedIn && (
              <div className="workspace-scopes" role="group" aria-label="链接范围">
                {([
                  ['all', '全部'], ['public', '公共'], ['mine', '我的'], ['saved', '收藏'],
                ] as const).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={scope === id} onClick={() => selectScope(id)}>{label}</button>
                ))}
              </div>
            )}

            {navigation.isLoading && (
              <div className="nav-grid">
                {Array.from({ length: 8 }, (_, index) => (
                  <Skeleton key={index} className="h-[4.25rem] rounded-lg" />
                ))}
              </div>
            )}

            {navigation.isError && (
              <div className="rounded-xl border bg-card p-5">
                <p className="font-medium">导航没有加载出来</p>
                <p className="mt-1 text-sm text-muted-foreground">{(navigation.error as Error).message}</p>
                <Button className="mt-4" variant="outline" onClick={() => navigation.refetch()}>
                  重试
                </Button>
              </div>
            )}

            {!navigation.isLoading && !navigation.isError && ordered.length === 0 && (
              <div className="rounded-xl border border-dashed bg-card/70 p-8 text-center">
                <p className="font-medium">{scope === 'all' ? '这里还是空的' : '这个范围里没有分类'}</p>
                {scope !== 'all' && (
                  <Button className="mt-3" variant="outline" size="sm" onClick={() => selectScope('all')}>
                    看全部
                  </Button>
                )}
              </div>
            )}

            <div className="workspace-groups">
              {ordered.map((category) => (
                <section
                  key={category.id}
                  id={`cat-${category.id}`}
                  style={{ scrollMarginTop: offset + 16 }}
                  aria-labelledby={`cat-title-${category.id}`}
                >
                  <h3 id={`cat-title-${category.id}`} className="workspace-group-title">
                    {category.icon && <AppIcon name={category.name} icon={category.icon} className="size-6 rounded-md" />}
                    {category.name}
                    {category.ownerId != null && (
                      <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                        我的
                      </Badge>
                    )}
                    <span className="workspace-group-count">{category.links.length}</span>
                  </h3>
                  {category.links.length === 0 ? (
                    <p className="text-sm text-muted-foreground">这个分类还没有启用的链接。</p>
                  ) : (
                    <div className="nav-grid">
                      {sortedLinks(category.links, sortMode).map((link) => (
                        <LinkCard
                          key={link.id}
                          link={link}
                          favorited={favoriteIds.has(link.id)}
                          owned={me.data != null && link.ownerId === me.data.id}
                          onToggleFavorite={() => {
                            const run = favoriteIds.has(link.id) ? api.removeFavorite(link.id) : api.addFavorite(link.id)
                            void run
                              .then(() => Promise.all([
                                queryClient.invalidateQueries({ queryKey: queryKeys.favorites }),
                                queryClient.invalidateQueries({ queryKey: queryKeys.widgetData }),
                              ]))
                              .catch((error: Error) => toast.error(error.message))
                          }}
                          onEdit={() => setEditing({ ...link, categoryId: category.id })}
                        />
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          </section>
        </main>
      </div>
      {editing && (
        <OwnedLinkDialog
          key={editing.id}
          link={editing}
          onOpenChange={(open) => !open && setEditing(null)}
        />
      )}
      <CommandPalette
        open={palette.open}
        onOpenChange={palette.setOpen}
        categories={categories}
      />
      <ToolsDialog open={toolsOpen} onOpenChange={setToolsOpen} />
    </div>
  )
}

function sortedLinks<T extends { name: string; sort: number }>(links: T[], sortMode: SortMode) {
  if (sortMode === 'name') return [...links].sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  return [...links].sort((a, b) => a.sort - b.sort)
}

function OwnedLinkDialog({
  link,
  onOpenChange,
}: {
  link: PublicLink & { categoryId: number }
  onOpenChange: (open: boolean) => void
}) {
  const [name, setName] = useState(link.name)
  const [url, setUrl] = useState(link.url)
  const [label, setLabel] = useState(link.label ?? '')
  const [description, setDescription] = useState(link.description)
  const save = useMutation({
    mutationFn: () => {
      const error = linkAddressError(url)
      if (error) throw new Error(error)
      return api.updateMyLink(link.id, {
        categoryId: link.categoryId,
        name,
        url,
        label,
        description,
        icon: link.icon,
        enabled: true,
      })
    },
    onSuccess: async () => {
      toast.success('已保存')
      onOpenChange(false)
      await invalidateNavigation()
    },
    onError: (error: Error) => toast.error(error.message),
  })
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>编辑链接</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate()
          }}
        >
          <Input value={name} required onChange={(event) => setName(event.target.value)} aria-label="名称" />
          <Input value={url} required inputMode="url" onChange={(event) => setUrl(event.target.value)} aria-label="链接" />
          <Field label="标识（选填）" htmlFor="owned-link-label">
            <Input id="owned-link-label" value={label} onChange={(event) => setLabel(event.target.value)} placeholder="如：测试版" />
          </Field>
          <Textarea value={description} onChange={(event) => setDescription(event.target.value)} aria-label="描述" rows={2} />
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function SideGroup({
  label,
  categories,
  activeId,
  onJump,
}: {
  label: string
  categories: PublicCategory[]
  activeId: number | null
  onJump: (id: number) => void
}) {
  if (!categories.length) return null
  return (
    <div>
      <p className="workspace-side-label">{label}</p>
      <div className="grid gap-0.5">
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            data-cat={category.id}
            aria-current={activeId === category.id ? 'location' : undefined}
            onClick={() => onJump(category.id)}
            className="workspace-side-item"
          >
            {category.icon ? <AppIcon name={category.name} icon={category.icon} className="size-5 rounded-md p-0" /> : <FolderClosed className="workspace-side-symbol" aria-hidden />}
            <span className="min-w-0 flex-1 truncate">{category.name}</span>
            <span className="workspace-count">{category.links.length}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
