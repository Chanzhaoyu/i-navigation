import { createSignal, For } from 'solid-js'
import { useMutation } from '@tanstack/solid-query'

import { toast } from '@/components/ui/toast'

import { ConfirmDelete } from '@/components/confirm-delete'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { useAppQuery, queryClient, queryKeys } from '@/lib/query'
import type { CalendarFeed } from '@/lib/types'

export function FeedsManager(props: { help?: boolean }) {
  const feeds = useAppQuery(() => ({ queryKey: queryKeys.feeds, queryFn: api.feeds }))
  const [name, setName] = createSignal('')
  const [url, setUrl] = createSignal('')
  const [pendingFeed, setPendingFeed] = createSignal<CalendarFeed | null>(null)
  const create = useMutation(() => ({
    mutationFn: () => api.createFeed({ name: name(), url: url(), kind: 'ics' }),
    onSuccess: async (feed) => {
      setName('')
      setUrl('')
      if (feed.lastError) toast.warning(`订阅已添加，但首次同步失败：${feed.lastError}`)
      else toast.success('订阅已添加并完成同步')
      await queryClient.invalidateQueries({ queryKey: queryKeys.feeds })
      await queryClient.invalidateQueries({ queryKey: queryKeys.calendarAll })
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  const sync = useMutation(() => ({
    mutationFn: api.syncFeed,
    onSuccess: async () => {
      toast.success('已同步')
      await queryClient.invalidateQueries({ queryKey: queryKeys.feeds })
      await queryClient.invalidateQueries({ queryKey: queryKeys.calendarAll })
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  return (
    <div class="space-y-3">
      {(props.help ?? false) && (
        <p class="text-sm text-muted-foreground">
          中国节假日默认用 NateScarlet/holiday-cn。也可以再加 ICS 地址；新增后会立即同步。
        </p>
      )}
      <form
        class="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(event) => {
          event.preventDefault()
          create.mutate()
        }}
      >
        <Input
          value={name()}
          onValueChange={setName}
          placeholder="名称"
          aria-label="订阅名称"
          required
        />
        <Input
          value={url()}
          onValueChange={setUrl}
          placeholder="https://"
          aria-label="订阅地址"
          required
        />
        <Button type="submit" disabled={create.isPending}>
          添加 ICS
        </Button>
      </form>
      <ul class="space-y-2 text-sm">
        <For each={(feeds.data ?? [])} keyed={(feed) => feed.id}>{(feed) => (
          <li class="flex items-center gap-2 border-b py-2 last:border-0">
            <span class="min-w-0 flex-1 truncate">
              {feed().name} · {feed().kind}
              {feed().builtin ? ' · 内置' : ''}
              {feed().lastError ? ` · ${feed().lastError}` : ''}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={sync.isPending && sync.variables === feed().id}
              onClick={() => sync.mutate(feed().id)}
            >
              同步
            </Button>
            {!feed().builtin && (
              <Button variant="ghost" size="sm" onClick={() => setPendingFeed(feed())}>
                删除
              </Button>
            )}
          </li>
        )}</For>
      </ul>
      <ConfirmDelete
        open={pendingFeed() != null}
        title={`删除订阅「${pendingFeed()?.name ?? ''}」？`}
        description="已经同步到日历的该订阅事件会一起移除，不能恢复。"
        onOpenChange={(open) => !open && setPendingFeed(null)}
        onConfirm={() => {
          const record = pendingFeed()
          if (!record) return
          void api
            .deleteFeed(record.id)
            .then(async () => {
              setPendingFeed(null)
              toast.success('订阅已删除')
              await queryClient.invalidateQueries({ queryKey: queryKeys.feeds })
              await queryClient.invalidateQueries({ queryKey: queryKeys.calendarAll })
            })
            .catch((error: Error) => toast.error(error.message))
        }}
      />
    </div>
  )
}

export function FeedsDialog(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>节假日订阅</DialogTitle>
        </DialogHeader>
        <FeedsManager />
      </DialogContent>
    </Dialog>
  )
}
