import { Show, createSignal, createMemo, For } from 'solid-js'
import { useMutation } from '@tanstack/solid-query'
import { Solar } from 'lunar-javascript'
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from '@lucide/solid'

import { toast } from '@/components/ui/toast'

import { SiteHeader } from '@/components/site-header'
import { ConfirmDelete } from '@/components/confirm-delete'
import { EventEditorDialog } from '@/components/event-editor-dialog'
import { FeedsDialog } from '@/components/feeds-manager'
import { Button, ButtonLink } from '@/components/ui/button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { api, getToken } from '@/lib/api'
import { useAppQuery, queryClient, queryKeys } from '@/lib/query'
import type { CalendarEvent, FeedItem } from '@/lib/types'
import { cn } from '@/lib/utils'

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
  const today = (() => new Date())()
  const [cursor, setCursor] = createSignal({ year: today.getFullYear(), month: today.getMonth() + 1 })
  const [view, setView] = createSignal<'month' | 'year'>('month')
  const loggedIn = !!getToken()
  const me = useAppQuery(() => ({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn }))
  const data = useAppQuery(() => ({
    queryKey: queryKeys.calendar(cursor().year, loggedIn),
    queryFn: () => api.calendar(cursor().year),
  }))
  const [editor, setEditor] = createSignal<{ event: CalendarEvent | null; date?: string } | null>(null)
  const [feedsOpen, setFeedsOpen] = createSignal(false)
  const [pendingDelete, setPendingDelete] = createSignal<CalendarEvent | null>(null)
  const isAdmin = createMemo(() => (loggedIn && me.data?.role === 'admin'))

  const agenda = createMemo(() => {
    const { year, month } = cursor()
    const days = new Date(year, month, 0).getDate()
    return Array.from({ length: days }, (_, index) => {
      const day = index + 1
      const date = iso(year, month, day)
      return {
        day,
        events: (data.data?.events ?? []).filter((event) => occurs(event, year, month, day)),
        holidays: (data.data?.items ?? []).filter((item) => item.date === date),
      }
    }).filter(({ events, holidays }) => events.length || holidays.length)
  })

  function canEdit(event: CalendarEvent) {
    if (!loggedIn || !me.data) return false
    if (event.ownerId == null) return isAdmin()
    return event.ownerId === me.data.id
  }

  function openCreate(year: number, month: number, day: number) {
    if (!loggedIn) return
    setEditor({ event: null, date: iso(year, month, day) })
  }

  function openEdit(event: CalendarEvent) {
    setEditor({ event })
  }

  const remove = useMutation(() => ({
    mutationFn: (event: CalendarEvent) => (event.ownerId == null ? api.deleteAdminEvent(event.id) : api.deleteMyEvent(event.id)),
    onSuccess: async () => {
      toast.success('已删除')
      setPendingDelete(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.calendarAll })
      await queryClient.invalidateQueries({ queryKey: queryKeys.countdowns })
      await queryClient.invalidateQueries({ queryKey: queryKeys.widgetData })
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  function shift(delta: number) {
    if (view() === 'year') {
      setCursor((current) => ({ ...current, year: current.year + delta }))
      return
    }
    const next = new Date(cursor().year, cursor().month - 1 + delta, 1)
    setCursor({ year: next.getFullYear(), month: next.getMonth() + 1 })
  }

  return (
    <div class="interior min-h-svh">
      <SiteHeader />
      <main class="workspace-frame interior-main mx-auto">
        <header class="interior-heading">
          <div class="flex items-center gap-3">
            <span class="interior-icon"><CalendarDays aria-hidden="true" /></span>
            <h1>日历</h1>
          </div>
          <div class="flex flex-wrap gap-2">
            {isAdmin() && <Button variant="outline" onClick={() => setFeedsOpen(true)}>节假日订阅</Button>}
            {loggedIn && (
              <Button onClick={() => openCreate(cursor().year, cursor().month, cursor().year === today.getFullYear() && cursor().month === today.getMonth() + 1 ? today.getDate() : 1)}>
                <Plus aria-hidden="true" />新建日程
              </Button>
            )}
          </div>
        </header>
        {data.isError && (
          <div class="interior-panel mb-4 flex flex-wrap items-center gap-3 p-4" role="alert">
            <p>日历数据暂时无法加载。</p>
            <Button variant="outline" size="sm" onClick={() => void data.refetch()}>重试</Button>
          </div>
        )}
        <div class={cn('calendar-layout', view() === 'year' && 'calendar-layout-year')}>
          <section class="interior-panel calendar-panel min-w-0 p-3 sm:p-5" aria-labelledby="calendar-period">
            <div class="mb-4 flex flex-wrap items-center gap-2">
              <h2 id="calendar-period" class="calendar-period me-1 text-lg font-semibold tracking-tight">
                {view() === 'year' ? `${cursor().year} 年` : `${cursor().year} 年 ${cursor().month} 月`}
              </h2>
              <Button variant="outline" size="icon-sm" aria-label={view() === 'month' ? '上个月' : '上一年'} onClick={() => shift(-1)}>
                <ChevronLeft />
              </Button>
              <Button variant="outline" size="icon-sm" aria-label={view() === 'month' ? '下个月' : '下一年'} onClick={() => shift(1)}>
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
                year={cursor().year}
                month={cursor().month}
                onJump={(year, month) => {
                  setCursor({ year, month })
                  setView('month')
                }}
              />
              <div class="ms-auto flex rounded-full bg-muted p-0.5" role="group" aria-label="日历视图">
                <Button variant={view() === 'month' ? 'secondary' : 'ghost'} size="sm" class="rounded-full aria-pressed:bg-card aria-pressed:shadow-sm" aria-pressed={(view() === 'month') ? 'true' : 'false'} onClick={() => setView('month')}>月</Button>
                <Button variant={view() === 'year' ? 'secondary' : 'ghost'} size="sm" class="rounded-full aria-pressed:bg-card aria-pressed:shadow-sm" aria-pressed={(view() === 'year') ? 'true' : 'false'} onClick={() => setView('year')}>年</Button>
              </div>
            </div>
            {view() === 'month' ? (
              <MonthGrid
                year={cursor().year}
                month={cursor().month}
                events={data.data?.events ?? []}
                items={data.data?.items ?? []}
                today={today}
                canCreate={loggedIn}
                canEdit={canEdit}
                onCreate={openCreate}
                onEdit={openEdit}
                onDelete={setPendingDelete}
              />
            ) : (
              <YearGrid
                year={cursor().year}
                events={data.data?.events ?? []}
                items={data.data?.items ?? []}
                onOpen={(month) => {
                  setCursor({ year: cursor().year, month })
                  setView('month')
                }}
              />
            )}
          </section>
          {view() === 'month' && (
            <aside class="interior-panel self-start p-4" aria-labelledby="agenda-heading">
              <h2 id="agenda-heading" class="font-semibold">{cursor().month} 月日程</h2>
              {data.isLoading ? <Skeleton class="mt-3 h-20" /> : data.isError ? null : agenda().length === 0 ? (
                <p class="mt-2 text-sm text-muted-foreground">本月没有日程。</p>
              ) : (
                <ul class="mt-2 divide-y">
                  <For each={agenda()}>{({ day, events, holidays }) => (
                    <li class="grid grid-cols-[3rem_minmax(0,1fr)] gap-2 py-3 text-sm">
                      <span class="font-semibold tabular-nums">{day} 日</span>
                      <ul class="grid gap-1.5">
                        <For each={holidays} keyed={(item) => item.id}>{(item) => <li class="break-words text-primary">{item().title}</li>}</For>
                        <For each={events} keyed={(event) => event.id}>{(event) => (
                          <li class="break-words">
                            {canEdit(event()) ? (
                              <button type="button" class="text-start hover:text-primary hover:underline" onClick={() => openEdit(event())}>{event().title}</button>
                            ) : event().title}
                          </li>
                        )}</For>
                      </ul>
                    </li>
                  )}</For>
                </ul>
              )}
              {!loggedIn && <ButtonLink class="mt-3" variant="outline" size="sm" href="/admin/login?redirect=%2Fcalendar">登录后添加日程</ButtonLink>}
            </aside>
          )}
        </div>
      </main>
      <Show when={editor()} keyed>{(currentEditor) => (
        <EventEditorDialog
          open
          event={currentEditor.event}
          initialDate={currentEditor.date}
          isAdmin={isAdmin()}
          onOpenChange={(open) => !open && setEditor(null)}
        />
        )}</Show>
      <FeedsDialog open={feedsOpen()} onOpenChange={setFeedsOpen} />
      <ConfirmDelete
        open={pendingDelete() != null}
        title={`删除日程「${pendingDelete()?.title ?? ''}」？`}
        description="日程和首页倒计时会一起消失，不能恢复。"
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => { const record = pendingDelete(); if (record) void remove.mutate(record) }}
      />
    </div>
  )
}
function MonthGrid(props: {
  year: number
  month: number
  events: CalendarEvent[]
  items: FeedItem[]
  today: Date
  canCreate: boolean
  canEdit: (event: CalendarEvent) => boolean
  onCreate: (year: number, month: number, day: number) => void
  onEdit: (event: CalendarEvent) => void
  onDelete: (event: CalendarEvent) => void
}) {
  const first = createMemo(() => (new Date(props.year, props.month - 1, 1)))
  const days = createMemo(() => (new Date(props.year, props.month, 0).getDate()))
  const lead = createMemo(() => ((first().getDay() + 6) % 7))
  const cellCount = createMemo(() => (Math.ceil((lead() + days()) / 7) * 7))
  const cells = createMemo(() => (Array.from({ length: cellCount() }, (_, index) => {
    const day = index - lead() + 1
    return day > 0 && day <= days() ? day : null
  })))
  return (
    <div>
      <div class="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
        <For each={['一', '二', '三', '四', '五', '六', '日']} keyed={(label) => label}>{(label) => (
          <div>{label()}</div>
        )}</For>
      </div>
      <div class="mt-1 grid grid-cols-7 gap-1">
        <For each={cells()}>{(day) => (
          <DayCell
            day={day}
            year={props.year}
            month={props.month}
            events={props.events}
            items={props.items}
            today={props.today}
            canCreate={props.canCreate}
            canEdit={props.canEdit}
            onCreate={props.onCreate}
            onEdit={props.onEdit}
            onDelete={props.onDelete}
          />
        )}</For>
      </div>
    </div>
  )
}

function DayCell(props: {
  day: number | null
  year: number
  month: number
  events: CalendarEvent[]
  items: FeedItem[]
  today: Date
  canCreate: boolean
  canEdit: (event: CalendarEvent) => boolean
  onCreate: (year: number, month: number, day: number) => void
  onEdit: (event: CalendarEvent) => void
  onDelete: (event: CalendarEvent) => void
}) {
  return (
    <Show when={props.day} fallback={<div class="calendar-day calendar-empty" />} keyed>
      {(day) => <CalendarDay {...props} day={day} />}
    </Show>
  )
}

function CalendarDay(props: Parameters<typeof DayCell>[0] & { day: number }) {
  const lunar = createMemo(() => (lunarOf(props.year, props.month, props.day)))
  const date = createMemo(() => (iso(props.year, props.month, props.day)))
  const isToday = createMemo(() => (props.today.getFullYear() === props.year && props.today.getMonth() + 1 === props.month && props.today.getDate() === props.day))
  const marks = createMemo(() => (props.items.filter((item) => item.date === date())))
  const off = createMemo(() => (marks().some((item) => item.isOff === true)))
  const work = createMemo(() => (marks().some((item) => item.isOff === false)))
  const mine = createMemo(() => (props.events.filter((event) => occurs(event, props.year, props.month, props.day))))
  return (
    <div
      class={cn('calendar-day min-w-0', isToday() && 'calendar-today', props.canCreate && 'cursor-pointer hover:border-primary/40')}
      onClick={(click) => {
        if (!props.canCreate) return
        if (!click.currentTarget.contains(click.target as Node)) return
        props.onCreate(props.year, props.month, props.day)
      }}
    >
      <button
        type="button"
        class="block w-full text-left disabled:cursor-default"
        disabled={!props.canCreate}
        aria-label={`在 ${date()} 新建日程`}
        onClick={(event) => {
          event.stopPropagation()
          props.onCreate(props.year, props.month, props.day)
        }}
      >
        <span class="flex items-start justify-between gap-1">
          <span class="calendar-date-number text-sm font-medium" aria-current={isToday() ? 'date' : undefined}>{props.day}</span>
          {off() && <span class="rounded bg-primary px-1 text-[10px] text-primary-foreground">休</span>}
          {work() && !off() && <span class="rounded bg-destructive px-1 text-[10px] text-white">班</span>}
        </span>
        <span class="block truncate text-[10px] text-muted-foreground">{lunar().getDayInChinese()}</span>
      </button>
      <div class="mt-1 space-y-0.5">
        <For each={marks().slice(0, 1)} keyed={(item) => item.id}>{(item) => (
          <p class="truncate rounded bg-primary/10 px-1 text-[10px] text-primary">
            {item().title}
          </p>
        )}</For>
        <For each={mine().slice(0, 2)} keyed={(event) => event.id}>
          {(event) => {
            const label = createMemo(() => {
              const current = event()
              const prefix = current.kind === 'birthday' ? '生日 · ' : current.kind === 'todo' ? '待办 · ' : ''
              return prefix + current.title
            })
            return (
              <Show when={props.canEdit(event())} fallback={
                <span class="block max-w-full truncate rounded bg-muted px-1 text-[10px]">{label()}</span>
              }>
                <ContextMenu>
                  <ContextMenuTrigger
                    render={(attributes) => <button type="button" {...attributes} />}
                    class="block max-w-full truncate rounded bg-muted px-1 text-left text-[10px]"
                    onClick={(click) => {
                      click.stopPropagation()
                      props.onEdit(event())
                    }}
                  >
                    {label()}
                  </ContextMenuTrigger>
                  <ContextMenuContent onClick={(click) => click.stopPropagation()}>
                    <ContextMenuItem value="edit" onSelect={() => props.onEdit(event())}>编辑</ContextMenuItem>
                    <ContextMenuItem value="delete" onSelect={() => props.onDelete(event())}>删除</ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenu>
              </Show>
            )
          }}
        </For>
      </div>
    </div>
  )
}

function YearGrid(props: {
  year: number
  events: CalendarEvent[]
  items: FeedItem[]
  onOpen: (month: number) => void
}) {
  return (
    <div class="calendar-year-grid grid gap-2.5 sm:gap-3">
      {Array.from({ length: 12 }, (_, index) => {
        const month = index + 1
        const days = new Date(props.year, month, 0).getDate()
        const lead = (new Date(props.year, month - 1, 1).getDay() + 6) % 7
        const count =
          props.events.filter((event) => {
            for (let day = 1; day <= days; day++) if (occurs(event, props.year, month, day)) return true
            return false
          }).length + props.items.filter((item) => item.date.startsWith(`${props.year}-${String(month).padStart(2, '0')}`)).length
        return (
          <button
            type="button"
            onClick={() => props.onOpen(month)}
            class="min-w-0 rounded-xl border bg-card p-2.5 text-start hover:border-primary/40 sm:p-3"
          >
            <div class="flex items-center justify-between">
              <span class="font-medium">{month} 月</span>
              <span class="text-xs text-muted-foreground">{count} 项</span>
            </div>
            <div class="mt-2 grid grid-cols-7 gap-0.5 text-center text-[10px] tabular-nums text-muted-foreground">
              {Array.from({ length: lead }, () => <span aria-hidden="true" />)}
              {Array.from({ length: days }, (_, day) => (
                <span class={count > 0 && occursAny(props.events, props.items, props.year, month, day + 1) ? 'text-primary' : ''}>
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

function JumpPicker(props: { year: number; month: number; onJump: (year: number, month: number) => void }) {
  const years = createMemo(() => (Array.from({ length: 7 }, (_, index) => props.year - 3 + index)))
  return (
    <div class="flex gap-1">
      <Select value={String(props.year)} onValueChange={(value) => props.onJump(Number(value), props.month)}>
        <SelectTrigger class="h-8 w-24" aria-label="年份">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <For each={years()} keyed={(item) => item}>{(item) => (
            <SelectItem value={String(item())}>
              {item()}
            </SelectItem>
          )}</For>
        </SelectContent>
      </Select>
      <Select value={String(props.month)} onValueChange={(value) => props.onJump(props.year, Number(value))}>
        <SelectTrigger class="h-8 w-20" aria-label="月份">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Array.from({ length: 12 }, (_, index) => (
            <SelectItem value={String(index + 1)}>
              {index + 1} 月
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
