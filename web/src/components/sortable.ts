import {
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'

export function useSortableSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
}

export function moveItem<T>(items: T[], from: number, to: number) {
  return arrayMove(items, from, to)
}

export function reorderById<T extends { id: number | string }>(items: T[], event: DragEndEvent) {
  const { active, over } = event
  if (!over || active.id === over.id) return null
  const oldIndex = items.findIndex((item) => item.id === active.id)
  const newIndex = items.findIndex((item) => item.id === over.id)
  if (oldIndex < 0 || newIndex < 0) return null
  return arrayMove(items, oldIndex, newIndex)
}
