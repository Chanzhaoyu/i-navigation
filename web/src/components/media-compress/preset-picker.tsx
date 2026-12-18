import { Label } from '@/components/ui/label'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

export type PresetOption = {
  id: string
  label: string
  description?: string
}

type PresetPickerProps = {
  options: readonly PresetOption[]
  value?: string
  onValueChange: (id: string) => void
  disabled?: boolean
  label?: string
}

const selectedItemClass =
  'data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:font-medium data-[state=on]:text-primary data-[state=on]:hover:bg-primary/15'

export function PresetPicker({
  options,
  value,
  onValueChange,
  disabled,
  label = '预设',
}: PresetPickerProps) {
  const active = options.find((option) => option.id === value)
  return (
    <div className="grid gap-2">
      <Label className="text-sm font-medium">{label}</Label>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        spacing={1}
        value={value ?? ''}
        disabled={disabled}
        onValueChange={(next) => {
          if (next) onValueChange(next)
        }}
        className="flex-wrap"
      >
        {options.map((option) => (
          <ToggleGroupItem key={option.id} value={option.id} className={selectedItemClass}>
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {active?.description && (
        <p className="text-xs leading-relaxed text-muted-foreground">{active.description}</p>
      )}
    </div>
  )
}
