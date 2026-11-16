import type { ReactNode } from 'react'

import { useTheme } from '@/components/theme-provider'
import { Input } from '@/components/ui/input'
import {
  accentSwatches,
  presets,
  type Appearance,
  type BackgroundKind,
  type CardStyle,
  type Density,
  type Radius,
  type ThemeMode,
} from '@/lib/appearance'
import { cn } from '@/lib/utils'

// 这一组控件同时用在顶栏抽屉、「我的 → 外观」和后台的站点默认。
// value / onChange 不传时，改的是当前正在看的外观。
export function AppearanceFields({
  value,
  onChange,
}: {
  value?: Appearance
  onChange?: (patch: Partial<Appearance>) => void
}) {
  const theme = useTheme()
  const look = value ?? theme.appearance
  const update = onChange ?? theme.setAppearance

  return (
    <div className="space-y-5">
      <Block label="明暗">
        <Segment
          value={look.mode}
          options={[
            ['light', '浅色'],
            ['dark', '深色'],
            ['system', '跟随系统'],
          ]}
          onChange={(mode) => update({ mode: mode as ThemeMode })}
        />
      </Block>
      <Block label="皮肤">
        <div className="grid grid-cols-3 gap-2">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => update({ preset: preset.id, accent: '' })}
              className={cn(
                'flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs',
                look.preset === preset.id && !look.accent ? 'border-primary bg-primary/10' : 'hover:bg-muted',
              )}
            >
              <span className="size-3.5 rounded-full" style={{ background: preset.swatch }} />
              {preset.label}
            </button>
          ))}
        </div>
      </Block>
      <Block label="强调色">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => update({ accent: '' })}
            className={cn('rounded-full border px-2 py-0.5 text-xs', !look.accent && 'border-primary')}
          >
            皮肤自带
          </button>
          {accentSwatches.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={color}
              onClick={() => update({ accent: color })}
              className={cn('size-6 rounded-full ring-offset-2', look.accent === color && 'ring-2 ring-foreground')}
              style={{ background: color }}
            />
          ))}
          <input
            type="color"
            aria-label="自定义强调色"
            value={look.accent || '#2563eb'}
            onChange={(event) => update({ accent: event.target.value })}
            className="size-7 cursor-pointer bg-transparent"
          />
        </div>
      </Block>
      <Block label="圆角">
        <Segment
          value={look.radius}
          options={[
            ['none', '无'],
            ['sm', '小'],
            ['md', '中'],
            ['lg', '大'],
          ]}
          onChange={(radius) => update({ radius: radius as Radius })}
        />
      </Block>
      <Block label="密度">
        <Segment
          value={look.density}
          options={[
            ['compact', '紧凑'],
            ['comfortable', '舒适'],
          ]}
          onChange={(density) => update({ density: density as Density })}
        />
      </Block>
      <Block label="卡片">
        <Segment
          value={look.card}
          options={[
            ['plain', '无边框'],
            ['outline', '描边'],
            ['glass', '玻璃'],
          ]}
          onChange={(card) => update({ card: card as CardStyle })}
        />
      </Block>
      <Block label="背景">
        <Segment
          value={look.background}
          options={[
            ['solid', '纯色'],
            ['gradient', '渐变'],
            ['image', '图片'],
          ]}
          onChange={(background) => update({ background: background as BackgroundKind })}
        />
        {look.background === 'image' && (
          <div className="mt-2 space-y-2">
            <Input
              value={look.backgroundImage}
              placeholder="https:// 或粘贴图片地址"
              aria-label="背景图片地址"
              onChange={(event) => update({ backgroundImage: event.target.value })}
            />
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              模糊
              <input
                type="range"
                min={0}
                max={24}
                value={look.backgroundBlur}
                onChange={(event) => update({ backgroundBlur: Number(event.target.value) })}
                className="flex-1"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              遮罩
              <input
                type="range"
                min={0}
                max={90}
                value={look.backgroundOverlay}
                onChange={(event) => update({ backgroundOverlay: Number(event.target.value) })}
                className="flex-1"
              />
            </label>
          </div>
        )}
      </Block>
    </div>
  )
}

function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section>
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">{label}</p>
      {children}
    </section>
  )
}

function Segment({
  value,
  options,
  onChange,
}: {
  value: string
  options: [string, string][]
  onChange: (value: string) => void
}) {
  return (
    <div className="flex rounded-lg bg-muted p-0.5">
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          className={cn(
            'flex-1 rounded-md px-2 py-1 text-xs',
            value === id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
