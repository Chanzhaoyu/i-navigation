import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDelete } from '@/components/confirm-delete'
import { FeedsManager } from '@/components/feeds-manager'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { queryClient, queryKeys } from '@/lib/query'

export function CalendarAdminPage() {
  const events = useQuery({ queryKey: queryKeys.adminEvents, queryFn: api.adminEvents })
  const [title, setTitle] = useState('团队例会')
  const [date, setDate] = useState(todayInputValue)
  const [pendingEvent, setPendingEvent] = useState<{ id: number; title: string } | null>(null)
  const createEvent = useMutation({
    mutationFn: () =>
      api.createAdminEvent({
        title,
        kind: 'event',
        eventDate: date,
        allDay: true,
        calendar: 'gregorian',
        month: Number(date.slice(5, 7)),
        day: Number(date.slice(8, 10)),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminEvents })
      await queryClient.invalidateQueries({ queryKey: queryKeys.calendarAll })
      await queryClient.invalidateQueries({ queryKey: queryKeys.countdowns })
      await queryClient.invalidateQueries({ queryKey: queryKeys.widgetData })
    },
    onError: (error: Error) => toast.error(error.message),
  })
  function removeEvent(id: number) {
    void api
      .deleteAdminEvent(id)
      .then(async () => {
        toast.success('日程已删除')
        await queryClient.invalidateQueries({ queryKey: queryKeys.adminEvents })
        await queryClient.invalidateQueries({ queryKey: queryKeys.calendarAll })
        await queryClient.invalidateQueries({ queryKey: queryKeys.countdowns })
        await queryClient.invalidateQueries({ queryKey: queryKeys.widgetData })
      })
      .catch((error: Error) => toast.error(error.message))
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="font-medium">公开日程</h2>
        <form
          className="grid gap-2 md:grid-cols-[1fr_auto_auto]"
          onSubmit={(event) => {
            event.preventDefault()
            createEvent.mutate()
          }}
        >
          <Input value={title} onChange={(event) => setTitle(event.target.value)} aria-label="日程标题" required />
          <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="日程日期" required />
          <Button type="submit" disabled={createEvent.isPending}>添加</Button>
        </form>
        <ul className="text-sm">
          {(events.data ?? []).map((event) => (
            <li key={event.id} className="flex justify-between border-b py-2">
              <span>{event.title} · {event.eventDate || `${event.calendar} ${event.month}/${event.day}`}</span>
              <button
                type="button"
                className="text-destructive"
                onClick={() => setPendingEvent({ id: event.id, title: event.title })}
              >
                删除
              </button>
            </li>
          ))}
        </ul>
      </section>
      <ConfirmDelete
        open={pendingEvent != null}
        title={`删除公开日程「${pendingEvent?.title ?? ''}」？`}
        description="所有访客的日历和首页倒计时会同步移除，不能恢复。"
        onOpenChange={(next) => !next && setPendingEvent(null)}
        onConfirm={() => {
          if (!pendingEvent) return
          removeEvent(pendingEvent.id)
          setPendingEvent(null)
        }}
      />
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="font-medium">订阅</h2>
        <FeedsManager help />
      </section>
    </div>
  )
}

function todayInputValue() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}
