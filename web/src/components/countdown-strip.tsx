import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Bell, CalendarDays, Sparkles, Square } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { api } from '@/lib/api'
import { queryKeys } from '@/lib/query'
import type { CalendarEvent } from '@/lib/types'
import { cn } from '@/lib/utils'

type RibbonKind = 'festival' | 'todo' | 'reminder'
type Urgency = 'normal' | 'soon' | 'critical'
type FestivalTone = 'gold' | 'red' | 'green' | 'blue' | 'rose' | 'amber'

type FestivalInfo = {
  name: string
  salutation: string
  tone: FestivalTone
}

type RibbonItem = {
  event: CalendarEvent
  kind: RibbonKind
  festival?: FestivalInfo
  start: Date
  headline: string
  trailing: string
  status: string
  detailDate: string
  reminderNote: string
  urgency: Urgency
  isToday: boolean
}

const FESTIVALS: { pattern: RegExp; info: FestivalInfo }[] = [
  { pattern: /元旦|新年/, info: { name: '元旦', salutation: '元旦快乐', tone: 'gold' } },
  { pattern: /春节|新春|除夕|过年/, info: { name: '春节', salutation: '新春快乐', tone: 'red' } },
  { pattern: /元宵/, info: { name: '元宵节', salutation: '元宵快乐', tone: 'red' } },
  { pattern: /情人节/, info: { name: '情人节', salutation: '情人节快乐', tone: 'rose' } },
  { pattern: /清明/, info: { name: '清明节', salutation: '清明安康', tone: 'green' } },
  { pattern: /劳动节/, info: { name: '劳动节', salutation: '劳动节快乐', tone: 'red' } },
  { pattern: /端午/, info: { name: '端午节', salutation: '端午安康', tone: 'green' } },
  { pattern: /七夕/, info: { name: '七夕', salutation: '七夕快乐', tone: 'rose' } },
  { pattern: /中秋/, info: { name: '中秋节', salutation: '中秋快乐', tone: 'blue' } },
  { pattern: /国庆/, info: { name: '国庆节', salutation: '国庆快乐', tone: 'red' } },
  { pattern: /重阳/, info: { name: '重阳节', salutation: '重阳安康', tone: 'amber' } },
  { pattern: /圣诞/, info: { name: '圣诞节', salutation: '圣诞快乐', tone: 'green' } },
  { pattern: /冬至/, info: { name: '冬至', salutation: '冬至安康', tone: 'amber' } },
  { pattern: /腊八/, info: { name: '腊八节', salutation: '腊八安康', tone: 'amber' } },
]

const KIND_LABEL: Record<RibbonKind, string> = {
  festival: '节日',
  todo: '待办',
  reminder: '提醒',
}

const KIND_ORDER: Record<RibbonKind, number> = {
  festival: 0,
  reminder: 1,
  todo: 2,
}

const weekdayFormatter = new Intl.DateTimeFormat('zh-CN', { weekday: 'short' })

export function CountdownStrip() {
  const [now, setNow] = useState(() => Date.now())
  const countdowns = useQuery({
    queryKey: queryKeys.countdowns,
    queryFn: api.countdowns,
    refetchInterval: 60_000,
  })

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const active = useMemo(() => {
    const at = new Date(now)
    return (countdowns.data ?? [])
      .map((event) => buildItem(event, at))
      .filter((item): item is RibbonItem => item !== null)
      .sort((a, b) => {
        const rank = KIND_ORDER[a.kind] - KIND_ORDER[b.kind]
        const time = a.start.getTime() - b.start.getTime()
        const own = Number(a.event.ownerId == null) - Number(b.event.ownerId == null)
        return rank || time || own
      })
  }, [countdowns.data, now])

  if (active.length === 0) return null

  const visible = active.slice(0, 3)
  const rest = active.slice(3)

  return (
    <section className="countdown-ribbon" aria-label="接下来">
      <div className="countdown-ribbon-track">
        {visible.map((item) => (
          <RibbonPill key={item.event.id} item={item} />
        ))}
        {rest.length > 0 && <OverflowPill items={rest} />}
      </div>
      <Link to="/calendar" className="countdown-ribbon-link" aria-label="打开日历">
        <CalendarDays className="size-3.5" />
        <span>日历</span>
      </Link>
    </section>
  )
}

