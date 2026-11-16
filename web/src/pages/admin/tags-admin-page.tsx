import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDelete } from '@/components/confirm-delete'
import { AppIcon } from '@/components/site-icon'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { queryClient, queryKeys } from '@/lib/query'
import type { Tag } from '@/lib/types'
import { TagDialog } from '@/pages/me-page'

export function TagsAdminPage() {
  const tags = useQuery({ queryKey: queryKeys.adminTags, queryFn: api.adminTags })
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Tag | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Tag | null>(null)
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="flex justify-end">
        <Button
          onClick={() => {
            setEditing(null)
            setOpen(true)
          }}
        >
          新建公开标签
        </Button>
      </div>
      <ul className="rounded-2xl border bg-card text-sm">
        {(tags.data ?? []).map((tag) => (
          <li key={tag.id} className="flex items-center gap-2 border-b px-4 py-2 last:border-0">
            <AppIcon name={tag.name} icon={tag.icon || 'favicon'} url={tag.url} className="size-7 rounded-lg text-sm" />
            <span>{tag.name}</span>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{tag.url}</span>
            <button
              type="button"
              className="text-sm"
              onClick={() => {
                setEditing(tag)
                setOpen(true)
              }}
            >
              编辑
            </button>
            <button type="button" className="text-destructive" onClick={() => setPendingDelete(tag)}>
              删除
            </button>
          </li>
        ))}
      </ul>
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
