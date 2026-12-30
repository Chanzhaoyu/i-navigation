import { useMutation, useQuery } from '@tanstack/react-query'
import { CalendarDays, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDelete } from '@/components/confirm-delete'
import { EventEditorDialog } from '@/components/event-editor-dialog'
import { FeedsManager } from '@/components/feeds-manager'
import { ManagementRowActions } from '@/components/management-row-actions'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { COUNTDOWN_TYPE_LABEL, resolveCountdownType } from '@/lib/countdown'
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
    <div className="flex flex-col gap-4">
      <section className="interior-panel flex flex-col gap-3 p-4 sm:p-5">
        <div className="management-panel-heading">
          <div>
            <h2 className="text-sm font-semibold">公开日程</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">所有人可见的日程，可设置每年重复与首页倒计时。</p>
          </div>
          {events.data?.length !== 0 && (
            <Button size="sm" onClick={() => setEditor({ event: null })}><Plus data-icon="inline-start" />新建公开日程</Button>
          )}
        </div>
        {events.isLoading && <Skeleton className="h-16" />}
        {events.isError && (
          <Alert variant="destructive" role="alert">
            <TriangleAlert aria-hidden />
            <AlertTitle>公开日程没有加载出来</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center gap-2">
              访客的日历和首页倒计时仍显示上一次的内容。
              <Button variant="outline" size="sm" onClick={() => void events.refetch()}>重试</Button>
            </AlertDescription>
          </Alert>
        )}
        {events.data?.length === 0 && (
          <div className="mt-2">
            <Empty className="border-0 py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon"><CalendarDays aria-hidden /></EmptyMedia>
                <EmptyTitle>还没有公开日程</EmptyTitle>
                <EmptyDescription>公开日程会出现在所有访客的日历里，也可以开启首页倒计时。</EmptyDescription>
              </EmptyHeader>
              <Button size="sm" onClick={() => setEditor({ event: null })}>
                <Plus data-icon="inline-start" />新建公开日程
              </Button>
            </Empty>
          </div>
        )}
        {(events.data?.length ?? 0) > 0 && (
          <ul className="management-list mt-1" aria-label="公开日程">
            {events.data?.map((event) => (
              <li key={event.id} className="management-list-row">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-muted-foreground">
                  <CalendarDays className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{event.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {event.eventDate || `${event.calendar === 'lunar' ? '农历' : '公历'} ${event.month} 月 ${event.day} 日`}
                    {event.repeatYearly && ' · 每年重复'}
                    {event.countdown && ` · 首页${COUNTDOWN_TYPE_LABEL[resolveCountdownType(event)]}`}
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
        )}
      </section>
      <section className="interior-panel flex flex-col gap-3 p-4 sm:p-5">
        <div>
          <h2 className="text-sm font-semibold">节假日订阅</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">内置中国节假日日历，也可以再加外部 ICS 地址。</p>
        </div>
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
