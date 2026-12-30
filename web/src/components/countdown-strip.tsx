import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Bell, CalendarDays, Sparkles, Square, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { api, getToken } from '@/lib/api'
import { COUNTDOWN_TYPE_LABEL, resolveCountdownTone, resolveCountdownType } from '@/lib/countdown'
import { queryClient, queryKeys } from '@/lib/query'
import type { CalendarEvent, CountdownTone, CountdownType } from '@/lib/types'
import { cn } from '@/lib/utils'

type RibbonKind = CountdownType
type Urgency = 'normal' | 'soon' | 'critical'

type RibbonItem = {
  event: CalendarEvent
  kind: RibbonKind
  tone?: CountdownTone
  start: Date
  headline: string
  trailing: string
  status: string
  detailDate: string
  reminderNote: string
  urgency: Urgency
  isToday: boolean
}

const KIND_ORDER: Record<RibbonKind, number> = {
  festival: 0,
  reminder: 1,
  todo: 2,
}

const FESTIVAL_REVEAL_MINUTES = 7 * 24 * 60
const GUEST_DISMISS_KEY = 'isee.countdown.dismissed'

const weekdayFormatter = new Intl.DateTimeFormat('zh-CN', { weekday: 'short' })

export function CountdownStrip() {
  const [now, setNow] = useState(() => Date.now())
  const loggedIn = !!getToken()
  const [dismissed, setDismissed] = useState<Set<string>>(
    () => new Set(loggedIn ? [] : readGuestDismissed()),
  )
  const countdowns = useQuery({
    queryKey: queryKeys.countdowns,
    queryFn: api.countdowns,
    refetchInterval: 60_000,
  })

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  function updateDismissed(key: string, add: boolean) {
    setDismissed((prev) => {
      const next = new Set(prev)
      if (add) next.add(key)
      else next.delete(key)
      if (!loggedIn) writeGuestDismissed(next)
      return next
    })
  }

  function dismiss(item: RibbonItem) {
    const key = dismissKey(item.event)
    updateDismissed(key, true)
    if (loggedIn) {
      void api.dismissEvent(item.event.id).catch((error) => {
        updateDismissed(key, false)
        toast.error(error instanceof Error ? error.message : '关闭失败，请重试')
      })
    }
    toast('已从你的首页关闭', {
      description:
        item.event.ownerId == null
          ? '仅对你隐藏，不影响其他人和管理员。'
          : '日程仍保留在日历里。',
      duration: 6000,
      action: {
        label: '撤销',
        onClick: () => {
          void undismiss(item, key)
        },
      },
    })
  }

  async function undismiss(item: RibbonItem, key: string) {
    updateDismissed(key, false)
    if (!loggedIn) return
    try {
      await api.undismissEvent(item.event.id)
      await queryClient.invalidateQueries({ queryKey: queryKeys.countdowns })
    } catch (error) {
      updateDismissed(key, true)
      toast.error(error instanceof Error ? error.message : '撤销失败，请重试')
    }
  }

  const active = useMemo(() => {
    const at = new Date(now)
    return (countdowns.data ?? [])
      .filter((event) => !dismissed.has(dismissKey(event)))
      .map((event) => buildItem(event, at))
      .filter((item): item is RibbonItem => item !== null)
      .sort((a, b) => {
        const time = sortAt(a) - sortAt(b)
        const rank = KIND_ORDER[a.kind] - KIND_ORDER[b.kind]
        const own = Number(a.event.ownerId == null) - Number(b.event.ownerId == null)
        return time || rank || own
      })
  }, [countdowns.data, dismissed, now])

  if (active.length === 0) return null

  const visible = active.slice(0, 3)
  const rest = active.slice(3)

  return (
    <section className="countdown-ribbon" aria-label="接下来">
      <div className="countdown-ribbon-track">
        {visible.map((item) => (
          <RibbonPill key={item.event.id} item={item} onDismiss={dismiss} />
        ))}
        {rest.length > 0 && <OverflowPill items={rest} onDismiss={dismiss} />}
      </div>
      <Link to="/calendar" className="countdown-ribbon-link" aria-label="打开日历">
        <CalendarDays className="size-3.5" />
        <span>日历</span>
      </Link>
    </section>
  )
}

