import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { toast } from 'sonner'

import { useTheme } from '@/components/theme-provider'
import { ColorPicker } from '@/components/color-picker'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import {
  accentSwatches,
  accentForeground,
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
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => update({ accent: '' })}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs',
              !look.accent ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted',
            )}
          >
            {!look.accent && <Check className="size-3" aria-hidden />}
            皮肤自带
          </button>
          <div className="grid grid-cols-8 gap-2">
            {accentSwatches.map((color) => {
              const selected = look.accent === color
              return (
                <button
                  key={color}
                  type="button"
                  aria-label={`强调色 ${color}`}
                  aria-pressed={selected}
                  onClick={() => update({ accent: color })}
                  className={cn(
                    'grid size-7 place-items-center rounded-full border-2 border-background shadow-sm ring-offset-1 ring-offset-background',
                    selected && 'ring-2 ring-foreground',
                  )}
                  style={{ background: color }}
                >
                  {selected && <Check className="size-3.5" style={{ color: accentForeground(color) }} aria-hidden />}
                </button>
              )
            })}
          </div>
          <ColorPicker value={look.accent || '#2563eb'} onChange={(accent) => update({ accent })} />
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
            <div className="flex items-center gap-2">
              <label className="inline-flex h-8 cursor-pointer items-center rounded-lg border px-3 text-xs hover:bg-muted">
                上传本地图片
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (!file) return
                    void wallpaperDataURL(file)
                      .then((backgroundImage) => update({ backgroundImage }))
                      .catch((error: Error) => toast.error(error.message))
                  }}
                />
              </label>
              <span className="text-[11px] text-muted-foreground">外链失效时，上传最稳。</span>
            </div>
            <label className="grid gap-2 text-xs text-muted-foreground">
              模糊 {look.backgroundBlur}
              <Slider
                min={0}
                max={24}
                value={[look.backgroundBlur]}
                onValueChange={(next) => update({ backgroundBlur: next[0] ?? 0 })}
                aria-label="背景模糊"
              />
            </label>
            <label className="grid gap-2 text-xs text-muted-foreground">
              遮罩 {look.backgroundOverlay}
              <Slider
                min={0}
                max={90}
                value={[look.backgroundOverlay]}
                onValueChange={(next) => update({ backgroundOverlay: next[0] ?? 0 })}
                aria-label="背景遮罩"
              />
            </label>
          </div>
        )}
      </Block>
    </div>
  )
}

async function wallpaperDataURL(file: File) {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件')
  if (file.size > 8 * 1024 * 1024) throw new Error('图片需小于 8 MB')
  const bitmap = await createImageBitmap(file)
  const maxWidth = 2200
  const scale = Math.min(1, maxWidth / bitmap.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d')
  if (!context) {
    bitmap.close()
    throw new Error('当前浏览器无法处理这张图片')
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const data = canvas.toDataURL('image/jpeg', 0.84)
  if (data.length > 3_400_000) throw new Error('压缩后仍然太大，请换一张尺寸更小的图片')
  return data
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
