import { useMutation } from '@tanstack/react-query'
import { Bell, Sparkles, Square } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { api } from '@/lib/api'
import {
  COUNTDOWN_TONE_OPTIONS,
  COUNTDOWN_TYPE_OPTIONS,
  resolveCountdownTone,
  resolveCountdownType,
} from '@/lib/countdown'
import { queryClient, queryKeys } from '@/lib/query'
import type { CalendarEvent, CountdownTone, CountdownType } from '@/lib/types'

type Kind = 'birthday' | 'todo' | 'event'
type CalendarKind = 'gregorian' | 'lunar'

const reminderOptions: [number, string][] = [
  [10080, '提前 1 周'],
  [4320, '提前 3 天'],
  [1440, '提前 1 天'],
  [360, '提前 6 小时'],
  [60, '提前 1 小时'],
  [10, '提前 10 分钟'],
]

const countdownIcons = {
  festival: Sparkles,
  todo: Square,
  reminder: Bell,
} as const

type Draft = {
  title: string
  notes: string
  kind: Kind
  repeatYearly: boolean
  allDay: boolean
  startTime: string
  endTime: string
  calendar: CalendarKind
  date: string
  month: number
  day: number
  isPublic: boolean
  countdown: boolean
  countdownType: CountdownType
  countdownTone: CountdownTone
  reminderMinutes: number[]
}

