import type { JSX } from '@solidjs/web'
import { untrack, Show, createSignal, createMemo, onSettled, createEffect, For } from 'solid-js'
import { useMutation } from '@tanstack/solid-query'
import { ArrowDownWideNarrow, CalendarDays, FolderClosed, PanelsTopLeft, Star } from '@lucide/solid'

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
import { useAppQuery, invalidateNavigation, queryClient, queryKeys } from '@/lib/query'
import { useCommandPalette } from '@/lib/use-command-palette'
import type { PublicCategory, PublicLink } from '@/lib/types'
import { toast } from '@/components/ui/toast'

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
  const theme = useTheme()
  const [toolsOpen, setToolsOpen] = createSignal(false)
  const loggedIn = !!getToken()
  const tags = useAppQuery(() => ({ queryKey: queryKeys.tags(loggedIn), queryFn: api.tags }))
  const quote = useAppQuery(() => ({ queryKey: queryKeys.quote, queryFn: api.quote }))
  const me = useAppQuery(() => ({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn }))
  const today = todayLabel()
  const [todayLunar, setTodayLunar] = createSignal('')
  onSettled(() => {
    let cancelled = false
    const now = new Date()
    void lunarLabel(now.getFullYear(), now.getMonth() + 1, now.getDate()).then((lunar) => {
      if (!cancelled) setTodayLunar(lunar)
    })
    return () => {
      cancelled = true
    }
  })
  const navigation = useAppQuery(() => ({
    queryKey: queryKeys.navigation,
    queryFn: api.navigation,
  }))
  const [scope, setScope] = createSignal<Scope>('all')
  const [sortMode, setSortMode] = createSignal<SortMode>('default')
  const [editing, setEditing] = createSignal<(PublicLink & { categoryId: number }) | null>(null)
  const favorites = useAppQuery(() => ({ queryKey: queryKeys.favorites, queryFn: api.favorites, enabled: loggedIn }))
  const favoriteIds = createMemo(() => new Set((loggedIn ? favorites.data?.ids : undefined) ?? []))
  const [activeId, setActiveId] = createSignal<number | null>(null)
  const [offset, setOffset] = createSignal(52)
  let stackRef: HTMLDivElement | null = null
  let sidebarRef: HTMLElement | null = null
  let mobileNavRef: HTMLElement | null = null
  let directoryRef: HTMLElement | null = null
  let jumpTarget: number | null = null
  let jumpTimer = 0

  const categories = createMemo(() => navigation.data ?? [])
  const ordered = createMemo(() => {
    const prepared = categories()
      .map((category) => ({
        ...category,
        links: category.links.filter((link) => {
          if (scope() === 'saved') return favoriteIds().has(link.id)
          if (scope() === 'public') return link.ownerId == null
          if (scope() === 'mine') return link.ownerId != null
          return true
        }),
      }))
      .filter((category) => {
        if (scope() === 'saved') return category.links.length > 0
        if (scope() === 'public') return category.ownerId == null
        if (scope() === 'mine') return category.ownerId != null || category.links.length > 0
        return true
      })
    const mine = prepared.filter((category) => category.ownerId != null)
    const shared = prepared.filter((category) => category.ownerId == null)
    return loggedIn ? [...mine, ...shared] : shared
  })
  const linkCount = createMemo(() => (ordered().reduce((sum, category) => sum + category.links.length, 0)))
  const activeCategoryId = createMemo(() => (ordered().some((category) => category.id === activeId())
    ? activeId()
    : (ordered()[0]?.id ?? null)))

  onSettled(() => {
    const node = stackRef
    if (!node) return
    const measure = () => setOffset(Math.ceil(node.getBoundingClientRect().height))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  })

  createEffect(() => ({ categories: ordered(), offset: offset() }), ({ categories, offset }) => {
    const sections = categories.flatMap(({ id }) => {
      const node = document.getElementById(`cat-${id}`)
      return node ? [{ id, node }] : []
    })
    let frame = 0
    function pick() {
      frame = 0
      if (jumpTarget != null || !sections.length) return
      const atBottom = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
      const visible = atBottom
        ? sections.at(-1)
        : sections.findLast(({ node }) => node.getBoundingClientRect().top <= offset + 40) ?? sections[0]
      if (visible) setActiveId(visible.id)
    }
    function unlock() {
      window.clearTimeout(jumpTimer)
      jumpTarget = null
    }
    function onScroll() {
      if (jumpTarget != null) {
        window.clearTimeout(jumpTimer)
        jumpTimer = window.setTimeout(unlock, 200)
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
  })

  createEffect(activeCategoryId, (id) => {
    if (id == null) return
    for (const nav of [sidebarRef, mobileNavRef]) {
      const button = nav?.querySelector<HTMLElement>(`[data-cat="${id}"]`)
      if (!nav || !button || nav.clientWidth === 0) continue
      const outer = nav.getBoundingClientRect()
      const inner = button.getBoundingClientRect()
      if (inner.bottom > outer.bottom) nav.scrollTop += inner.bottom - outer.bottom + 8
      if (inner.top < outer.top) nav.scrollTop += inner.top - outer.top - 8
      if (inner.right > outer.right) nav.scrollLeft += inner.right - outer.right + 12
      if (inner.left < outer.left) nav.scrollLeft += inner.left - outer.left - 12
    }
  })

  function jumpTo(id: number) {
    const section = document.getElementById(`cat-${id}`)
    if (!section) return
    setActiveId(id)
    window.clearTimeout(jumpTimer)
    jumpTarget = id
    jumpTimer = window.setTimeout(() => { jumpTarget = null }, 200)
    section.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  function selectScope(next: Scope) {
    jumpTarget = null
    if (next !== scope()) {
      setScope(next)
      setActiveId(null)
    }
    if (directoryRef && directoryRef.getBoundingClientRect().top < offset() + 16) {
      directoryRef.scrollIntoView({ behavior: 'instant' })
    }
  }

  const mineCategories = createMemo(() => (ordered().filter((category) => category.ownerId != null)))
  const publicCategories = createMemo(() => (ordered().filter((category) => category.ownerId == null)))
  const quoteLine = createMemo(() => (quote.data
    ? `「${quote.data.text}」${quote.data.from ? ` — ${quote.data.from}` : ''}`
    : ''))

  return (
    <div class="workspace relative min-h-svh">
      <div ref={(element) => { stackRef = element }} class="sticky top-0 z-40">
        <SiteHeader onSearch={() => palette.setOpen(true)} onTools={() => setToolsOpen(true)} />
        {ordered().length > 0 && (
          <nav ref={(element) => { mobileNavRef = element }} aria-label="项目分类" class="workspace-mobile-nav flex gap-1.5 overflow-x-auto px-4 py-2 md:hidden">
            <For each={ordered()} keyed={(category) => category.id}>{(category) => (
              <button
                type="button"
                data-cat={category().id}
                aria-current={activeCategoryId() === category().id ? 'location' : undefined}
                onClick={() => jumpTo(category().id)}
                class="workspace-category-chip inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs"
              >
                {category().icon && <AppIcon name={category().name} icon={category().icon} class="size-4 rounded p-0" />}
                {category().name}
              </button>
            )}</For>
          </nav>
        )}
      </div>

      <div class="workspace-frame mx-auto">
        {theme.appearance.bannerStyle === 'off' ? (
          tags.data?.length ? <div class="workspace-quick-access"><TagStrip tags={tags.data} /></div> : null
        ) : (
          <section
            class="workspace-hero"
            data-style={theme.appearance.bannerStyle}
            style={theme.appearance.bannerImage ? { '--banner-image': `url(${JSON.stringify(theme.appearance.bannerImage)})` } as JSX.CSSProperties : undefined}
            aria-label="今日概览"
          >
            <div class="min-w-0">
              <div class="workspace-date">
                <CalendarDays aria-hidden="true" class="size-4" />
                <span>{today}</span>
                {todayLunar() && <span class="workspace-lunar">{todayLunar()}</span>}
              </div>
              <h1>{greeting(loggedIn ? me.data?.displayName || me.data?.username : undefined)}</h1>
              {quoteLine() && <p class="workspace-quote">{quoteLine()}</p>}
            </div>
            {(tags.data?.length || (loggedIn && theme.appearance.bannerWeather)) ? (
              <div class="workspace-hero-actions">
                {loggedIn && theme.appearance.bannerWeather && <BannerWeather />}
                <TagStrip tags={tags.data ?? []} />
              </div>
            ) : null}
          </section>
        )}
      </div>

      <div class="workspace-frame workspace-layout mx-auto grid">
        <aside class="hidden min-w-0 md:block">
          <nav ref={(element) => { sidebarRef = element }} class="workspace-side sticky overflow-y-auto" style={{ top: `${offset() + 12}px`, 'max-height': `calc(100dvh - ${offset() + 24}px)` }} aria-label="工作台目录">
            <div class="workspace-side-heading"><PanelsTopLeft aria-hidden="true" class="size-4" />项目分类</div>
            {loggedIn && (
              <button type="button" class="workspace-side-item" aria-pressed={(scope() === 'saved') ? 'true' : 'false'} onClick={() => selectScope(scope() === 'saved' ? 'all' : 'saved')}>
                <Star class="workspace-side-symbol" aria-hidden="true" />
                <span>我的收藏</span>
                <span class="workspace-count ms-auto">{favoriteIds().size}</span>
              </button>
            )}
            <div class="grid gap-3">
              {loggedIn && <SideGroup label="个人项目" categories={mineCategories()} activeId={activeCategoryId()} onJump={jumpTo} />}
              <SideGroup label="公共项目" categories={publicCategories()} activeId={activeCategoryId()} onJump={jumpTo} />
            </div>
          </nav>
        </aside>

        <main class="min-w-0 pb-12">
          <CountdownStrip />
          <section ref={(element) => { directoryRef = element }} class="workspace-directory" style={{ 'scroll-margin-top': `${offset() + 16}px` }} aria-labelledby="directory-heading">
            <div class="workspace-directory-heading">
              <div>
                {theme.appearance.bannerStyle === 'off'
                  ? <h1 id="directory-heading" class="workspace-title">链接目录</h1>
                  : <h2 id="directory-heading" class="workspace-title">链接目录</h2>}
                <p class="mt-1 text-xs tabular-nums text-muted-foreground">{ordered().length} 个分类 <span class="mx-1 opacity-60">·</span> {linkCount()} 个链接</p>
              </div>
              <div class="flex min-w-0 flex-wrap items-center gap-2" role="group" aria-label="链接目录设置">
                <Select value={sortMode()} onValueChange={(value) => setSortMode(value as SortMode)}>
                  <SelectTrigger class="workspace-select" aria-label="排序">
                    <ArrowDownWideNarrow class="size-3.5 shrink-0" aria-hidden="true" />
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
              <div class="workspace-scopes" role="group" aria-label="链接范围">
                <For each={([
                  ['all', '全部'], ['public', '公共'], ['mine', '我的'], ['saved', '收藏'],
                ] as const)}>{([id, label]) => (
                  <button type="button" aria-pressed={(scope() === id) ? 'true' : 'false'} onClick={() => selectScope(id)}>{label}</button>
                )}</For>
              </div>
            )}

            {navigation.isLoading && (
              <div class="nav-grid">
                {Array.from({ length: 8 }, () => (
                  <Skeleton class="h-[4.25rem] rounded-lg" />
                ))}
              </div>
            )}

            {navigation.isError && (
              <div class="rounded-xl border bg-card p-5">
                <p class="font-medium">导航没有加载出来</p>
                <p class="mt-1 text-sm text-muted-foreground">{(navigation.error as Error).message}</p>
                <Button class="mt-4" variant="outline" onClick={() => navigation.refetch()}>
                  重试
                </Button>
              </div>
            )}

            {!navigation.isLoading && !navigation.isError && ordered().length === 0 && (
              <div class="rounded-xl border border-dashed bg-card/70 p-8 text-center">
                <p class="font-medium">{scope() === 'all' ? '这里还是空的' : '这个范围里没有分类'}</p>
                {scope() !== 'all' && (
                  <Button class="mt-3" variant="outline" size="sm" onClick={() => selectScope('all')}>
                    看全部
                  </Button>
                )}
              </div>
            )}

            <div class="workspace-groups">
              <For each={ordered()} keyed={(category) => category.id}>{(category) => (
                <section
                  id={`cat-${category().id}`}
                  style={{ 'scroll-margin-top': `${offset() + 16}px` }}
                  aria-labelledby={`cat-title-${category().id}`}
                >
                  <h3 id={`cat-title-${category().id}`} class="workspace-group-title">
                    {category().icon && <AppIcon name={category().name} icon={category().icon} class="size-6 rounded-md" />}
                    {category().name}
                    {category().ownerId != null && (
                      <Badge variant="secondary" class="h-4 px-1.5 text-[10px]">
                        我的
                      </Badge>
                    )}
                    <span class="workspace-group-count">{category().links.length}</span>
                  </h3>
                  {category().links.length === 0 ? (
                    <p class="text-sm text-muted-foreground">这个分类还没有启用的链接。</p>
                  ) : (
                    <div class="nav-grid">
                      <For each={sortedLinks(category().links, sortMode())} keyed={(link) => link.id}>{(link) => (
                        <LinkCard
                          link={link()}
                          favorited={favoriteIds().has(link().id)}
                          owned={loggedIn && me.data != null && link().ownerId === me.data.id}
                          onToggleFavorite={() => {
                            const run = favoriteIds().has(link().id) ? api.removeFavorite(link().id) : api.addFavorite(link().id)
                            void run
                              .then(() => Promise.all([
                                queryClient.invalidateQueries({ queryKey: queryKeys.favorites }),
                                queryClient.invalidateQueries({ queryKey: queryKeys.widgetData }),
                              ]))
                              .catch((error: Error) => toast.error(error.message))
                          }}
                          onEdit={() => setEditing({ ...link(), categoryId: category().id })}
                        />
                      )}</For>
                    </div>
                  )}
                </section>
              )}</For>
            </div>
          </section>
        </main>
      </div>
      <Show when={editing()} keyed>{(link) => (
        <OwnedLinkDialog
          link={link}
          onOpenChange={(open) => !open && setEditing(null)}
        />
        )}</Show>
      <CommandPalette
        open={palette.open}
        onOpenChange={palette.setOpen}
        categories={categories()}
      />
      <ToolsDialog open={toolsOpen()} onOpenChange={setToolsOpen} />
    </div>
  )
}

