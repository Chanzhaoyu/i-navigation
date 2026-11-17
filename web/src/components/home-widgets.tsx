import { DndContext, closestCenter } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CalendarClock,
  CloudSun,
  ExternalLink,
  GripVertical,
  History,
  ListTodo,
  MapPin,
  RefreshCw,
  Rss,
  Search,
  Settings2,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { AppIcon } from '@/components/site-icon'
import { reorderById, useSortableSensors } from '@/components/sortable'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { api, getToken } from '@/lib/api'
import { envFor, fillTemplate, mergedValues, missingRequired } from '@/lib/link-template'
import { queryClient, queryKeys } from '@/lib/query'
import type {
  PublicLink,
  WeatherPlace,
  WidgetData,
  WidgetLink,
  WidgetPreference,
  WidgetPreferences,
  WidgetSettings,
  WidgetType,
} from '@/lib/types'
import { cn } from '@/lib/utils'
import { recordVisit } from '@/lib/visits'
import {
  consumeWidgetSettingsRequest,
  onWidgetSettingsRequested,
} from '@/lib/widget-settings'

const meta: Record<WidgetType, { label: string; description: string; icon: typeof CloudSun }> = {
  weather: { label: '天气', description: '当前温度和今日高低温', icon: CloudSun },
  rss: { label: 'RSS', description: '订阅源的最近条目', icon: Rss },
  todo: { label: '待办', description: '接下来要完成的待办', icon: ListTodo },
  recent: { label: '最近访问', description: '你最近打开过的链接', icon: History },
  random: { label: '随机收藏', description: '从收藏里随机挑一条', icon: Shuffle },
}

const defaultPreferences: WidgetPreferences = {
  items: [
    { type: 'todo', enabled: true, settings: {} },
    { type: 'recent', enabled: true, settings: {} },
    { type: 'random', enabled: true, settings: {} },
    { type: 'weather', enabled: false, settings: {} },
    { type: 'rss', enabled: false, settings: {} },
  ],
}

