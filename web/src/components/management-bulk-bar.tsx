import { useMemo } from 'react'

import { Button } from '@/components/ui/button'

export function ManagementBulkBar({
  total,
  selected,
  pending,
  categories,
  moveTarget,
  onMoveTargetChange,
  onEnable,
  onDisable,
  onMove,
  onDelete,
  onClear,
}: {
  total: number
  selected: number
  pending: boolean
  categories: { id: number; name: string }[]
  moveTarget: string
  onMoveTargetChange: (value: string) => void
  onEnable: () => void
  onDisable: () => void
  onMove: () => void
  onDelete: () => void
  onClear: () => void
}) {
  const active = selected > 0

  if (!active) return null

  return (
    <div
      className="management-bulk-bar"
      data-active=""
      aria-live="polite"
    >
      <span className="management-bulk-count">已选 {selected} / {total} 条</span>
      <div className="management-bulk-actions">
        <Button size="sm" variant="outline" disabled={pending} onClick={onEnable}>启用</Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={onDisable}>停用</Button>
        <MoveToCategory
          categories={categories}
          value={moveTarget}
          pending={pending}
          onValueChange={onMoveTargetChange}
          onMove={onMove}
        />
        <Button size="sm" variant="ghost" disabled={pending} onClick={onClear}>取消选择</Button>
        <Button size="sm" variant="destructive" className="ms-auto" disabled={pending} onClick={onDelete}>
          删除所选
        </Button>
      </div>
    </div>
  )
}

function MoveToCategory({ categories, value, pending, onValueChange, onMove }: {
  categories: { id: number; name: string }[]
  value: string
  pending: boolean
  onValueChange: (value: string) => void
  onMove: () => void
}) {
  const options = useMemo(() => categories.map((c) => ({ id: String(c.id), name: c.name })), [categories])
  return (
    <div className="flex items-center gap-1.5">
      <select
        className="management-native-select"
        aria-label="移动到分类"
        value={value}
        disabled={pending || options.length === 0}
        onChange={(event) => onValueChange(event.target.value)}
      >
        <option value="">移动到…</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>{option.name}</option>
        ))}
      </select>
      <Button size="sm" variant="outline" disabled={pending || !value} onClick={onMove}>移动</Button>
    </div>
  )
}
