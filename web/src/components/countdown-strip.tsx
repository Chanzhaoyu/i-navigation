import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CalendarClock, ChevronRight, Clock3 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { api } from '@/lib/api'
import { queryKeys } from '@/lib/query'
import type { CalendarEvent } from '@/lib/types'
import { cn } from '@/lib/utils'

type ActiveCountdown = {
  event: CalendarEvent
  start: Date
  remaining: string
  due: string
  level: string
  urgent: boolean
}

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
      .map((event) => activeCountdown(event, at))
      .filter((item): item is ActiveCountdown => item !== null)
      .sort((a, b) => {
        const own = Number(a.event.ownerId == null) - Number(b.event.ownerId == null)
        return own || a.start.getTime() - b.start.getTime()
      })
      .slice(0, 3)
  }, [countdowns.data, now])

  if (active.length === 0) return null

  return (
    <section
      className="mb-4 overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/[0.09] via-card/90 to-card/80 p-3 shadow-sm backdrop-blur-sm"
      aria-label="首页倒计时提醒"
    >
      <div className="mb-2.5 flex items-center gap-2">
        <span className="grid size-7 place-items-center rounded-lg bg-primary/12 text-primary">
          <CalendarClock className="size-4" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight">正在靠近</h2>
          <p className="text-[12.5px] text-muted-foreground">从最早一档出现，进入更近档位会强化提示</p>
        </div>
        <Link to="/calendar" className="ml-auto inline-flex items-center gap-0.5 text-xs text-muted-foreground hover:text-foreground">
          日历
          <ChevronRight className="size-3.5" />
        </Link>
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        {active.map((item) => (
          <div key={item.event.id} className="flex min-w-0 items-center gap-2.5 rounded-xl border bg-background/65 px-3 py-2.5">
            <span
              className={cn(
                'grid size-8 shrink-0 place-items-center rounded-full',
                item.urgent ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary',
              )}
            >
              <Clock3 className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-medium">{item.event.title}</p>
                <Badge variant={item.event.ownerId == null ? 'outline' : 'secondary'} className="h-4 shrink-0 px-1 text-[9px]">
                  {item.event.ownerId == null ? '公开' : '我的'}
                </Badge>
              </div>
              <p className="truncate text-[12.5px] text-muted-foreground">
                {item.due}
                {item.level ? ` · ${item.level}` : ''}
              </p>
            </div>
            <span className={cn('shrink-0 text-xs font-medium tabular-nums', item.urgent ? 'text-destructive' : 'text-primary')}>
              {item.remaining}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

function activeCountdown(event: CalendarEvent, now: Date): ActiveCountdown | null {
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
  const reminders = (
    event.reminderMinutes?.length
      ? [...event.reminderMinutes]
      : [Math.max(0, event.remindBeforeMinutes)]
  ).sort((a, b) => b - a)
  const revealAt = start.getTime() - Math.max(0, reminders[0] ?? 0) * 60_000
  if (now.getTime() < revealAt || now.getTime() >= expires.getTime()) return null
  const minutesLeft = (start.getTime() - now.getTime()) / 60_000
  const crossed = reminders.filter((minutes) => minutesLeft <= minutes)
  const currentLevel = (crossed.length > 0 ? crossed[crossed.length - 1] : reminders[0]) ?? 0

  return {
    event,
    start,
    remaining: remainingLabel(now, start, event.allDay),
    due: dueLabel(start, event),
    level: minutesLeft <= 0 ? '已经到时间' : reminderLevelLabel(currentLevel),
    urgent: start.getTime() - now.getTime() <= 24 * 60 * 60_000,
  }
}

function reminderLevelLabel(minutes: number) {
  if (minutes >= 10080) return '提前 1 周提醒'
  if (minutes >= 1440) return `提前 ${Math.round(minutes / 1440)} 天提醒`
  if (minutes >= 60) return `提前 ${Math.round(minutes / 60)} 小时提醒`
  if (minutes > 0) return `提前 ${minutes} 分钟提醒`
  return '已到时间'
}

function remainingLabel(now: Date, start: Date, allDay: boolean) {
  const diff = start.getTime() - now.getTime()
  if (diff <= 0) return '今天截止'
  if (allDay) {
    const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate())
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const days = Math.round(
      (Date.UTC(startDay.getFullYear(), startDay.getMonth(), startDay.getDate()) -
        Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) /
        (24 * 60 * 60_000),
    )
    if (days <= 0) return '今天'
    return days === 1 ? '明天' : `${days} 天`
  }
  if (diff < 60 * 60_000) return `${Math.max(1, Math.ceil(diff / 60_000))} 分钟`
  if (diff < 24 * 60 * 60_000) return `${Math.ceil(diff / (60 * 60_000))} 小时`
  return `${Math.ceil(diff / (24 * 60 * 60_000))} 天`
}

function dueLabel(start: Date, event: CalendarEvent) {
  const date = `${start.getMonth() + 1}月${start.getDate()}日`
  return `${date}${event.allDay ? '' : ` ${event.startTime}`}${event.ownerId == null ? ' · 管理员发布' : ''}`
}

function clockParts(value: string): [number, number] {
  const parts = value.split(':').map(Number)
  return [parts[0] || 0, parts[1] || 0]
}
