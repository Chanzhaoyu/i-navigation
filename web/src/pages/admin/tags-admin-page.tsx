import { DndContext, closestCenter } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDelete } from '@/components/confirm-delete'
import { SortableTag } from '@/components/sortable-tag'
import { reorderById, useSortableSensors } from '@/components/sortable'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { queryClient, queryKeys } from '@/lib/query'
import type { Tag } from '@/lib/types'
import { TagDialog } from '@/pages/me-page'

export function TagsAdminPage() {
  const sensors = useSortableSensors()
  const tags = useQuery({ queryKey: queryKeys.adminTags, queryFn: api.adminTags })
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Tag | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Tag | null>(null)
  const saveOrder = useMutation({
    mutationFn: (next: Tag[]) => api.reorderAdminTags(next.map((tag) => tag.id)),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.adminTags }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tagsAll }),
      ])
      toast.success('标签顺序已保存')
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const rows = saveOrder.isPending ? saveOrder.variables : (tags.data ?? [])
  const nameOf = (id: string | number) => rows.find((tag) => tag.id === id)?.name ?? '标签'
  const positionOf = (id: string | number) => rows.findIndex((tag) => tag.id === id) + 1
  return (
    <div className="max-w-3xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">拖动标签调整首页常用入口的顺序。</p>
        <Button
          onClick={() => {
            setEditing(null)
            setOpen(true)
          }}
        >
          新建公开标签
        </Button>
      </div>
      {tags.isLoading && <Skeleton className="h-20 rounded-xl" />}
      {tags.isError && (
        <div className="interior-panel flex flex-wrap items-center gap-2 p-4 text-sm" role="alert">
          <p>暂时无法读取公开标签。</p>
          <Button variant="outline" size="sm" onClick={() => void tags.refetch()}>重试</Button>
        </div>
      )}
      {tags.isSuccess && rows.length === 0 && (
        <p className="interior-panel p-5 text-sm text-muted-foreground">还没有公开标签。</p>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        accessibility={{
          screenReaderInstructions: { draggable: '按空格拿起，使用上下方向键调整位置，再按空格放下；按 Escape 取消。' },
          announcements: {
            onDragStart: ({ active }) => `已拿起「${nameOf(active.id)}」。`,
            onDragOver: ({ active, over }) => over ? `「${nameOf(active.id)}」移到第 ${positionOf(over.id)} 项。` : undefined,
            onDragEnd: ({ active, over }) => over ? `「${nameOf(active.id)}」放在第 ${positionOf(over.id)} 项。` : '顺序未改变。',
            onDragCancel: () => '已取消排序。',
          },
        }}
        onDragEnd={(event) => {
          if (saveOrder.isPending) return
          const next = reorderById(rows, event)
          if (next) saveOrder.mutate(next)
        }}
      >
        <SortableContext items={rows.map((tag) => tag.id)} strategy={verticalListSortingStrategy}>
          <ul hidden={!rows.length} className="divide-y rounded-2xl border bg-card text-sm" aria-label="公开标签" aria-busy={saveOrder.isPending}>
            {rows.map((tag) => (
              <SortableTag
                key={tag.id}
                tag={tag}
                disabled={rows.length < 2}
                onEdit={() => { setEditing(tag); setOpen(true) }}
                onDelete={() => setPendingDelete(tag)}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      {open && (
        <TagDialog
          key={editing?.id ?? 'new'}
          open
          tag={editing}
          onOpenChange={setOpen}
          mine={false}
        />
      )}
      <ConfirmDelete
        open={pendingDelete != null}
        title={`删除公开标签「${pendingDelete?.name ?? ''}」？`}
        description="所有访客都会失去这个顶栏标签，不能恢复。"
        onOpenChange={(next) => !next && setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          void api
            .deleteAdminTag(pendingDelete.id)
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