export function HomeWidgets({ currentEnv }: { currentEnv: string }) {
  const loggedIn = !!getToken()
  const [settingsOpen, setSettingsOpen] = useState(consumeWidgetSettingsRequest)
  const [randomId, setRandomId] = useState<number | null>(null)
  useEffect(
    () => onWidgetSettingsRequested(() => setSettingsOpen(true)),
    [],
  )
  const prefs = useQuery({
    queryKey: queryKeys.widgets,
    queryFn: api.widgetPreferences,
    enabled: loggedIn,
  })
  const data = useQuery({
    queryKey: queryKeys.widgetData,
    queryFn: api.widgetData,
    enabled: loggedIn,
    refetchInterval: 15 * 60_000,
  })
  const disable = useMutation({
    mutationFn: (type: WidgetType | 'all') => {
      if (!prefs.data) throw new Error('组件设置还没有加载')
      return api.saveWidgetPreferences({
        items: prefs.data.items.map((item) =>
          type === 'all' || item.type === type ? { ...item, enabled: false } : item,
        ),
      })
    },
    onSuccess: async (saved, type) => {
      queryClient.setQueryData(queryKeys.widgets, saved)
      toast.success(type === 'all' ? '今日面板已关闭' : '组件已关闭')
      await queryClient.invalidateQueries({ queryKey: queryKeys.widgetData })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const enabled = useMemo(
    () => (prefs.data?.items ?? []).filter((item) => item.enabled),
    [prefs.data],
  )
  if (!loggedIn || prefs.isLoading) return null
  if (prefs.isError) return null

  const randomLink =
    data.data?.favorites.find((link) => link.id === randomId) ??
    data.data?.favorites[0] ??
    null

  return (
    <>
      {enabled.length > 0 && <section className="mb-4 rounded-2xl border bg-card/75 p-3 shadow-sm backdrop-blur-sm">
        <div className="mb-2.5 flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold tracking-tight">今日面板</h2>
            <p className="text-[11px] text-muted-foreground">天气、订阅、待办和你的常用入口</p>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)}>
              <Settings2 />
              组件设置
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={disable.isPending}
              onClick={() => disable.mutate('all')}
            >
              <X />
              关闭面板
            </Button>
          </div>
        </div>
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {enabled.map((item) => (
            <WidgetCard
              key={item.type}
              item={item}
              data={data.data}
              loading={data.isLoading}
              currentEnv={currentEnv}
              randomLink={randomLink}
              onDisable={() => disable.mutate(item.type)}
              onShuffle={() => {
                const favorites = data.data?.favorites ?? []
                if (favorites.length === 0) return
                const candidates = favorites.filter((link) => link.id !== randomLink?.id)
                const pool = candidates.length > 0 ? candidates : favorites
                setRandomId(pool[Math.floor(Math.random() * pool.length)].id)
              }}
            />
          ))}
        </div>
      </section>}
      {settingsOpen && prefs.data && (
        <WidgetSettingsDialog
          open
          preferences={prefs.data}
          onOpenChange={setSettingsOpen}
        />
      )}
    </>
  )
}

function WidgetCard({
  item,
  data,
  loading,
  currentEnv,
  randomLink,
  onDisable,
  onShuffle,
}: {
  item: WidgetPreference
  data?: WidgetData
  loading: boolean
  currentEnv: string
  randomLink: WidgetLink | null
  onDisable: () => void
  onShuffle: () => void
}) {
  const info = meta[item.type]
  const Icon = info.icon
  return (
    <article className="min-w-0 rounded-xl border bg-background/70 p-3">
      <div className="mb-2 flex items-center gap-1.5">
        <Icon className="size-3.5 text-primary" />
        <h3 className="text-xs font-semibold">{info.label}</h3>
        <div className="ml-auto flex items-center">
          {item.type === 'random' && (
            <Button variant="ghost" size="icon-xs" aria-label="换一条收藏" onClick={onShuffle}>
              <RefreshCw />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`关闭${info.label}`}
            title={`关闭${info.label}`}
            onClick={onDisable}
          >
            <X />
          </Button>
        </div>
      </div>
      {loading && <Skeleton className="h-16 rounded-lg" />}
      {!loading && item.type === 'weather' && <WeatherContent data={data} />}
      {!loading && item.type === 'rss' && <RSSContent data={data} />}
      {!loading && item.type === 'todo' && <TodoContent data={data} />}
      {!loading && item.type === 'recent' && (
        <LinkList links={data?.recent ?? []} currentEnv={currentEnv} empty="打开几条链接后会出现在这里。" />
      )}
      {!loading && item.type === 'random' && (
        <RandomContent link={randomLink} currentEnv={currentEnv} />
      )}
    </article>
  )
}

function WeatherContent({ data }: { data?: WidgetData }) {
  if (data?.weather) {
    const weather = data.weather
    return (
      <div className="flex items-end gap-3">
        <div className="text-3xl font-semibold tabular-nums">{Math.round(weather.temperature)}°</div>
        <div className="min-w-0 pb-0.5">
          <p className="truncate text-sm font-medium">{weather.condition}</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {weather.location} · {Math.round(weather.low)}° / {Math.round(weather.high)}°
          </p>
        </div>
      </div>
    )
  }
  return (
    <p className="line-clamp-3 break-words py-2 text-xs leading-5 text-muted-foreground">
      {data?.weatherError || '在组件设置里选择天气地点。'}
    </p>
  )
}

function RSSContent({ data }: { data?: WidgetData }) {
  if (!data?.rss) {
    return (
      <p className="line-clamp-3 break-words py-2 text-xs leading-5 text-muted-foreground">
        {data?.rssError || '在组件设置里填写 RSS 地址。'}
      </p>
    )
  }
  return (
    <div>
      <p className="mb-1 truncate text-xs font-medium">{data.rss.title}</p>
      <ul className="space-y-1">
        {data.rss.items.slice(0, 4).map((item) => (
          <li key={item.url} className="truncate">
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer noopener"
              className="block truncate text-xs hover:text-primary"
              title={item.title}
            >
              {item.title}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function TodoContent({ data }: { data?: WidgetData }) {
  const todos = data?.todos ?? []
  if (todos.length === 0) {
    return (
      <EmptyMini>
        最近没有待办。
        <Link to="/calendar" className="ml-1 text-primary hover:underline">
          去日历
        </Link>
      </EmptyMini>
    )
  }
  return (
    <ul className="space-y-1">
      {todos.slice(0, 4).map((todo) => (
        <li key={todo.id} className="flex min-w-0 items-center gap-1.5 text-xs">
          <span className="shrink-0 tabular-nums text-muted-foreground">{todo.eventDate.slice(5).replace('-', '/')}</span>
          <span className="truncate" title={todo.title}>{todo.title}</span>
          {todo.countdown && <CalendarClock className="ml-auto size-3 shrink-0 text-primary" />}
        </li>
      ))}
    </ul>
  )
}

function RandomContent({ link, currentEnv }: { link: WidgetLink | null; currentEnv: string }) {
  if (!link) {
    return <EmptyMini>收藏几条链接后，这里会随机推荐。</EmptyMini>
  }
  return (
    <button
      type="button"
      className="flex w-full min-w-0 items-center gap-2 rounded-lg text-left hover:text-primary"
      onClick={() => openWidgetLink(link, currentEnv)}
    >
      <AppIcon name={link.name} icon={link.icon} url={link.url} className="size-8 rounded-lg text-xs" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{link.name}</span>
        <span className="block truncate text-[11px] text-muted-foreground">
          {link.description || link.categoryName}
        </span>
      </span>
      <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
    </button>
  )
}

function LinkList({ links, currentEnv, empty }: { links: WidgetLink[]; currentEnv: string; empty: string }) {
  if (links.length === 0) return <EmptyMini>{empty}</EmptyMini>
  return (
    <ul className="space-y-1">
      {links.slice(0, 4).map((link) => (
        <li key={link.id}>
          <button
            type="button"
            className="flex w-full min-w-0 items-center gap-1.5 text-left text-xs hover:text-primary"
            onClick={() => openWidgetLink(link, currentEnv)}
          >
            <AppIcon name={link.name} icon={link.icon} url={link.url} className="size-4 rounded text-[8px]" />
            <span className="truncate">{link.name}</span>
            <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">{link.categoryName}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function EmptyMini({ children }: { children: ReactNode }) {
  return <p className="py-2 text-xs leading-5 text-muted-foreground">{children}</p>
}

function openWidgetLink(link: WidgetLink, currentEnv: string) {
  const publicLink = { ...link, publicNote: '', privateNote: '' } as PublicLink
  const env = envFor(publicLink, currentEnv)
  const values = mergedValues(publicLink)
  const missing = missingRequired(publicLink, values)
  if (missing.length > 0) {
    toast.error(`请先在首页卡片里填写${missing.map((item) => item.label || item.key).join('、')}`)
    return
  }
  recordVisit(link.id)
  window.open(fillTemplate(env.url, values), '_blank', 'noopener,noreferrer')
}

type WidgetDraft = WidgetPreference & { id: WidgetType }

function WidgetSettingsDialog({
  open,
  preferences,
  onOpenChange,
}: {
  open: boolean
  preferences: WidgetPreferences
  onOpenChange: (open: boolean) => void
}) {
  const sensors = useSortableSensors()
  const [items, setItems] = useState<WidgetDraft[]>(() =>
    preferences.items.map((item) => ({ ...item, id: item.type })),
  )
  const save = useMutation({
    mutationFn: () => api.saveWidgetPreferences({
      items: items.map((item) => ({
        type: item.type,
        enabled: item.enabled,
        settings: item.settings,
      })),
    }),
    onSuccess: async () => {
      toast.success('首页组件已保存')
      onOpenChange(false)
      await queryClient.invalidateQueries({ queryKey: queryKeys.widgets })
      await queryClient.invalidateQueries({ queryKey: queryKeys.widgetData })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  function update(type: WidgetType, patch: Partial<WidgetPreference>) {
    setItems((current) =>
      current.map((item) => (item.type === type ? { ...item, ...patch } : item)),
    )
  }

  function updateSettings(type: WidgetType, patch: Partial<WidgetSettings>) {
    setItems((current) =>
      current.map((item) =>
        item.type === type ? { ...item, settings: { ...item.settings, ...patch } } : item,
      ),
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>首页组件</DialogTitle>
          <DialogDescription>拖动调整顺序，开关控制是否显示。设置只影响当前账号。</DialogDescription>
        </DialogHeader>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={(event) => {
            const next = reorderById(items, event)
            if (next) setItems(next)
          }}
        >
          <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-2">
              {items.map((item) => (
                <SortableWidgetRow
                  key={item.id}
                  item={item}
                  onToggle={(enabled) => update(item.type, { enabled })}
                  onSettings={(patch) => updateSettings(item.type, patch)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
        <DialogFooter className="items-center sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setItems(defaultPreferences.items.map((item) => ({ ...item, id: item.type })))}
          >
            恢复默认
          </Button>
          <Button type="button" disabled={save.isPending} onClick={() => save.mutate()}>
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SortableWidgetRow({
  item,
  onToggle,
  onSettings,
}: {
  item: WidgetDraft
  onToggle: (enabled: boolean) => void
  onSettings: (patch: Partial<WidgetSettings>) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  })
  const info = meta[item.type]
  const Icon = info.icon
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('rounded-xl border bg-card p-3', isDragging && 'z-10 shadow-lg')}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="cursor-grab rounded p-1 text-muted-foreground hover:bg-muted active:cursor-grabbing"
          aria-label={`拖动 ${info.label}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
        <Icon className="size-4 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{info.label}</p>
          <p className="truncate text-xs text-muted-foreground">{info.description}</p>
        </div>
        <Switch checked={item.enabled} onCheckedChange={onToggle} aria-label={`显示${info.label}`} />
      </div>
      {item.type === 'weather' && (
        <WeatherSettings settings={item.settings} onChange={onSettings} />
      )}
      {item.type === 'rss' && (
        <div className="mt-3 grid gap-1.5 border-t pt-3 text-xs text-muted-foreground">
          RSS 地址
          <Input
            value={item.settings.rssUrl ?? ''}
            onChange={(event) => onSettings({ rssUrl: event.target.value })}
            placeholder="https://example.com/feed.xml"
            aria-label="RSS 地址"
          />
        </div>
      )}
    </div>
  )
}

function WeatherSettings({
  settings,
  onChange,
}: {
  settings: WidgetSettings
  onChange: (patch: Partial<WidgetSettings>) => void
}) {
  const [query, setQuery] = useState(settings.location ?? '')
  const [places, setPlaces] = useState<WeatherPlace[]>([])
  const search = useMutation({
    mutationFn: () => api.searchWeather(query),
    onSuccess: (rows) => {
      setPlaces(rows)
      if (rows.length === 0) toast.error('没有找到这个地点')
    },
    onError: (error: Error) => toast.error(error.message),
  })
  return (
    <div className="mt-3 space-y-2 border-t pt-3">
      <div className="flex gap-2">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索城市，例如 上海"
          aria-label="天气地点"
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              if (query.trim()) search.mutate()
            }
          }}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!query.trim() || search.isPending}
          onClick={() => search.mutate()}
        >
          <Search />
          查找
        </Button>
      </div>
      {settings.location && settings.latitude != null && settings.longitude != null && (
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <MapPin className="size-3" />
          当前：{settings.location}
        </p>
      )}
      {places.length > 0 && (
        <div className="grid gap-1">
          {places.map((place) => (
            <button
              key={`${place.latitude},${place.longitude}`}
              type="button"
              className="flex min-w-0 items-center justify-between rounded-lg border px-2 py-1.5 text-left text-xs hover:border-primary/40 hover:bg-muted/30"
              onClick={() => {
                const location = [place.name, place.admin1, place.country].filter(Boolean).join(' · ')
                onChange({ location, latitude: place.latitude, longitude: place.longitude })
                setQuery(location)
                setPlaces([])
              }}
            >
              <span className="truncate">
                {place.name}
                {place.admin1 ? ` · ${place.admin1}` : ''}
              </span>
              <span className="ml-2 shrink-0 text-muted-foreground">{place.country}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
