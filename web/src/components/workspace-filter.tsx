import { Check, ChevronDown, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useId } from 'react'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

type FilterOption = { id: string; label: string }

type WorkspaceFilterButtonProps = {
  groups: {
    id: string
    label: string
    value: string
    options: readonly FilterOption[]
    onChange: (id: string) => void
  }[]
  activeCount: number
  onReset: () => void
}

export function WorkspaceFilterButton({ groups, activeCount, onReset }: WorkspaceFilterButtonProps) {
  const baseId = useId()

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="workspace-filter-trigger"
          data-filtered={activeCount > 0 ? 'true' : undefined}
          aria-label={activeCount > 0 ? `筛选，已启用 ${activeCount} 项` : '筛选'}
        >
          <SlidersHorizontal aria-hidden />
          <span>筛选</span>
          {activeCount > 0 && <span className="workspace-filter-count" aria-hidden>{activeCount}</span>}
          <ChevronDown aria-hidden className="workspace-filter-caret" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={6} className="w-60 p-0">
        <div className="workspace-filter-panel">
          <div className="workspace-filter-head">
            <span>筛选</span>
            <button type="button" className="workspace-filter-reset" disabled={activeCount === 0} onClick={onReset}>
              <RotateCcw aria-hidden />重置
            </button>
          </div>
          {groups.map((group) => {
            const labelId = `${baseId}-${group.id}`
            return (
              <div key={group.id} className="workspace-filter-group" role="radiogroup" aria-labelledby={labelId}>
                <p id={labelId} className="workspace-filter-label">{group.label}</p>
                {group.options.map((option) => (
                  <label key={option.id} className="workspace-filter-option" data-selected={group.value === option.id ? '' : undefined}>
                    <input
                      type="radio"
                      name={labelId}
                      className="sr-only"
                      checked={group.value === option.id}
                      onChange={() => group.onChange(option.id)}
                    />
                    <span>{option.label}</span>
                    <Check aria-hidden />
                  </label>
                ))}
              </div>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}
