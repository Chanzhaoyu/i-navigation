import { SortableList } from '@/components/sortable'
import { createSignal, createMemo, For } from 'solid-js'
import { useMutation } from '@tanstack/solid-query'

import { toast } from '@/components/ui/toast'

import { ConfirmDelete } from '@/components/confirm-delete'
import { SortableTag } from '@/components/sortable-tag'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { useAppQuery, queryClient, queryKeys } from '@/lib/query'
import type { Tag } from '@/lib/types'
import { TagDialog } from '@/pages/me-page'

export function TagsAdminPage() {
  const tags = useAppQuery(() => ({ queryKey: queryKeys.adminTags, queryFn: api.adminTags }))
  const [open, setOpen] = createSignal(false)
  const [editing, setEditing] = createSignal<Tag | null>(null)
  const [pendingDelete, setPendingDelete] = createSignal<Tag | null>(null)
  const saveOrder = useMutation(() => ({
    mutationFn: (next: Tag[]) => api.reorderAdminTags(next.map((tag) => tag.id)),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.adminTags }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tagsAll }),
      ])
      toast.success('标签顺序已保存')
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  const rows = createMemo(() => (saveOrder.isPending ? saveOrder.variables : tags.data) ?? [])
  return (
    <div class="max-w-3xl space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-sm text-muted-foreground">拖动标签调整首页常用入口的顺序。</p>
        <Button
          onClick={() => {
            setEditing(null)
            setOpen(true)
          }}
        >
          新建公开标签
        </Button>
      </div>
      {tags.isLoading && <Skeleton class="h-20 rounded-xl" />}
      {tags.isError && (
        <div class="interior-panel flex flex-wrap items-center gap-2 p-4 text-sm" role="alert">
          <p>暂时无法读取公开标签。</p>
          <Button variant="outline" size="sm" onClick={() => void tags.refetch()}>
            重试
          </Button>
        </div>
      )}
      {tags.isSuccess && rows().length === 0 && (
        <p class="interior-panel p-5 text-sm text-muted-foreground">还没有公开标签。</p>
      )}
      <SortableList
        label="公开标签排序"
        items={rows()}
        busy={saveOrder.isPending}
        onReorder={(next) => saveOrder.mutate(next)}
      >
        {(sorted) => (
          <ul
            hidden={!rows().length}
            class="divide-y rounded-2xl border bg-card text-sm"
            aria-label="公开标签"
            aria-busy={saveOrder.isPending ? 'true' : 'false'}
          >
            <For each={sorted()} keyed={(tag) => tag.id}>
              {(tag) => (
                <SortableTag
                  tag={tag()}
                  onEdit={() => {
                    setEditing(tag())
                    setOpen(true)
                  }}
                  onDelete={() => setPendingDelete(tag())}
                />
              )}
            </For>
          </ul>
        )}
      </SortableList>
      {open() && <TagDialog open tag={editing()} onOpenChange={setOpen} mine={false} />}
      <ConfirmDelete
        open={pendingDelete() != null}
        title={`删除公开标签「${pendingDelete()?.name ?? ''}」？`}
        description="所有访客都会失去这个顶栏标签，不能恢复。"
        onOpenChange={(next) => !next && setPendingDelete(null)}
        onConfirm={() => {
          const record = pendingDelete()
          if (!record) return
          void api
            .deleteAdminTag(record.id)
            .then(async () => {
              setPendingDelete(null)
              toast.success('标签已删除')
              await queryClient.invalidateQueries({ queryKey: queryKeys.adminTags })
              await queryClient.invalidateQueries({ queryKey: queryKeys.tagsAll })
            })
            .catch((error: Error) => toast.error(error.message))
        }}
      />
    </div>
  )
}
