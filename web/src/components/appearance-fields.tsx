import type { JSX } from '@solidjs/web'
import { untrack, createUniqueId, createSignal, createMemo, For } from 'solid-js'

import { Check } from '@lucide/solid'
import { toast } from '@/components/ui/toast'

import { useTheme } from '@/components/theme-provider'
import { ColorPicker } from '@/components/color-picker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import {
  accentSwatches,
  accentForeground,
  bannerPresets,
  presets,
  type Appearance,
  type BackgroundKind,
  type BannerStyle,
  type CardStyle,
  type Density,
  type Radius,
  type ThemeMode,
} from '@/lib/appearance'
import { getToken } from '@/lib/api'
import { isHttpUrl } from '@/lib/format'
import { cn } from '@/lib/utils'

// 这一组控件同时用在顶栏抽屉、「我的 → 外观」和后台的站点默认。
// value / onChange 不传时，改的是当前正在看的外观。
export function AppearanceFields(props: {
  value?: Appearance
  onChange?: (patch: Partial<Appearance>) => void
}) {
  const theme = useTheme()
  const look = createMemo(() => (props.value ?? theme.appearance))
  const update = createMemo(() => (props.onChange ?? theme.setAppearance))
  const weatherSwitchId = createUniqueId()

  return (
    <div class="space-y-5">
      <Block label="首页横幅">
        <Segment
          label="首页横幅"
          value={look().bannerStyle}
          options={[['image', '图片'], ['tint', '渐变'], ['off', '关闭']]}
          onChange={(bannerStyle) => update()({ bannerStyle: bannerStyle as BannerStyle })}
        />
        {look().bannerStyle === 'image' && (
          <>
            <fieldset class="mt-3">
              <legend class="mb-2 text-xs font-medium">内置壁纸</legend>
              <div class="grid grid-cols-2 gap-2">
                <For each={bannerPresets}>{({ image, preview, name }) => (
                  <label class="relative grid cursor-pointer gap-1.5 rounded-xl border bg-card p-1.5 text-xs has-[:checked]:border-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2">
                    <input type="radio" name={`${weatherSwitchId}-wallpaper`} class="peer sr-only" checked={look().bannerImage === image} onInput={() => update()({ bannerImage: image })} />
                    <img src={preview} alt="" class="aspect-[2.65] w-full rounded-lg object-cover" width={400} height={133} />
                    <span class="px-1 pb-0.5 font-medium">{name}</span>
                    <span class="absolute end-2.5 top-2.5 hidden size-5 place-items-center rounded-full bg-primary text-primary-foreground peer-checked:grid">
                      <Check class="size-3.5" aria-hidden="true" />
                    </span>
                  </label>
                )}</For>
              </div>
            </fieldset>
            <details class="mt-2 rounded-lg border px-3 py-2" open={!bannerPresets.some(({ image }) => image === look().bannerImage) || undefined}>
              <summary class="cursor-pointer text-sm font-medium">自定义图片</summary>
              <BannerImageFields value={bannerPresets.some(({ image }) => image === look().bannerImage) ? '' : look().bannerImage} onChange={(bannerImage) => update()({ bannerImage })} />
            </details>
          </>
        )}
        {look().bannerStyle !== 'off' && (
          <div class="mt-3 flex items-center justify-between gap-3">
            <div>
              <label class="text-sm font-medium" for={weatherSwitchId}>横幅显示天气</label>
              <p class="text-xs text-muted-foreground" id={`${weatherSwitchId}-hint`}>
                {getToken() ? '开启后，点击首页横幅里的天气选择城市。' : '登录后可设置天气地点。'}
              </p>
            </div>
            <Switch id={weatherSwitchId} aria-describedby={`${weatherSwitchId}-hint`} checked={look().bannerWeather} onCheckedChange={(bannerWeather) => update()({ bannerWeather })} disabled={!getToken() && !props.value} />
          </div>
        )}
      </Block>
      <Block label="明暗">
        <Segment
          value={look().mode}
          options={[
            ['light', '浅色'],
            ['dark', '深色'],
            ['system', '跟随系统'],
          ]}
          onChange={(mode) => update()({ mode: mode as ThemeMode })}
        />
      </Block>
      <Block label="皮肤">
        <div class="grid grid-cols-3 gap-2">
          <For each={presets} keyed={(preset) => preset.id}>{(preset) => (
            <button
              type="button"
              onClick={() => update()({ preset: preset().id, accent: '' })}
              class={cn(
                'flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs',
                look().preset === preset().id && !look().accent ? 'border-primary bg-primary/10' : 'hover:bg-muted',
              )}
            >
              <span class="size-3.5 rounded-full" style={{ background: preset().swatch }} />
              {preset().label}
            </button>
          )}</For>
        </div>
      </Block>
      <Block label="强调色">
        <div class="space-y-2.5">
          <button
            type="button"
            onClick={() => update()({ accent: '' })}
            class={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs',
              !look().accent ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted',
            )}
          >
            {!look().accent && <Check class="size-3" aria-hidden="true" />}
            皮肤自带
          </button>
          <div class="grid grid-cols-8 gap-2">
            {accentSwatches.map((color) => {
              const selected = look().accent === color
              return (
                <button
                  type="button"
                  aria-label={`强调色 ${color}`}
                  aria-pressed={(selected) ? 'true' : 'false'}
                  onClick={() => update()({ accent: color })}
                  class={cn(
                    'grid size-7 place-items-center rounded-full border-2 border-background shadow-sm ring-offset-1 ring-offset-background',
                    selected && 'ring-2 ring-foreground',
                  )}
                  style={{ background: color }}
                >
                  {selected && <Check class="size-3.5" style={{ color: accentForeground(color) }} aria-hidden="true" />}
                </button>
              )
            })}
          </div>
          <ColorPicker value={look().accent || '#2563eb'} onChange={(accent) => update()({ accent })} />
        </div>
      </Block>
      <Block label="圆角">
        <Segment
          value={look().radius}
          options={[
            ['none', '无'],
            ['sm', '小'],
            ['md', '中'],
            ['lg', '大'],
          ]}
          onChange={(radius) => update()({ radius: radius as Radius })}
        />
      </Block>
      <Block label="密度">
        <Segment
          value={look().density}
          options={[
            ['compact', '紧凑'],
            ['comfortable', '舒适'],
          ]}
          onChange={(density) => update()({ density: density as Density })}
        />
      </Block>
      <Block label="卡片">
        <Segment
          value={look().card}
          options={[
            ['plain', '无边框'],
            ['outline', '描边'],
            ['glass', '玻璃'],
          ]}
          onChange={(card) => update()({ card: card as CardStyle })}
        />
      </Block>
      <Block label="背景">
        <Segment
          value={look().background}
          options={[
            ['solid', '纯色'],
            ['gradient', '渐变'],
            ['image', '图片'],
          ]}
          onChange={(background) => update()({ background: background as BackgroundKind })}
        />
        {look().background === 'image' && (
          <div class="mt-2 space-y-2">
            <Input
              value={look().backgroundImage}
              placeholder="https:// 或粘贴图片地址"
              aria-label="背景图片地址"
              onValueChange={(inputValue) => update()({ backgroundImage: inputValue })}
            />
            <div class="flex items-center gap-2">
              <label class="inline-flex h-8 cursor-pointer items-center rounded-lg border px-3 text-xs hover:bg-muted">
                上传本地图片
                <input
                  type="file"
                  accept="image/*"
                  class="sr-only"
                  onInput={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (!file) return
                    void wallpaperDataURL(file)
                      .then((backgroundImage) => update()({ backgroundImage }))
                      .catch((error: Error) => toast.error(error.message))
                  }}
                />
              </label>
              <span class="text-[11px] text-muted-foreground">外链失效时，上传最稳。</span>
            </div>
            <label class="grid gap-2 text-xs text-muted-foreground">
              模糊 {look().backgroundBlur}
              <Slider
                min={0}
                max={24}
                value={[look().backgroundBlur]}
                onValueChange={(next) => update()({ backgroundBlur: next[0] ?? 0 })}
                aria-label="背景模糊"
              />
            </label>
            <label class="grid gap-2 text-xs text-muted-foreground">
              遮罩 {look().backgroundOverlay}
              <Slider
                min={0}
                max={90}
                value={[look().backgroundOverlay]}
                onValueChange={(next) => update()({ backgroundOverlay: next[0] ?? 0 })}
                aria-label="背景遮罩"
              />
            </label>
          </div>
        )}
      </Block>
    </div>
  )
}

