import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Solar } from 'lunar-javascript'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, getToken } from '@/lib/api'
import { queryClient } from '@/lib/query'
import type { CalendarEvent, FeedItem } from '@/lib/types'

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
  const loggedIn = !!getToken()
  const data = useQuery({
    queryKey: ['calendar', cursor.year, loggedIn],
    queryFn: () => api.calendar(cursor.year),
  })
  const [title, setTitle] = useState('农历生日')
  const [kind, setKind] = useState<'birthday' | 'todo' | 'event'>('birthday')
  const [calendar, setCalendar] = useState<'gregorian' | 'lunar'>('lunar')
  const [month, setMonth] = useState(8)
  const [day, setDay] = useState(15)
  const [date, setDate] = useState(iso(cursor.year, cursor.month, Math.min(today.getDate(), 28)))

  const create = useMutation({
    mutationFn: () =>
      kind === 'birthday' || calendar === 'lunar'
        ? api.createMyEvent({
            title,
            kind,
            calendar,
            month,
            day,
            allDay: true,
            repeatYearly: true,
          })
        : api.createMyEvent({
            title,
            kind,
            calendar: 'gregorian',
            eventDate: date,
            allDay: true,
            repeatYearly: false,
            month: Number(date.slice(5, 7)),
            day: Number(date.slice(8, 10)),
          }),
    onSuccess: async () => {
      toast.success('已记下')
      await queryClient.invalidateQueries({ queryKey: ['calendar'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const first = new Date(cursor.year, cursor.month - 1, 1)
  const days = new Date(cursor.year, cursor.month, 0).getDate()
  const lead = (first.getDay() + 6) % 7
  const cells = [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, index) => index + 1)]

  function shift(delta: number) {
    const next = new Date(cursor.year, cursor.month - 1 + delta, 1)
    setCursor({ year: next.getFullYear(), month: next.getMonth() + 1 })
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
          返回拾贰
        </Link>
        <h1 className="font-heading text-3xl">
          {cursor.year} 年 {cursor.month} 月
        </h1>
        <Button variant="outline" size="icon" onClick={() => shift(-1)} aria-label="上个月">
          <ChevronLeft />
        </Button>
        <Button variant="outline" size="icon" onClick={() => shift(1)} aria-label="下个月">
          <ChevronRight />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
        {['一', '二', '三', '四', '五', '六', '日'].map((label) => (
          <div key={label}>{label}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((dayNumber, index) => (
          <DayCell
            key={index}
            day={dayNumber}
            year={cursor.year}
            month={cursor.month}
            events={data.data?.events ?? []}
            items={data.data?.items ?? []}
          />
        ))}
      </div>
      {loggedIn && (
        <form
          className="mt-6 grid gap-3 rounded-2xl border bg-card p-4 md:grid-cols-5"
          onSubmit={(event) => {
            event.preventDefault()
            create.mutate()
          }}
        >
          <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="标题" />
          <select className="h-8 rounded-lg border bg-transparent px-2 text-sm" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
            <option value="birthday">生日</option>
            <option value="todo">待办</option>
            <option value="event">事件</option>
          </select>
          <select className="h-8 rounded-lg border bg-transparent px-2 text-sm" value={calendar} onChange={(event) => setCalendar(event.target.value as typeof calendar)}>
            <option value="lunar">农历</option>
            <option value="gregorian">公历</option>
          </select>
          {calendar === 'lunar' || kind === 'birthday' ? (
            <div className="flex gap-2">
              <Input type="number" min={1} max={12} value={month} onChange={(event) => setMonth(Number(event.target.value))} aria-label="月" />
              <Input type="number" min={1} max={30} value={day} onChange={(event) => setDay(Number(event.target.value))} aria-label="日" />
            </div>
          ) : (
            <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          )}
          <Button type="submit">添加</Button>
        </form>
      )}
    </div>
  )
}

function DayCell({
  day,
  year,
  month,
  events,
  items,
}: {
  day: number | null
  year: number
  month: number
  events: CalendarEvent[]
  items: FeedItem[]
}) {
  if (!day) return <div className="min-h-24 rounded-xl bg-muted/30" />
  const lunar = lunarOf(year, month, day)
  const date = iso(year, month, day)
  const marks = items.filter((item) => item.date === date)
  const off = marks.some((item) => item.isOff === true)
  const work = marks.some((item) => item.isOff === false)
  const mine = events.filter((event) => occurs(event, year, month, day))
  return (
    <div className="min-h-24 rounded-xl border bg-card p-1.5 text-left">
      <div className="flex items-start justify-between gap-1">
        <span className="text-sm font-medium">{day}</span>
        {off && <span className="rounded bg-primary px-1 text-[10px] text-primary-foreground">休</span>}
        {work && !off && <span className="rounded bg-destructive px-1 text-[10px] text-white">班</span>}
      </div>
      <p className="text-[10px] text-muted-foreground">{lunar.getDayInChinese()}</p>
      {marks.slice(0, 1).map((item) => (
        <p key={item.id} className="truncate text-[10px] text-primary">
          {item.title}
        </p>
      ))}
      {mine.slice(0, 2).map((event) => (
        <p key={event.id} className="truncate text-[10px]">
          {event.calendar === 'lunar' ? '农历 ' : ''}
          {event.title}
        </p>
      ))}
    </div>
  )
}
