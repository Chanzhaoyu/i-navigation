import { useMutation, useQuery } from '@tanstack/react-query'
import { Solar } from 'lunar-javascript'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { SiteHeader } from '@/components/site-header'
import { Button } from '@/components/ui/button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api, getToken } from '@/lib/api'
import { queryClient, queryKeys } from '@/lib/query'
import type { CalendarEvent, FeedItem } from '@/lib/types'
import { cn } from '@/lib/utils'

type Kind = 'birthday' | 'todo' | 'event'
type CalendarKind = 'gregorian' | 'lunar'

type Draft = {
  id?: number
  ownerId: number | null
  title: string
  kind: Kind
  calendar: CalendarKind
  date: string
  month: number
  day: number
  isPublic: boolean
}

function iso(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function lunarOf(year: number, month: number, day: number) {
  return Solar.fromYmd(year, month, day).getLunar()
}

function occurs(event: CalendarEvent, year: number, month: number, day: number) {
  if (event.repeatYearly || event.kind === 'birthday') {
    if (event.calendar === 'lunar') {
      const lunar = lunarOf(year, month, day)
      return Math.abs(lunar.getMonth()) === event.month && lunar.getDay() === event.day
    }
    return event.month === month && event.day === day
  }
  return event.eventDate === iso(year, month, day)
}

export function CalendarPage() {
  const today = new Date()
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() + 1 })
  const [view, setView] = useState<'month' | 'year'>('month')
  const loggedIn = !!getToken()
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn })
  const data = useQuery({
    queryKey: ['calendar', cursor.year, loggedIn],
    queryFn: () => api.calendar(cursor.year),
  })
  const feeds = useQuery({ queryKey: ['feeds'], queryFn: api.feeds, enabled: me.data?.role === 'admin' })
  const [draft, setDraft] = useState<Draft | null>(null)
  const [feedsOpen, setFeedsOpen] = useState(false)
  const isAdmin = me.data?.role === 'admin'

  const upcoming = useMemo(() => {
    const events = data.data?.events ?? []
    const items: { date: string; title: string; kind: string }[] = []
    const days = new Date(cursor.year, cursor.month, 0).getDate()
    for (let day = 1; day <= days; day++) {
      const date = iso(cursor.year, cursor.month, day)
      for (const event of events.filter((item) => occurs(item, cursor.year, cursor.month, day))) {
        items.push({ date, title: event.title, kind: event.kind })
      }
    }
    return items.slice(0, 8)
  }, [data.data, cursor])

  function canEdit(event: CalendarEvent) {
    if (!me.data) return false
    if (event.ownerId == null) return isAdmin
    return event.ownerId === me.data.id
  }

  function openCreate(year: number, month: number, day: number) {
    if (!loggedIn) return
    setDraft({
      ownerId: me.data?.id ?? null,
      title: '',
      kind: 'event',
      calendar: 'gregorian',
      date: iso(year, month, day),
      month,
      day,
      isPublic: false,
    })
  }

  function openEdit(event: CalendarEvent) {
    setDraft({
      id: event.id,
      ownerId: event.ownerId,
      title: event.title,
      kind: event.kind,
      calendar: event.calendar,
      date: event.eventDate || iso(cursor.year, event.month || cursor.month, event.day || 1),
      month: event.month || cursor.month,
      day: event.day || 1,
      isPublic: event.ownerId == null,
    })
  }

  const remove = useMutation({
    mutationFn: (event: CalendarEvent) => (event.ownerId == null ? api.deleteAdminEvent(event.id) : api.deleteMyEvent(event.id)),
    onSuccess: async () => {
      toast.success('已删除')
      await queryClient.invalidateQueries({ queryKey: ['calendar'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  function shift(delta: number) {
    if (view === 'year') {
      setCursor((current) => ({ ...current, year: current.year + delta }))
      return
    }
    const next = new Date(cursor.year, cursor.month - 1 + delta, 1)
    setCursor({ year: next.getFullYear(), month: next.getMonth() + 1 })
  }

  return (
    <div className="min-h-svh bg-background">
      <SiteHeader />
      <div className="mx-auto grid max-w-[100rem] gap-6 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">
              {view === 'year' ? `${cursor.year} 年` : `${cursor.year} 年 ${cursor.month} 月`}
            </h1>
            <Button variant="outline" size="icon-sm" aria-label="上一页" onClick={() => shift(-1)}>
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon-sm" aria-label="下一页" onClick={() => shift(1)}>
              <ChevronRight />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setView('month')
                setCursor({ year: today.getFullYear(), month: today.getMonth() + 1 })
              }}
            >
              今天
            </Button>
            <JumpPicker
              year={cursor.year}
              month={cursor.month}
              onJump={(year, month) => {
                setCursor({ year, month })
                setView('month')
              }}
            />
            <Tabs value={view} onValueChange={(value) => setView(value as 'month' | 'year')} className="ml-auto">
              <TabsList>
                <TabsTrigger value="month">月</TabsTrigger>
                <TabsTrigger value="year">年</TabsTrigger>
              </TabsList>
            </Tabs>
            {isAdmin && (
              <Button variant="outline" size="sm" onClick={() => setFeedsOpen(true)}>
                节假日订阅
              </Button>
            )}
          </div>
          {view === 'month' ? (
            <MonthGrid
              year={cursor.year}
              month={cursor.month}
              events={data.data?.events ?? []}
              items={data.data?.items ?? []}
              canCreate={loggedIn}
              canEdit={canEdit}
              onCreate={openCreate}
              onEdit={openEdit}
              onDelete={(event) => remove.mutate(event)}
            />
          ) : (
            <YearGrid
              year={cursor.year}
              events={data.data?.events ?? []}
              items={data.data?.items ?? []}
              onOpen={(month) => {
                setCursor({ year: cursor.year, month })
                setView('month')
              }}
            />
          )}
        </div>
        <aside className="rounded-xl border bg-card p-3">
          <h2 className="text-sm font-semibold">这个月</h2>
          {upcoming.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">没有记下的事。</p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm">
              {upcoming.map((item, index) => (
                <li key={`${item.date}-${item.title}-${index}`} className="flex gap-2">
                  <span className="w-12 shrink-0 text-xs text-muted-foreground">{item.date.slice(5)}</span>
                  <span className="min-w-0 truncate">{item.title}</span>
                </li>
              ))}
            </ul>
          )}
          {!loggedIn && <p className="mt-3 text-xs text-muted-foreground">登录后可以记自己的日程。</p>}
        </aside>
      </div>
      <EventDialog
        draft={draft}
        isAdmin={isAdmin}
        onOpenChange={(open) => !open && setDraft(null)}
        onChange={setDraft}
      />
      <FeedsDialog open={feedsOpen} feeds={feeds.data ?? []} onOpenChange={setFeedsOpen} />
    </div>
  )
}

function MonthGrid({
  year,
  month,
  events,
  items,
  canCreate,
  canEdit,
  onCreate,
  onEdit,
  onDelete,
}: {
  year: number
  month: number
  events: CalendarEvent[]
  items: FeedItem[]
  canCreate: boolean
  canEdit: (event: CalendarEvent) => boolean
  onCreate: (year: number, month: number, day: number) => void
  onEdit: (event: CalendarEvent) => void
  onDelete: (event: CalendarEvent) => void
}) {
  const first = new Date(year, month - 1, 1)
  const days = new Date(year, month, 0).getDate()
  const lead = (first.getDay() + 6) % 7
  const cells = [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, index) => index + 1)]
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
        {['一', '二', '三', '四', '五', '六', '日'].map((label) => (
          <div key={label}>{label}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((day, index) => (
          <DayCell
            key={index}
            day={day}
            year={year}
            month={month}
            events={events}
            items={items}
            canCreate={canCreate}
            canEdit={canEdit}
            onCreate={onCreate}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  )
}

function DayCell({
  day,
  year,
  month,
  events,
  items,
  canCreate,
  canEdit,
  onCreate,
  onEdit,
  onDelete,
}: {
  day: number | null
  year: number
  month: number
  events: CalendarEvent[]
  items: FeedItem[]
  canCreate: boolean
  canEdit: (event: CalendarEvent) => boolean
  onCreate: (year: number, month: number, day: number) => void
  onEdit: (event: CalendarEvent) => void
  onDelete: (event: CalendarEvent) => void
}) {
  if (!day) return <div className="min-h-24 rounded-lg bg-muted/40" />
  const lunar = lunarOf(year, month, day)
  const date = iso(year, month, day)
  const marks = items.filter((item) => item.date === date)
  const off = marks.some((item) => item.isOff === true)
  const work = marks.some((item) => item.isOff === false)
  const mine = events.filter((event) => occurs(event, year, month, day))
  return (
    <button
      type="button"
      className={cn('min-h-24 rounded-lg border bg-card p-1.5 text-left', canCreate && 'hover:border-primary/40')}
      onClick={() => canCreate && onCreate(year, month, day)}
    >
      <div className="flex items-start justify-between gap-1">
        <span className="text-sm font-medium">{day}</span>
        {off && <span className="rounded bg-primary px-1 text-[10px] text-primary-foreground">休</span>}
        {work && !off && <span className="rounded bg-destructive px-1 text-[10px] text-white">班</span>}
      </div>
      <p className="text-[10px] text-muted-foreground">{lunar.getDayInChinese()}</p>
      <div className="mt-1 space-y-0.5">
        {marks.slice(0, 1).map((item) => (
          <p key={item.id} className="truncate rounded bg-primary/10 px-1 text-[10px] text-primary">
            {item.title}
          </p>
        ))}
        {mine.slice(0, 2).map((event) => (
          <ContextMenu key={event.id}>
            <ContextMenuTrigger asChild>
              <span
                className="block truncate rounded bg-muted px-1 text-[10px]"
                onClick={(click) => {
                  click.stopPropagation()
                  if (canEdit(event)) onEdit(event)
                }}
                onKeyDown={() => {}}
                role="button"
                tabIndex={0}
              >
                {event.kind === 'birthday' ? '生日 · ' : event.kind === 'todo' ? '待办 · ' : ''}
                {event.title}
              </span>
            </ContextMenuTrigger>
            {canEdit(event) && (
              <ContextMenuContent>
                <ContextMenuItem
                  onSelect={() => onEdit(event)}
                >
                  编辑
                </ContextMenuItem>
                <ContextMenuItem onSelect={() => onDelete(event)}>删除</ContextMenuItem>
              </ContextMenuContent>
            )}
          </ContextMenu>
        ))}
      </div>
    </button>
  )
}

function YearGrid({
  year,
  events,
  items,
  onOpen,
}: {
  year: number
  events: CalendarEvent[]
  items: FeedItem[]
  onOpen: (month: number) => void
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 12 }, (_, index) => {
        const month = index + 1
        const days = new Date(year, month, 0).getDate()
        const count =
          events.filter((event) => {
            for (let day = 1; day <= days; day++) if (occurs(event, year, month, day)) return true
            return false
          }).length + items.filter((item) => item.date.startsWith(`${year}-${String(month).padStart(2, '0')}`)).length
        return (
          <button
            key={month}
            type="button"
            onClick={() => onOpen(month)}
            className="rounded-xl border bg-card p-3 text-left hover:border-primary/40"
          >
            <div className="flex items-center justify-between">
              <span className="font-medium">{month} 月</span>
              <span className="text-xs text-muted-foreground">{count} 项</span>
            </div>
            <div className="mt-2 grid grid-cols-7 gap-0.5 text-[10px] text-muted-foreground">
              {Array.from({ length: days }, (_, day) => (
                <span key={day} className={count > 0 && occursAny(events, items, year, month, day + 1) ? 'text-primary' : ''}>
                  {day + 1}
                </span>
              ))}
            </div>
          </button>
        )
      })}
    </div>
  )
}

function occursAny(events: CalendarEvent[], items: FeedItem[], year: number, month: number, day: number) {
  const date = iso(year, month, day)
  return events.some((event) => occurs(event, year, month, day)) || items.some((item) => item.date === date)
}

function JumpPicker({ year, month, onJump }: { year: number; month: number; onJump: (year: number, month: number) => void }) {
  const years = Array.from({ length: 7 }, (_, index) => year - 3 + index)
  return (
    <div className="flex gap-1">
      <Select value={String(year)} onValueChange={(value) => onJump(Number(value), month)}>
        <SelectTrigger className="h-8 w-24" aria-label="年份">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {years.map((item) => (
            <SelectItem key={item} value={String(item)}>
              {item}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={String(month)} onValueChange={(value) => onJump(year, Number(value))}>
        <SelectTrigger className="h-8 w-20" aria-label="月份">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Array.from({ length: 12 }, (_, index) => (
            <SelectItem key={index + 1} value={String(index + 1)}>
              {index + 1} 月
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function EventDialog({
  draft,
  isAdmin,
  onOpenChange,
  onChange,
}: {
  draft: Draft | null
  isAdmin: boolean
  onOpenChange: (open: boolean) => void
  onChange: (draft: Draft | null) => void
}) {
  const save = useMutation({
    mutationFn: async () => {
      if (!draft) throw new Error('没有日程')
      const yearly = draft.kind === 'birthday' || draft.calendar === 'lunar'
      const input = {
        title: draft.title,
        kind: draft.kind,
        calendar: yearly ? draft.calendar : 'gregorian',
        allDay: true,
        repeatYearly: yearly,
        eventDate: yearly ? '' : draft.date,
        month: yearly ? draft.month : Number(draft.date.slice(5, 7)),
        day: yearly ? draft.day : Number(draft.date.slice(8, 10)),
      }
      if (draft.id) {
        return draft.isPublic || draft.ownerId == null ? api.updateAdminEvent(draft.id, input) : api.updateMyEvent(draft.id, input)
      }
      return draft.isPublic ? api.createAdminEvent(input) : api.createMyEvent(input)
    },
    onSuccess: async () => {
      toast.success('已保存')
      onOpenChange(false)
      await queryClient.invalidateQueries({ queryKey: ['calendar'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })
  if (!draft) {
    return <Dialog open={false} onOpenChange={onOpenChange} />
  }
  const yearly = draft.kind === 'birthday' || draft.calendar === 'lunar'
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{draft.id ? '编辑日程' : '新建日程'}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate()
          }}
        >
          <Input
            value={draft.title}
            onChange={(event) => onChange({ ...draft, title: event.target.value })}
            placeholder="标题"
            aria-label="标题"
          />
          <div className="grid grid-cols-2 gap-2">
            <Select value={draft.kind} onValueChange={(kind) => onChange({ ...draft, kind: kind as Kind })}>
              <SelectTrigger aria-label="类型">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="event">日程</SelectItem>
                <SelectItem value="todo">待办</SelectItem>
                <SelectItem value="birthday">生日</SelectItem>
              </SelectContent>
            </Select>
            <Select value={draft.calendar} onValueChange={(calendar) => onChange({ ...draft, calendar: calendar as CalendarKind })}>
              <SelectTrigger aria-label="历法">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="gregorian">公历</SelectItem>
                <SelectItem value="lunar">农历</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {yearly ? (
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="number"
                min={1}
                max={12}
                value={draft.month}
                aria-label="月"
                onChange={(event) => onChange({ ...draft, month: Number(event.target.value) })}
              />
              <Input
                type="number"
                min={1}
                max={30}
                value={draft.day}
                aria-label="日"
                onChange={(event) => onChange({ ...draft, day: Number(event.target.value) })}
              />
            </div>
          ) : (
            <Input type="date" value={draft.date} aria-label="日期" onChange={(event) => onChange({ ...draft, date: event.target.value })} />
          )}
          {isAdmin && !draft.id && (
            <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
              公开给所有人
              <Switch checked={draft.isPublic} onCheckedChange={(checked) => onChange({ ...draft, isPublic: checked })} />
            </label>
          )}
          <DialogFooter>
            <Button type="submit" disabled={save.isPending || !draft.title.trim()}>
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function FeedsDialog({
  open,
  feeds,
  onOpenChange,
}: {
  open: boolean
  feeds: { id: number; name: string; url: string; lastError: string }[]
  onOpenChange: (open: boolean) => void
}) {
  const [name, setName] = useState('')
  const [url, setUrl] = useState('https://')
  const create = useMutation({
    mutationFn: () => api.createFeed({ name, url, kind: 'ics' }),
    onSuccess: async () => {
      setName('')
      await queryClient.invalidateQueries({ queryKey: ['feeds'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>节假日订阅</DialogTitle>
        </DialogHeader>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            create.mutate()
          }}
        >
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="名称" aria-label="订阅名称" />
          <Input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" aria-label="订阅地址" />
          <Button type="submit">添加</Button>
        </form>
        <ul className="space-y-2 text-sm">
          {feeds.map((feed) => (
            <li key={feed.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate">{feed.name}</span>
              <Button variant="outline" size="sm" onClick={() => void api.syncFeed(feed.id).then(() => queryClient.invalidateQueries({ queryKey: ['calendar'] }))}>
                同步
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void api.deleteFeed(feed.id).then(() => queryClient.invalidateQueries({ queryKey: ['feeds'] }))}>
                删除
              </Button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
