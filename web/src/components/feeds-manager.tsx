import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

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
import { isHttpUrl } from '@/lib/format'
import { queryClient, queryKeys } from '@/lib/query'
import type { CalendarFeed } from '@/lib/types'

export function FeedsManager({ help = false }: { help?: boolean }) {
  const feeds = useQuery({ queryKey: queryKeys.feeds, queryFn: api.feeds })
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [pendingFeed, setPendingFeed] = useState<CalendarFeed | null>(null)
  const create = useMutation({
    mutationFn: () => api.createFeed({ name: name.trim(), url: url.trim(), kind: 'ics' }),
    onSuccess: async (feed) => {
      setName('')
      setUrl('')
      setError('')
      if (feed.lastError) toast.warning(`订阅已添加，但首次同步失败：${feed.lastError}`)
      else toast.success('订阅已添加并完成同步')
      await queryClient.invalidateQueries({ queryKey: queryKeys.feeds })
      await queryClient.invalidateQueries({ queryKey: queryKeys.calendarAll })
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const sync = useMutation({
    mutationFn: api.syncFeed,
    onSuccess: async () => {
      toast.success('已同步')
      await queryClient.invalidateQueries({ queryKey: queryKeys.feeds })
      await queryClient.invalidateQueries({ queryKey: queryKeys.calendarAll })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div className="flex flex-col gap-3">
      {help && (
        <p className="text-sm text-muted-foreground">
          中国节假日默认用 NateScarlet/holiday-cn。也可以再加 ICS 地址；新增后会立即同步。
        </p>
      )}
      <form
        className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim()) {
            setError('请填写订阅名称')
            return
          }
          if (!isHttpUrl(url.trim())) {
            setError('请填写完整的 http:// 或 https:// 地址')
            return
          }
          setError('')
          create.mutate()
        }}
      >
        <Input
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            setError('')
          }}
          placeholder="名称"
          aria-label="订阅名称"
          aria-invalid={Boolean(error) && !name.trim()}
        />
        <Input
          value={url}
          onChange={(event) => {
            setUrl(event.target.value)
            setError('')
          }}
          placeholder="https://"
          aria-label="订阅地址"
          inputMode="url"
          aria-invalid={Boolean(error) && !isHttpUrl(url.trim())}
        />
        <Button type="submit" disabled={create.isPending}>
          添加 ICS
        </Button>
        {error && <p role="alert" className="text-sm text-destructive sm:col-span-3">{error}</p>}
      </form>
      {feeds.isLoading ? (
        <p role="status" className="text-sm text-muted-foreground">正在读取订阅…</p>
      ) : feeds.isError ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm" role="alert">
          <span className="text-muted-foreground">暂时无法读取订阅列表。</span>
          <Button variant="outline" size="sm" onClick={() => void feeds.refetch()}>重试</Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-2 text-sm">
          {(feeds.data ?? []).map((feed) => (
            <li key={feed.id} className="flex items-center gap-2 border-b py-2 last:border-0">
              <span className="min-w-0 flex-1 truncate">
                {feed.name} · {feed.kind}
                {feed.builtin ? ' · 内置' : ''}
                {feed.lastError ? ` · ${feed.lastError}` : ''}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={sync.isPending && sync.variables === feed.id}
                onClick={() => sync.mutate(feed.id)}
              >
                同步
              </Button>
              {!feed.builtin && (
                <Button variant="ghost" size="sm" onClick={() => setPendingFeed(feed)}>
                  删除
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDelete
        open={pendingFeed != null}
        title={`删除订阅「${pendingFeed?.name ?? ''}」？`}
        description="已经同步到日历的该订阅事件会一起移除，不能恢复。"
        onOpenChange={(open) => !open && setPendingFeed(null)}
        onConfirm={() => {
          if (!pendingFeed) return
          void api
            .deleteFeed(pendingFeed.id)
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

export function FeedsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>节假日订阅</DialogTitle>
        </DialogHeader>
        <FeedsManager />
      </DialogContent>
    </Dialog>
  )
}