function sortedLinks<T extends { name: string; sort: number }>(links: T[], sortMode: SortMode) {
  if (sortMode === 'name') return [...links].sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  return [...links].sort((a, b) => a.sort - b.sort)
}

function OwnedLinkDialog(props: {
  link: PublicLink & { categoryId: number }
  onOpenChange: (open: boolean) => void
}) {
  const [name, setName] = createSignal(untrack(() => props.link.name))
  const [url, setUrl] = createSignal(untrack(() => props.link.url))
  const [label, setLabel] = createSignal(untrack(() => props.link.label ?? ''))
  const [description, setDescription] = createSignal(untrack(() => props.link.description))
  const save = useMutation(() => ({
    mutationFn: () => {
      const error = linkAddressError(url())
      if (error) throw new Error(error)
      return api.updateMyLink(props.link.id, {
        categoryId: props.link.categoryId,
        name: name(),
        url: url(),
        label: label(),
        description: description(),
        icon: props.link.icon,
        enabled: true,
      })
    },
    onSuccess: async () => {
      toast.success('已保存')
      props.onOpenChange(false)
      await invalidateNavigation()
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  return (
    <Dialog open onOpenChange={props.onOpenChange}>
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>编辑链接</DialogTitle>
        </DialogHeader>
        <form
          class="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate()
          }}
        >
          <Input value={name()} required onValueChange={setName} aria-label="名称" />
          <Input value={url()} required inputmode="url" onValueChange={setUrl} aria-label="链接" />
          <Field label="标识（选填）" for="owned-link-label">
            <Input id="owned-link-label" value={label()} onValueChange={setLabel} placeholder="如：测试版" />
          </Field>
          <Textarea value={description()} onValueChange={setDescription} aria-label="描述" rows={2} />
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

function SideGroup(props: {
  label: string
  categories: PublicCategory[]
  activeId: number | null
  onJump: (id: number) => void
}) {
  return (
    <Show when={props.categories.length > 0}>
    <div>
      <p class="workspace-side-label">{props.label}</p>
      <div class="grid gap-0.5">
        <For each={props.categories} keyed={(category) => category.id}>{(category) => (
          <button
            type="button"
            data-cat={category().id}
            aria-current={props.activeId === category().id ? 'location' : undefined}
            onClick={() => props.onJump(category().id)}
            class="workspace-side-item"
          >
            {category().icon ? <AppIcon name={category().name} icon={category().icon} class="size-5 rounded-md p-0" /> : <FolderClosed class="workspace-side-symbol" aria-hidden="true" />}
            <span class="min-w-0 flex-1 truncate">{category().name}</span>
            <span class="workspace-count">{category().links.length}</span>
          </button>
        )}</For>
      </div>
    </div>
    </Show>
  )
}
