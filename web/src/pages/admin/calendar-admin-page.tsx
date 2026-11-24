import { Show, createSignal, For } from 'solid-js'
import { useMutation } from '@tanstack/solid-query'
import { Pencil, Plus, Trash2 } from '@lucide/solid'

import { toast } from '@/components/ui/toast'

import { ConfirmDelete } from '@/components/confirm-delete'
import { EventEditorDialog } from '@/components/event-editor-dialog'
import { FeedsManager } from '@/components/feeds-manager'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { useAppQuery, queryClient, queryKeys } from '@/lib/query'
import type { CalendarEvent } from '@/lib/types'

export function CalendarAdminPage() {
  const events = useAppQuery(() => ({ queryKey: queryKeys.adminEvents, queryFn: api.adminEvents }))
  const [editor, setEditor] = createSignal<{ event: CalendarEvent | null } | null>(null)
  const [pendingEvent, setPendingEvent] = createSignal<CalendarEvent | null>(null)
  const remove = useMutation(() => ({
    mutationFn: api.deleteAdminEvent,
    onSuccess: async () => {
      setPendingEvent(null)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.adminEvents }),
        queryClient.invalidateQueries({ queryKey: queryKeys.calendarAll }),
        queryClient.invalidateQueries({ queryKey: queryKeys.countdowns }),
        queryClient.invalidateQueries({ queryKey: queryKeys.widgetData }),
      ])
      toast.success('日程已删除')
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  return (
    <div class="max-w-3xl space-y-4">
      <section class="interior-panel space-y-3 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="font-semibold">公开日程</h2>
          <Button onClick={() => setEditor({ event: null })}><Plus aria-hidden="true" />新建公开日程</Button>
        </div>
        {events.isLoading && <Skeleton class="h-16" />}
        {events.isError && (
          <div class="flex flex-wrap items-center gap-2 text-sm" role="alert">
            <p>暂时无法读取公开日程。</p>
            <Button variant="outline" size="sm" onClick={() => void events.refetch()}>重试</Button>
          </div>
        )}
        {events.data?.length === 0 && <p class="py-3 text-sm text-muted-foreground">还没有公开日程。</p>}
        <ul class="divide-y text-sm">
          <For each={events.data} keyed={(event) => event.id}>{(event) => (
            <li class="flex items-center gap-2 py-2.5">
              <div class="min-w-0 flex-1">
                <p class="break-words font-medium">{event().title}</p>
                <p class="text-xs text-muted-foreground">
                  {event().eventDate || `${event().calendar === 'lunar' ? '农历' : '公历'} ${event().month} 月 ${event().day} 日`}
                  {event().repeatYearly && ' · 每年重复'}
                </p>
              </div>
              <Button variant="ghost" size="icon-sm" aria-label={`编辑 ${event().title}`} onClick={() => setEditor({ event: event() })}><Pencil /></Button>
              <Button variant="ghost" size="icon-sm" aria-label={`删除 ${event().title}`} disabled={remove.isPending} onClick={() => setPendingEvent(event())}><Trash2 /></Button>
            </li>
          )}</For>
        </ul>
      </section>
      <section class="interior-panel space-y-3 p-4">
        <h2 class="font-semibold">节假日订阅</h2>
        <FeedsManager help />
      </section>
      <Show when={editor()} keyed>{(currentEditor) => (
        <EventEditorDialog
          open
          event={currentEditor.event}
          isAdmin
          publicOnly
          onOpenChange={(open) => !open && setEditor(null)}
        />
        )}</Show>
      <ConfirmDelete
        open={pendingEvent() != null}
        title={`删除公开日程「${pendingEvent()?.title ?? ''}」？`}
        description="所有访客的日历和首页倒计时会同步移除，不能恢复。"
        onOpenChange={(open) => !open && setPendingEvent(null)}
        onConfirm={() => { const record = pendingEvent(); if (record) void remove.mutate(record.id) }}
      />
    </div>
  )
}
