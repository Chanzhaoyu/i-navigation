import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Pencil, Trash2 } from 'lucide-react'

import { ManagementRowActions } from '@/components/management-row-actions'
import { AppIcon } from '@/components/site-icon'
import { Button } from '@/components/ui/button'
import type { Tag } from '@/lib/types'
import { cn } from '@/lib/utils'

export function SortableTag({ tag, onEdit, onDelete, disabled = false }: {
  tag: Tag
  onEdit: () => void
  onDelete: () => void
  disabled?: boolean
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: tag.id, disabled })
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn('relative flex min-w-0 items-center gap-2 px-3 py-2 motion-reduce:transition-none!', isDragging && 'z-10 rounded-lg bg-card shadow-sm')}>
      <Button
        ref={setActivatorNodeRef}
        type="button"
        variant="ghost"
        size="icon-sm"
        className={cn('touch-none cursor-grab text-muted-foreground select-none', isDragging && 'cursor-grabbing')}
        disabled={disabled}
        {...attributes}
        {...listeners}
        aria-label={`拖动 ${tag.name} 排序`}
      >
        <GripVertical />
      </Button>
      <AppIcon name={tag.name} icon={tag.icon || 'favicon'} url={tag.url} className="size-7 rounded-lg text-sm" />
      <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-2">
        <span className="block truncate text-sm font-medium">{tag.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{tag.url}</span>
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
