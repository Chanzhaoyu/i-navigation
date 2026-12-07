import { useMutation, useQuery } from '@tanstack/react-query'
import { Plus, Tag as TagIcon, TriangleAlert } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { toast } from 'sonner'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { TagDialog } from '@/components/tag-dialog'
import { ConfirmDelete } from '@/components/confirm-delete'
import { ManagementHeadingActions } from '@/components/management-layout'
import { api } from '@/lib/api'
import { queryClient, queryKeys } from '@/lib/query'
import type { Tag } from '@/lib/types'

const SortableTagList = lazy(() => import('@/components/sortable-tag-list'))

export function TagsAdminPage() {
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

  return (
    <div className="flex flex-col gap-4">
      <ManagementHeadingActions>
        <Button onClick={() => { setEditing(null); setOpen(true) }}>
          <Plus data-icon="inline-start" />新建公开标签
        </Button>
      </ManagementHeadingActions>

      {tags.isLoading && <Skeleton className="h-20 rounded-xl" />}
      {tags.isError && (
        <Alert variant="destructive" role="alert">
          <TriangleAlert aria-hidden />
          <AlertTitle>公开标签没有加载出来</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-2">
            首页顶栏的常用入口会保持上一次的内容。
            <Button variant="outline" size="sm" onClick={() => void tags.refetch()}>重试</Button>
          </AlertDescription>
        </Alert>
      )}
      {tags.isSuccess && rows.length === 0 && (
        <div className="interior-panel">
          <Empty className="border-0 py-14">
            <EmptyHeader>
              <EmptyMedia variant="icon"><TagIcon aria-hidden /></EmptyMedia>
              <EmptyTitle>还没有公开标签</EmptyTitle>
              <EmptyDescription>公开标签会以胶囊形式出现在首页顶栏，适合放最常去的几个入口。</EmptyDescription>
            </EmptyHeader>
            <Button size="sm" onClick={() => { setEditing(null); setOpen(true) }}>
              <Plus data-icon="inline-start" />新建公开标签
            </Button>
          </Empty>
        </div>
      )}

      {rows.length > 0 && (
        <Suspense fallback={<TagListSkeleton count={rows.length} />}>
          <SortableTagList
            rows={rows}
            pending={saveOrder.isPending}
            onReorder={(next) => saveOrder.mutate(next)}
            onEdit={(tag) => { setEditing(tag); setOpen(true) }}
            onDelete={setPendingDelete}
          />
        </Suspense>
      )}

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

function TagListSkeleton({ count }: { count: number }) {
  return (
    <ul className="management-list interior-panel px-3 py-1" aria-hidden>
      {Array.from({ length: Math.min(count, 6) }, (_, index) => (
        <li key={index} className="management-list-row">
          <Skeleton className="size-7 rounded-md" />
          <Skeleton className="size-8 rounded-lg" />
          <div className="flex flex-1 flex-col gap-1">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-2.5 w-40" />
          </div>
        </li>
      ))}
    </ul>
  )
}