function RibbonPill({ item }: { item: RibbonItem }) {
  const isFestival = item.kind === 'festival'
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="countdown-pill"
          data-kind={item.kind}
          data-tone={item.festival?.tone}
          data-urgency={item.urgency}
          data-today={isFestival && item.isToday ? 'true' : undefined}
        >
          {item.kind === 'todo' ? (
            <span className="countdown-pill-icon" aria-hidden>
              <span className="countdown-pill-check" />
            </span>
          ) : (
            <span className="countdown-pill-icon" aria-hidden>
              {isFestival ? <Sparkles /> : <Bell />}
            </span>
          )}
          <span className="countdown-pill-label">{item.headline}</span>
          {item.trailing && (
            <>
              {item.urgency === 'critical' && <span className="countdown-pill-dot" aria-hidden />}
              <span className="countdown-pill-meta">{item.trailing}</span>
            </>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-80 gap-0 p-3">
        <ItemDetail item={item} />
      </PopoverContent>
    </Popover>
  )
}

function OverflowPill({ items }: { items: RibbonItem[] }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="countdown-pill countdown-pill-more">
          +{items.length}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-96 max-w-[calc(100vw-2rem)] gap-0 p-0">
        <div className="border-b px-3 py-2 text-xs font-medium text-muted-foreground">
          还有 {items.length} 项
        </div>
        <div className="max-h-80 divide-y overflow-y-auto">
          {items.map((item) => (
            <div key={item.event.id} className="p-3">
              <ItemDetail item={item} compact />
            </div>
          ))}
        </div>
        <div className="border-t px-3 py-2">
          <Link to="/calendar" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            打开日历 <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function ItemDetail({ item, compact = false }: { item: RibbonItem; compact?: boolean }) {
  const isFestival = item.kind === 'festival'
  return (
    <div className="grid gap-2">
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            'mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg',
            isFestival
              ? 'bg-amber-500/10 text-amber-600 dark:bg-amber-400/15 dark:text-amber-300'
              : item.kind === 'reminder'
                ? 'bg-primary/10 text-primary'
                : 'bg-muted text-muted-foreground',
          )}
          aria-hidden
        >
          {isFestival ? (
            <Sparkles className="size-4" />
          ) : item.kind === 'reminder' ? (
            <Bell className="size-4" />
          ) : (
            <Square className="size-4" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium text-muted-foreground">{KIND_LABEL[item.kind]}</p>
          <p className="mt-0.5 text-sm font-semibold leading-snug">{item.event.title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{item.detailDate}</p>
        </div>
        <span
          className={cn(
            'shrink-0 text-xs font-medium tabular-nums',
            item.urgency === 'critical'
              ? 'text-destructive'
              : item.urgency === 'soon'
                ? 'text-primary'
                : 'text-muted-foreground',
          )}
        >
          {item.status}
        </span>
      </div>
      {item.event.notes && (
        <p className="rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs leading-relaxed text-muted-foreground">
          {item.event.notes}
        </p>
      )}
      {!isFestival && item.reminderNote && (
        <p className="text-[11px] text-muted-foreground">{item.reminderNote}</p>
      )}
      {!compact && (
        <Link
          to="/calendar"
          className="inline-flex w-fit items-center gap-1 rounded-md text-xs font-medium text-primary hover:underline"
        >
          打开日历 <ArrowUpRight className="size-3.5" />
        </Link>
      )}
    </div>
  )
}

function buildItem(event: CalendarEvent, now: Date): RibbonItem | null {
  if (!event.countdown || !event.eventDate) return null
  const parts = event.eventDate.split('-').map(Number)
  const year = parts[0]
  const month = parts[1]
  const day = parts[2]
  if (!year || !month || !day) return null

  const start = new Date(year, month - 1, day, ...clockParts(event.startTime))
  const expires = event.allDay
    ? new Date(year, month - 1, day + 1)
    : new Date(year, month - 1, day, ...clockParts(event.endTime || event.startTime || '23:59'))
  if (expires <= start) expires.setTime(start.getTime() + 60 * 60_000)

  const festival = festivalFor(event)
  const kind: RibbonKind = festival
    ? 'festival'
    : event.kind === 'todo' && event.allDay
      ? 'todo'
      : 'reminder'
  const reminders = (
    event.reminderMinutes?.length
      ? [...event.reminderMinutes]
      : [Math.max(0, event.remindBeforeMinutes)]
  ).sort((a, b) => b - a)
  // 节日不依赖管理员的提醒档位：提前一周进入首页，当天结束后自动收起。
  const revealMinutes = festival
    ? Math.max(7 * 24 * 60, ...reminders)
    : Math.max(0, reminders[0] ?? 0)
  const revealAt = start.getTime() - revealMinutes * 60_000
  if (now.getTime() < revealAt || now.getTime() >= expires.getTime()) return null

  const minutesLeft = (start.getTime() - now.getTime()) / 60_000
  const daysLeft = dayDiff(now, start)
  const isToday = daysLeft <= 0
  const dateLabel = `${start.getMonth() + 1}月${start.getDate()}日 · ${weekdayFormatter.format(start)}`
  const detailDate = event.allDay
    ? dateLabel
    : `${dateLabel} ${event.startTime}${event.endTime ? `–${event.endTime}` : ''}`
  const reminderNote = reminders
    .filter((minutes) => minutes > 0)
    .map(reminderLevelLabel)
    .join(' · ')

  if (festival) {
    const headline = isToday
      ? festival.salutation
      : daysLeft === 1
        ? `明天就是${festival.name}`
        : `距${festival.name}还有 ${daysLeft} 天`
    return {
      event,
      kind,
      festival,
      start,
      headline,
      trailing: '',
      status: isToday ? '就是今天' : daysLeft === 1 ? '明天' : `还有 ${daysLeft} 天`,
      detailDate,
      reminderNote,
      urgency: 'normal',
      isToday,
    }
  }

  let urgency: Urgency = 'normal'
  if (kind === 'reminder') {
    if (minutesLeft <= 15) urgency = 'critical'
    else if (minutesLeft <= 60) urgency = 'soon'
  } else if (event.allDay ? daysLeft <= 0 : minutesLeft <= 1440) {
    urgency = 'soon'
    if (!event.allDay && minutesLeft <= 0) urgency = 'critical'
  }

  const trailing = kind === 'todo' ? dueLabel(now, start, event) : remainingLabel(now, start, event)
  return {
    event,
    kind,
    start,
    headline: event.title,
    trailing,
    status: trailing,
    detailDate,
    reminderNote: reminderNote ? `提醒：${reminderNote}` : '',
    urgency,
    isToday,
  }
}

function festivalFor(event: CalendarEvent): FestivalInfo | null {
  // 目前后端只允许待办开启倒计时，先用「公开 + 全天 + 节日关键词」识别节日，
  // 后续接入显式的倒计时类型后这里可以删掉。
  if (event.ownerId != null || !event.allDay) return null
  return FESTIVALS.find(({ pattern }) => pattern.test(event.title))?.info ?? null
}

function reminderLevelLabel(minutes: number) {
  if (minutes >= 10080) return '提前 1 周'
  if (minutes >= 1440) return `提前 ${Math.round(minutes / 1440)} 天`
  if (minutes >= 60) return `提前 ${Math.round(minutes / 60)} 小时`
  return `提前 ${minutes} 分钟`
}

function dueLabel(now: Date, start: Date, event: CalendarEvent) {
  const days = dayDiff(now, start)
  if (!event.allDay && event.startTime) {
    if (days <= 0) return `今天 ${event.startTime}`
    if (days === 1) return `明天 ${event.startTime}`
    return `${start.getMonth() + 1}月${start.getDate()}日 ${event.startTime}`
  }
  if (days <= 0) return '今天'
  if (days === 1) return '明天'
  return `${days} 天后`
}

function remainingLabel(now: Date, start: Date, event: CalendarEvent) {
  if (event.allDay) {
    const days = dayDiff(now, start)
    if (days <= 0) return '今天'
    if (days === 1) return '明天'
    return `${days} 天后`
  }
  const diff = start.getTime() - now.getTime()
  if (diff <= 0) return '已到时间'
  const minutes = diff / 60_000
  if (minutes < 60) return `${Math.max(1, Math.ceil(minutes))} 分钟后`
  if (minutes < 1440) return `${Math.ceil(minutes / 60)} 小时后`
  return `${Math.ceil(minutes / 1440)} 天后`
}

function dayDiff(from: Date, to: Date) {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate())
  return Math.round((b - a) / (24 * 60 * 60_000))
}

function clockParts(value: string): [number, number] {
  const parts = value.split(':').map(Number)
  return [parts[0] || 0, parts[1] || 0]
}