function BannerImageFields(props: { value: string; onChange: (value: string) => void }) {
  const [url, setUrl] = createSignal(untrack(() => props.value.startsWith('data:') ? '' : props.value))
  const [uploading, setUploading] = createSignal(false)
  let fileInput: HTMLInputElement | null = null
  const urlId = createUniqueId()
  const canApply = createMemo(() => (!!url().trim() && url().trim() !== props.value))

  function applyUrl() {
    const address = url().trim()
    if (!isHttpUrl(address)) {
      toast.error('请输入完整的 http:// 或 https:// 图片地址')
      return
    }
    // URL 规范化也统一了协议的大小写。
    props.onChange(new URL(address).href)
  }

  return (
    <div class="mt-2 grid gap-2">
      <label for={urlId} class="sr-only">横幅图片地址</label>
      <div class="flex gap-2">
        <Input id={urlId} type="url" maxlength={2048} value={url()} placeholder="https:// 图片地址" onValueChange={setUrl} />
        <Button type="button" variant="outline" disabled={!canApply() || uploading()} onClick={applyUrl}>应用</Button>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" disabled={uploading()} onClick={() => fileInput?.click()}>
          {uploading() ? '正在处理…' : '上传横幅图片'}
        </Button>
        <input
          ref={(element) => { fileInput = element }}
          type="file"
          accept="image/*"
          hidden
          aria-label="选择横幅图片"
          onInput={async (event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file) return
            setUploading(true)
            try {
              props.onChange(await wallpaperDataURL(file, 1600, 640, 440_000))
            } catch (error) {
              toast.error(error instanceof Error ? error.message : '无法读取图片')
            } finally {
              setUploading(false)
            }
          }}
        />
        {props.value && <Button type="button" size="sm" variant="ghost" disabled={uploading()} onClick={() => props.onChange('')}>恢复默认图片</Button>}
      </div>
    </div>
  )
}