function RibbonPill({ item, onDismiss }: { item: RibbonItem; onDismiss: (item: RibbonItem) => void }) {
  const isFestival = item.kind === 'festival'
  return (
    <div className="countdown-pill-wrap">
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="countdown-pill"
            data-kind={item.kind}
            data-tone={item.tone}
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
          <ItemDetail item={item} onDismiss={onDismiss} />
        </PopoverContent>
      </Popover>
      <button
        type="button"
        className="countdown-pill-close"
        aria-label={`从我的首页关闭「${item.event.title}」`}
        title={item.event.ownerId == null ? '从我的首页关闭（不影响其他人）' : '从我的首页关闭'}
        onClick={() => onDismiss(item)}
      >
        <X aria-hidden />
      </button>
    </div>
  )
}

function OverflowPill({ items, onDismiss }: { items: RibbonItem[]; onDismiss: (item: RibbonItem) => void }) {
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
              <ItemDetail item={item} compact onDismiss={onDismiss} />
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

function ItemDetail({
  item,
  compact = false,
  onDismiss,
}: {
  item: RibbonItem
  compact?: boolean
  onDismiss: (item: RibbonItem) => void
}) {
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
          <p className="text-[11px] font-medium text-muted-foreground">
            {COUNTDOWN_TYPE_LABEL[item.kind]} · {item.event.ownerId == null ? '公开 · 管理员发布' : '我的'}
          </p>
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
      <div className={cn('flex items-center gap-3', compact ? 'justify-end' : 'justify-between')}>
        {!compact && (
          <Link
            to="/calendar"
            className="inline-flex w-fit items-center gap-1 rounded-md text-xs font-medium text-primary hover:underline"
          >
            打开日历 <ArrowUpRight className="size-3.5" />
          </Link>
        )}
        <button
          type="button"
          className="text-xs text-muted-foreground transition-colors hover:text-foreground"
          onClick={() => onDismiss(item)}
        >
          从首页关闭
        </button>
      </div>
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

  const kind = resolveCountdownType(event)
  const tone = kind === 'festival' ? resolveCountdownTone(event.countdownTone) : undefined
  const reminders = (
    event.reminderMinutes?.length
      ? [...event.reminderMinutes]
      : [event.remindBeforeMinutes > 0 ? event.remindBeforeMinutes : 1440]
  ).sort((a, b) => b - a)
  const revealMinutes = kind === 'festival'
    ? FESTIVAL_REVEAL_MINUTES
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

  if (kind === 'festival') {
    const status = daysLeft <= 0 ? '就是今天' : daysLeft === 1 ? '明天' : `还有 ${daysLeft} 天`
    return {
      event,
      kind,
      tone,
      start,
      headline: event.title,
      trailing: status,
      status,
      detailDate,
      reminderNote: '',
      urgency: 'normal',
      isToday,
    }
  }

  let urgency: Urgency = 'normal'
  if (kind === 'reminder') {
    if (event.allDay) {
      urgency = daysLeft <= 0 ? 'soon' : 'normal'
    } else if (minutesLeft <= 15) {
      urgency = 'critical'
    } else if (minutesLeft <= 60) {
      urgency = 'soon'
    }
  } else if (event.allDay ? daysLeft <= 0 : minutesLeft <= 1440) {
    urgency = 'soon'
    if (!event.allDay && minutesLeft <= 0) urgency = 'critical'
  }

  const trailing = kind === 'todo' ? dueLabel(now, start, event) : remainingLabel(now, start, event)
  return {
    event,
    kind,
    tone,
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

function dismissKey(event: CalendarEvent) {
  return `${event.id}:${event.updatedAt ?? ''}`
}

function readGuestDismissed(): Set<string> {
  try {
    const raw = window.localStorage.getItem(GUEST_DISMISS_KEY)
    if (!raw) return new Set()
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((value): value is string => typeof value === 'string'))
  } catch {
    return new Set()
  }
}

function writeGuestDismissed(keys: Set<string>) {
  try {
    window.localStorage.setItem(GUEST_DISMISS_KEY, JSON.stringify([...keys]))
  } catch {
    // 隐私模式或存储不可用时只保留当前页面的隐藏状态。
  }
}

function sortAt(item: RibbonItem) {
  // 全天事项在当天结束前都算待处理；按结束时刻排，临近的限时提醒不会被挤到后面。
  return item.event.allDay ? item.start.getTime() + 24 * 60 * 60_000 - 1 : item.start.getTime()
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