export function EventEditorDialog({
  open,
  event,
  isAdmin,
  initialDate,
  publicOnly = false,
  onOpenChange,
}: {
  open: boolean
  event: CalendarEvent | null
  isAdmin: boolean
  initialDate?: string
  publicOnly?: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [draft, setDraft] = useState<Draft>(() => (event ? draftFromEvent(event) : emptyDraft(initialDate)))

  const save = useMutation({
    mutationFn: async () => {
      const yearly = draft.kind === 'birthday' || draft.calendar === 'lunar' || draft.repeatYearly
      const countdown = !yearly && draft.countdown
      const countdownType: CountdownType | '' = countdown ? draft.countdownType : ''
      const countdownTone: CountdownTone | '' =
        countdown && draft.countdownType === 'festival' ? draft.countdownTone : ''
      const input = {
        title: draft.title,
        notes: draft.notes,
        kind: draft.kind,
        allDay: draft.allDay,
        startTime: draft.allDay ? '' : draft.startTime,
        endTime: draft.allDay ? '' : draft.endTime,
        calendar: yearly ? draft.calendar : 'gregorian',
        repeatYearly: yearly,
        countdown,
        countdownType,
        countdownTone,
        reminderMinutes: countdown && draft.countdownType !== 'festival' ? draft.reminderMinutes : [],
        eventDate: yearly ? '' : draft.date,
        month: yearly ? draft.month : Number(draft.date.slice(5, 7)),
        day: yearly ? draft.day : Number(draft.date.slice(8, 10)),
      }
      if (event) {
        return event.ownerId == null ? api.updateAdminEvent(event.id, input) : api.updateMyEvent(event.id, input)
      }
      return (isAdmin && (publicOnly || draft.isPublic)) ? api.createAdminEvent(input) : api.createMyEvent(input)
    },
    onSuccess: async () => {
      toast.success(event ? '日程已保存' : '日程已创建')
      onOpenChange(false)
      await queryClient.invalidateQueries({ queryKey: queryKeys.calendarAll })
      await queryClient.invalidateQueries({ queryKey: queryKeys.meEvents })
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminEvents })
      await queryClient.invalidateQueries({ queryKey: queryKeys.countdowns })
      await queryClient.invalidateQueries({ queryKey: queryKeys.widgetData })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const yearly = draft.kind === 'birthday' || draft.calendar === 'lunar' || draft.repeatYearly
  const maxDay = repeatDayLimit(draft.month, draft.calendar)
  const typeHint = COUNTDOWN_TYPE_OPTIONS.find((option) => option.value === draft.countdownType)?.hint ?? ''
  const toneLabel = COUNTDOWN_TONE_OPTIONS.find((option) => option.value === draft.countdownTone)?.label ?? ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{event ? '编辑日程' : publicOnly ? '新建公开日程' : '新建日程'}</DialogTitle>
          <DialogDescription>填写标题和日期；可为日程或待办设置首页展示类型。</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(submit) => {
            submit.preventDefault()
            if (!draft.title.trim()) {
              toast.error('请填写标题')
              return
            }
            if (yearly) {
              const dayLimit = repeatDayLimit(draft.month, draft.calendar)
              if (!Number.isInteger(draft.month) || draft.month < 1 || draft.month > 12
                || !Number.isInteger(draft.day) || draft.day < 1 || draft.day > dayLimit) {
                toast.error('请填写正确的月日')
                return
              }
            } else if (!draft.date) {
              toast.error('请选择日期')
              return
            }
            if (!yearly && !draft.allDay && !draft.startTime) {
              toast.error('请填写开始时间')
              return
            }
            if (!yearly && !draft.allDay && draft.endTime && draft.endTime <= draft.startTime) {
              toast.error('结束时间需晚于开始时间')
              return
            }
            save.mutate()
          }}
        >
          <Input
            value={draft.title}
            onChange={(change) => setDraft({ ...draft, title: change.target.value })}
            placeholder="标题"
            aria-label="标题"
          />
          <div className="grid grid-cols-2 gap-2">
            <Select
              value={draft.kind}
              onValueChange={(value) => {
                const kind = value as Kind
                setDraft({
                  ...draft,
                  kind,
                  repeatYearly: kind === 'event' && draft.repeatYearly,
                  countdown: kind === 'birthday' ? false : draft.countdown,
                  countdownType: !draft.countdown && kind !== 'birthday'
                    ? (kind === 'todo' ? 'todo' : 'reminder')
                    : draft.countdownType,
                })
              }}
            >
              <SelectTrigger aria-label="类型">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="event">日程</SelectItem>
                <SelectItem value="todo">待办</SelectItem>
                <SelectItem value="birthday">生日</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={draft.calendar}
              onValueChange={(calendar) => {
                const next = calendar as CalendarKind
                setDraft({
                  ...draft,
                  calendar: next,
                  day: Math.min(draft.day, repeatDayLimit(draft.month, next)),
                })
              }}
            >
              <SelectTrigger aria-label="历法">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="gregorian">公历</SelectItem>
                <SelectItem value="lunar">农历</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {draft.kind === 'event' && draft.calendar === 'gregorian' && (
            <label className="flex items-center justify-between gap-3 text-sm">
              每年重复
              <Switch checked={draft.repeatYearly} onCheckedChange={(repeatYearly) => setDraft({ ...draft, repeatYearly })} />
            </label>
          )}
          {yearly ? (
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="number"
                min={1}
                max={12}
                value={draft.month}
                aria-label="月"
                onChange={(change) => {
                  const month = Number(change.target.value)
                  setDraft({ ...draft, month, day: Math.min(draft.day, repeatDayLimit(month, draft.calendar)) })
                }}
              />
              <Input
                type="number"
                min={1}
                max={maxDay}
                value={draft.day}
                aria-label="日"
                onChange={(change) => setDraft({ ...draft, day: Number(change.target.value) })}
              />
            </div>
          ) : (
            <>
              <Input
                type="date"
                value={draft.date}
                aria-label="日期"
                onChange={(change) => setDraft({ ...draft, date: change.target.value })}
              />
              <div className="grid gap-2">
                <label className="flex items-center justify-between text-sm">
                  全天
                  <Switch
                    checked={draft.allDay}
                    onCheckedChange={(allDay) =>
                      setDraft({
                        ...draft,
                        allDay,
                        startTime: allDay ? '' : (draft.startTime || '09:00'),
                        endTime: allDay ? '' : draft.endTime,
                      })
                    }
                    aria-label="全天"
                  />
                </label>
                {!draft.allDay && (
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="time"
                      value={draft.startTime}
                      aria-label="开始时间"
                      onChange={(change) => setDraft({ ...draft, startTime: change.target.value })}
                    />
                    <Input
                      type="time"
                      value={draft.endTime}
                      aria-label="结束时间"
                      onChange={(change) => setDraft({ ...draft, endTime: change.target.value })}
                    />
                  </div>
                )}
              </div>
            </>
          )}
          {!yearly && (
            <div className="flex flex-col gap-2.5 rounded-xl border bg-muted/25 p-3">
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>
                  <span className="block font-medium">在首页展示</span>
                  <span className="block text-xs text-muted-foreground">选择节日、待办或提醒样式</span>
                </span>
                <Switch
                  checked={draft.countdown}
                  onCheckedChange={(countdown) => setDraft({ ...draft, countdown })}
                  aria-label="在首页展示"
                />
              </label>
              {draft.countdown && (
                <div className="grid gap-2.5">
                  <div className="grid gap-1.5">
                    <span className="text-xs text-muted-foreground">展示类型</span>
                    <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="首页展示类型">
                      {COUNTDOWN_TYPE_OPTIONS.map((option) => {
                        const active = draft.countdownType === option.value
                        const Icon = countdownIcons[option.value]
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={active}
                            className={
                              active
                                ? 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-primary bg-primary px-2 py-1.5 text-xs font-medium text-primary-foreground'
                                : 'inline-flex items-center justify-center gap-1.5 rounded-lg border bg-background px-2 py-1.5 text-xs hover:border-primary/40'
                            }
                            onClick={() => setDraft({ ...draft, countdownType: option.value })}
                          >
                            <Icon className="size-3.5" />
                            {option.label}
                          </button>
                        )
                      })}
                    </div>
                    <span className="text-[12px] text-muted-foreground">{typeHint}</span>
                  </div>
                  {draft.countdownType === 'festival' ? (
                    <div className="grid gap-1.5">
                      <span className="text-xs text-muted-foreground">主题色</span>
                      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="节日主题色">
                        {COUNTDOWN_TONE_OPTIONS.map((tone) => {
                          const active = draft.countdownTone === tone.value
                          return (
                            <button
                              key={tone.value}
                              type="button"
                              aria-label={tone.label}
                              title={tone.label}
                              aria-pressed={active}
                              className={
                                active
                                  ? 'size-6 rounded-full ring-2 ring-foreground ring-offset-2 ring-offset-background'
                                  : 'size-6 rounded-full border border-black/10 transition-transform hover:scale-110 dark:border-white/15'
                              }
                              style={{ backgroundColor: tone.swatch }}
                              onClick={() => setDraft({ ...draft, countdownTone: tone.value })}
                            />
                          )
                        })}
                        <span className="text-[12px] text-muted-foreground">{toneLabel}</span>
                      </div>
                      <span className="text-[12px] text-muted-foreground">标题会作为首页文案，提前 7 天出现，当天结束后收起。</span>
                    </div>
                  ) : (
                    <div className="grid gap-1.5">
                      <span className="text-xs text-muted-foreground">提醒档位（可多选）</span>
                      <div className="flex flex-wrap gap-1.5">
                        {reminderOptions.map(([minutes, label]) => {
                          const active = draft.reminderMinutes.includes(minutes)
                          return (
                            <button
                              key={minutes}
                              type="button"
                              aria-pressed={active}
                              className={
                                active
                                  ? 'rounded-full border border-primary bg-primary px-2.5 py-1 text-xs text-primary-foreground'
                                  : 'rounded-full border bg-background px-2.5 py-1 text-xs hover:border-primary/40'
                              }
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  reminderMinutes: active
                                    ? draft.reminderMinutes.filter((value) => value !== minutes)
                                    : [...draft.reminderMinutes, minutes].sort((a, b) => b - a),
                                })
                              }
                            >
                              {label}
                            </button>
                          )
                        })}
                      </div>
                      <span className="text-[12px] text-muted-foreground">从最早一档开始显示，进入更近的档位时会强化提醒。</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {isAdmin && !event && !publicOnly && (
            <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
              公开给所有人
              <Switch
                checked={draft.isPublic}
                onCheckedChange={(isPublic) => setDraft({ ...draft, isPublic })}
                aria-label="公开给所有人"
              />
            </label>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" disabled={save.isPending || !draft.title.trim()}>
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function emptyDraft(initialDate?: string): Draft {
  const date = initialDate ?? todayInputValue()
  return {
    title: '',
    notes: '',
    kind: 'event',
    repeatYearly: false,
    allDay: true,
    startTime: '',
    endTime: '',
    calendar: 'gregorian',
    date,
    month: Number(date.slice(5, 7)) || 1,
    day: Number(date.slice(8, 10)) || 1,
    isPublic: false,
    countdown: false,
    countdownType: 'reminder',
    countdownTone: 'gold',
    reminderMinutes: [1440],
  }
}

function draftFromEvent(event: CalendarEvent): Draft {
  const date = event.eventDate || todayInputValue()
  return {
    title: event.title,
    notes: event.notes,
    kind: event.kind,
    repeatYearly: event.repeatYearly && event.kind !== 'birthday' && event.calendar === 'gregorian',
    allDay: event.allDay,
    startTime: event.startTime,
    endTime: event.endTime,
    calendar: event.calendar,
    date,
    month: event.month || 1,
    day: event.day || 1,
    isPublic: event.ownerId == null,
    countdown: event.countdown ?? false,
    countdownType: event.countdown ? resolveCountdownType(event) : (event.kind === 'todo' ? 'todo' : 'reminder'),
    countdownTone: resolveCountdownTone(event.countdownTone),
    reminderMinutes:
      event.reminderMinutes?.length > 0
        ? [...event.reminderMinutes].sort((a, b) => b - a)
        : [event.remindBeforeMinutes || 1440],
  }
}

function todayInputValue() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function repeatDayLimit(month: number, calendar: CalendarKind) {
  if (calendar === 'lunar') return 30
  return new Date(2000, month, 0).getDate()
}
