import { DndContext, closestCenter, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'

import { SortableTag } from '@/components/sortable-tag'
import { reorderById, useSortableSensors } from '@/components/sortable'
import type { Tag } from '@/lib/types'

export default function SortableTagList({ rows, pending, onReorder, onEdit, onDelete }: {
  rows: Tag[]
  pending: boolean
  onReorder: (next: Tag[]) => void
  onEdit: (tag: Tag) => void
  onDelete: (tag: Tag) => void
}) {
  const sensors = useSortableSensors()
  const nameOf = (id: string | number) => rows.find((tag) => tag.id === id)?.name ?? '标签'
  const positionOf = (id: string | number) => rows.findIndex((tag) => tag.id === id) + 1

  function onDragEnd(event: DragEndEvent) {
    if (pending) return
    const next = reorderById(rows, event)
    if (next) onReorder(next)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{
        screenReaderInstructions: { draggable: '按空格拿起，使用上下方向键调整位置，再按空格放下；按 Escape 取消。' },
        announcements: {
          onDragStart: ({ active }) => `已拿起「${nameOf(active.id)}」。`,
          onDragOver: ({ active, over }) => (over ? `「${nameOf(active.id)}」移到第 ${positionOf(over.id)} 项。` : undefined),
          onDragEnd: ({ active, over }) => (over ? `「${nameOf(active.id)}」放在第 ${positionOf(over.id)} 项。` : '顺序未改变。'),
          onDragCancel: () => '已取消排序。',
        },
      }}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={rows.map((tag) => tag.id)} strategy={verticalListSortingStrategy}>
        <ul className="management-list interior-panel px-3 py-1 text-sm" aria-label="公开标签" aria-busy={pending}>
          {rows.map((tag) => (
            <SortableTag
              key={tag.id}
              tag={tag}
              disabled={rows.length < 2}
              onEdit={() => onEdit(tag)}
              onDelete={() => onDelete(tag)}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  )
}
