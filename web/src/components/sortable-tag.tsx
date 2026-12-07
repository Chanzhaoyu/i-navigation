import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Pencil, Trash2 } from 'lucide-react'

import { ManagementRowActions } from '@/components/management-row-actions'
import { AppIcon } from '@/components/site-icon'
import type { Tag } from '@/lib/types'

export function SortableTag({ tag, onEdit, onDelete, disabled = false }: {
  tag: Tag
  onEdit: () => void
  onDelete: () => void
  disabled?: boolean
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: tag.id, disabled })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="management-list-row motion-reduce:transition-none!"
      data-dragging={isDragging ? '' : undefined}
    >
      {disabled ? (
        <span className="management-drag-handle" data-placeholder aria-hidden />
      ) : (
        <button
          ref={setActivatorNodeRef}
          type="button"
          className="management-drag-handle"
          {...attributes}
          {...listeners}
          aria-label={`拖动 ${tag.name} 排序`}
        >
          <GripVertical className="size-4" />
        </button>
      )}
      <AppIcon name={tag.name} icon={tag.icon || 'favicon'} url={tag.url} className="size-8 rounded-lg text-sm" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
        <span className="truncate text-sm font-medium">{tag.name}</span>
        <span className="truncate text-xs text-muted-foreground">{tag.url}</span>
      </span>
      <ManagementRowActions
        label={tag.name}
        actions={[
          { label: '编辑', icon: Pencil, onSelect: onEdit },
          { label: '删除', icon: Trash2, onSelect: onDelete, destructive: true },
        ]}
      />
    </li>
  )
}
