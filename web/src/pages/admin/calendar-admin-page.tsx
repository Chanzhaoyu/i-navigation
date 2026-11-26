import { useMutation, useQuery } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDelete } from '@/components/confirm-delete'
import { EventEditorDialog } from '@/components/event-editor-dialog'
import { FeedsManager } from '@/components/feeds-manager'
import { ManagementRowActions } from '@/components/management-row-actions'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { queryClient, queryKeys } from '@/lib/query'
import type { CalendarEvent } from '@/lib/types'

export function CalendarAdminPage() {
  const events = useQuery({ queryKey: queryKeys.adminEvents, queryFn: api.adminEvents })
  const [editor, setEditor] = useState<{ event: CalendarEvent | null } | null>(null)
  const [pendingEvent, setPendingEvent] = useState<CalendarEvent | null>(null)
  const remove = useMutation({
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
  })

  return (
    <div className="max-w-5xl space-y-4">
      <section className="interior-panel space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">公开日程</h2>
          <Button onClick={() => setEditor({ event: null })}><Plus aria-hidden />新建公开日程</Button>
        </div>
        {events.isLoading && <Skeleton className="h-16" />}
        {events.isError && (
          <div className="flex flex-wrap items-center gap-2 text-sm" role="alert">
            <p>暂时无法读取公开日程。</p>
            <Button variant="outline" size="sm" onClick={() => void events.refetch()}>重试</Button>
          </div>
        )}
        {events.data?.length === 0 && <p className="py-3 text-sm text-muted-foreground">还没有公开日程。</p>}
        <ul className="divide-y text-sm">
          {events.data?.map((event) => (
            <li key={event.id} className="flex items-center gap-2 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="break-words font-medium">{event.title}</p>
                <p className="text-xs text-muted-foreground">
                  {event.eventDate || `${event.calendar === 'lunar' ? '农历' : '公历'} ${event.month} 月 ${event.day} 日`}
                  {event.repeatYearly && ' · 每年重复'}
                </p>
              </div>
              <ManagementRowActions
                label={event.title}
                actions={[
                  { label: '编辑', icon: Pencil, onSelect: () => setEditor({ event }) },
                  { label: '删除', icon: Trash2, onSelect: () => setPendingEvent(event), destructive: true, disabled: remove.isPending },
                ]}
              />
            </li>
          ))}
        </ul>
      </section>
      <section className="interior-panel space-y-3 p-5">
        <h2 className="font-semibold">节假日订阅</h2>
        <FeedsManager help />
      </section>
      {editor && (
        <EventEditorDialog
          key={editor.event?.id ?? 'new'}
          open
          event={editor.event}
          isAdmin
          publicOnly
          onOpenChange={(open) => !open && setEditor(null)}
        />
      )}
      <ConfirmDelete
        open={pendingEvent != null}
        title={`删除公开日程「${pendingEvent?.title ?? ''}」？`}
        description="所有访客的日历和首页倒计时会同步移除，不能恢复。"
        onOpenChange={(open) => !open && setPendingEvent(null)}
        onConfirm={() => pendingEvent && remove.mutate(pendingEvent.id)}
      />
    </div>
  )
}
