import { useState } from 'react'
import { Check } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Slider } from '@/components/ui/slider'
import { accentForeground, accentSwatches } from '@/lib/appearance'

export function ColorPicker({
  value,
  onChange,
  label = '自定义',
}: {
  value: string
  onChange: (hex: string) => void
  label?: string
}) {
  const current = /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#2563eb'
  const [h, s, v] = hexToHsv(current)
  const [draft, setDraft] = useState(current)

  function commit(next: string) {
    setDraft(next)
    onChange(next)
  }

  return (
    <Popover onOpenChange={(next) => next && setDraft(current)}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-2">
          <span className="size-3.5 rounded-full border" style={{ background: current }} />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 flex flex-col gap-3" align="start">
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">色板</p>
          <div className="grid grid-cols-8 gap-1.5">
            {accentSwatches.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`选择 ${color}`}
                aria-pressed={current === color}
                className="grid size-6 place-items-center rounded-full border border-black/10"
                style={{ background: color }}
                onClick={() => commit(color)}
              >
                {current === color && <Check className="size-3.5" style={{ color: accentForeground(color) }} aria-hidden />}
              </button>
            ))}
          </div>
        </div>
        <label className="grid gap-1 text-xs text-muted-foreground">
          系统色板
          <input
            type="color"
            value={current}
            aria-label="打开系统颜色选择器"
            className="h-9 w-full cursor-pointer rounded-md border bg-background p-1"
            onChange={(event) => commit(event.target.value)}
          />
        </label>
        <div
          className="relative h-28 cursor-crosshair rounded-md"
          style={{
            background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${h} 100% 50%))`,
          }}
          onPointerDown={(event) => {
            const target = event.currentTarget
            target.setPointerCapture(event.pointerId)
            commit(colorAt(target, event.clientX, event.clientY, h))
          }}
          onPointerMove={(event) => {
            if (event.buttons !== 1) return
            commit(colorAt(event.currentTarget, event.clientX, event.clientY, h))
          }}
        >
          <span
            className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
            style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%` }}
          />
        </div>
        <Slider
          min={0}
          max={360}
          value={[Math.round(h)]}
          onValueChange={(next) => commit(hsvToHex(next[0] ?? 0, s, v))}
          aria-label="色相"
        />
        <Input
          value={draft}
          aria-label="十六进制颜色"
          onChange={(event) => {
            const next = event.target.value
            setDraft(next)
            if (/^#[0-9a-fA-F]{6}$/.test(next)) onChange(next)
          }}
          onBlur={() => setDraft(current)}
        />
      </PopoverContent>
    </Popover>
  )
}

function colorAt(node: HTMLDivElement, clientX: number, clientY: number, hue: number) {
  const rect = node.getBoundingClientRect()
  const saturation = clamp((clientX - rect.left) / rect.width)
  const value = clamp(1 - (clientY - rect.top) / rect.height)
  return hsvToHex(hue, saturation, value)
}

function clamp(value: number) {
  return Math.min(1, Math.max(0, value))
}

function hexToHsv(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return [h, max === 0 ? 0 : d / max, max]
}

function hsvToHex(h: number, s: number, v: number) {
  const c = v * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = v - c
  let r = 0
  let g = 0
  let b = 0
  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const byte = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0')
  return `#${byte(r)}${byte(g)}${byte(b)}`
}
