import type { ReactNode } from 'react'

import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

export type QualityTier = {
  id: string
  label: string
  value: number
}

type QualityControlProps = {
  label?: string
  value: number
  onValueChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  badge?: ReactNode
  ariaLabel: string
  tiers?: readonly QualityTier[]
  endLabels?: readonly [string, string]
}

const selectedTierClass =
  'data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary data-[state=on]:hover:bg-primary/15'

export function QualityControl({
  label = '质量',
  value,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  disabled,
  badge,
  ariaLabel,
  tiers,
  endLabels,
}: QualityControlProps) {
  const activeTierId = tiers?.find((tier) => tier.value === value)?.id ?? ''
  return (
    <div className="grid gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-sm font-medium">{label}</Label>
        <Badge variant="secondary" className="h-5 tabular-nums">{badge ?? value}</Badge>
      </div>
      <Slider
        aria-label={ariaLabel}
        min={min}
        max={max}
        step={step}
        value={[value]}
        disabled={disabled}
        onValueChange={(values) => {
          const next = values[0]
          if (next != null) onValueChange(next)
        }}
      />
      {tiers && (
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={1}
          value={activeTierId}
          disabled={disabled}
          onValueChange={(next) => {
            const tier = tiers.find((item) => item.id === next)
            if (tier) onValueChange(tier.value)
          }}
          className="flex-wrap"
        >
          {tiers.map((tier) => (
            <ToggleGroupItem key={tier.id} value={tier.id} className={selectedTierClass}>
              {tier.label} {tier.value}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
      {endLabels && (
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{endLabels[0]}</span>
          <span>{endLabels[1]}</span>
        </div>
      )}
    </div>
  )
}