async function wallpaperDataURL(file: File, maxWidth = 2200, maxHeight = 2200, maxLength = 3_400_000) {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件')
  if (file.size > 8 * 1024 * 1024) throw new Error('图片需小于 8 MB')
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) {
    bitmap.close()
    throw new Error('当前浏览器无法处理这张图片')
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  for (const quality of [0.84, 0.72, 0.58]) {
    const data = canvas.toDataURL('image/jpeg', quality)
    if (data.length <= maxLength) return data
  }
  throw new Error('压缩后仍然太大，请换一张尺寸更小的图片')
}

function Block(props: { label: string; children: JSX.Element }) {
  return (
    <section>
      <p class="mb-1.5 text-xs font-medium text-muted-foreground">{props.label}</p>
      {props.children}
    </section>
  )
}

function Segment(props: {
  label?: string
  value: string
  options: [string, string][]
  onChange: (value: string) => void
}) {
  return (
    <div class="flex rounded-lg bg-muted p-0.5" role={props.label ? 'group' : undefined} aria-label={props.label}>
      <For each={props.options}>{([id, label]) => (
        <button
          type="button"
          aria-pressed={(props.value === id) ? 'true' : 'false'}
          onClick={() => props.onChange(id)}
          class={cn(
            'flex-1 rounded-md px-2 py-1 text-xs',
            props.value === id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground',
          )}
        >
          {label}
        </button>
      )}</For>
    </div>
  )
}
