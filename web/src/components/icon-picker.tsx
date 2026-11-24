import { Dynamic } from '@solidjs/web'
import { createSignal, createMemo, For, untrack } from 'solid-js'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

import { toast } from '@/components/ui/toast'

import { emojiGroups } from '@/components/emoji-catalog'
import { lucideCatalog } from '@/components/lucide-catalog'
import { AppIcon, parseIcon } from '@/components/site-icon'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { hostnameOf, isHttpUrl } from '@/lib/format'
import { cn } from '@/lib/utils'

type Tab = 'lucide' | 'emoji' | 'favicon' | 'image'

type IconPickerProps = {
  value: string
  onChange: (value: string) => void
  url?: string
  allowFavicon?: boolean
  id?: string
}

export function IconPicker(props: IconPickerProps) {
  const parsed = createMemo(() => parseIcon(props.value))
  const initial = createMemo<Tab>(() => {
    const kind = parsed().kind
    if (kind === 'lucide' || kind === 'emoji' || kind === 'image') return kind
    return props.allowFavicon ? 'favicon' : 'lucide'
  })
  const initialImage = createMemo(() => {
    const icon = parsed()
    return icon.kind === 'image' && !icon.src.startsWith('data:') ? icon.src : ''
  })
  const [open, setOpen] = createSignal(false)
  const [tab, setTab] = createSignal<Tab>(untrack(initial))
  const [query, setQuery] = createSignal('')
  const [emojiGroup, setEmojiGroup] = createSignal(emojiGroups[0]?.id ?? 'smile')
  const [imageUrl, setImageUrl] = createSignal(untrack(initialImage))

  const lucideHits = createMemo(() => {
    const needle = query().trim().toLowerCase()
    if (!needle) return lucideCatalog
    return lucideCatalog.filter((item) => item.name.includes(needle) || item.keywords.toLowerCase().includes(needle))
  })

  const emojiHits = createMemo(() => {
    const needle = query().trim().toLowerCase()
    if (!needle) return emojiGroups.find((group) => group.id === emojiGroup())?.items ?? []
    return emojiGroups
      .flatMap((group) => group.items)
      .filter((item) => item.e.includes(needle) || item.k.toLowerCase().includes(needle))
  })

  function choose(next: string) {
    props.onChange(next)
    setOpen(false)
  }

  function handleOpenChange(next: boolean) {
    if (next) {
      setTab(initial())
      setQuery('')
      setImageUrl(initialImage())
    }
    setOpen(next)
  }

  const tabs = createMemo<{ id: Tab; label: string }[]>(() => [
    { id: 'lucide', label: '图标' },
    { id: 'emoji', label: '表情' },
    ...((props.allowFavicon ?? false) ? [{ id: 'favicon' as const, label: '网站图标' }] : []),
    { id: 'image', label: '图片' },
  ])

  return (
    <Popover open={open()} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        id={props.id}
        type="button"
        class="flex h-11 w-full items-center gap-3 rounded-lg border bg-card px-2 text-left hover:border-primary/40"
      >
        <AppIcon
          name="图标"
          icon={props.value || ((props.allowFavicon ?? false) ? 'favicon' : '')}
          url={props.url ?? ''}
          class="size-8 rounded-lg text-base"
        />
        <span class="min-w-0">
          <span class="block text-sm">选择图标</span>
          <span class="block truncate text-xs text-muted-foreground">
            {props.value || ((props.allowFavicon ?? false) ? 'favicon' : '未选择')}
          </span>
        </span>
      </PopoverTrigger>
      <PopoverContent
        data-icon-picker
        align="start"
        sideOffset={8}
        class="z-[80] w-[min(22rem,calc(100vw-2rem))] rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg outline-none"
      >
        <div class="mb-2 flex gap-1 rounded-lg bg-muted p-1">
          <For each={tabs()} keyed={(item) => item.id}>
            {(item) => (
              <button
                type="button"
                onClick={() => {
                  setTab(item().id)
                  setQuery('')
                }}
                class={cn(
                  'flex-1 rounded-md px-2 py-1 text-xs',
                  tab() === item().id ? 'bg-background shadow-sm' : 'text-muted-foreground',
                )}
              >
                {item().label}
              </button>
            )}
          </For>
        </div>

        {tab() === 'lucide' && (
          <div>
            <Input
              value={query()}
              onValueChange={setQuery}
              placeholder="搜索 Lucide，例如 github"
              class="mb-2 h-8"
              aria-label="搜索图标"
            />
            <p class="mb-2 text-[11px] text-muted-foreground">{lucideHits().length} 个图标</p>
            <div class="grid max-h-56 grid-cols-8 gap-1 overflow-auto">
              <For each={lucideHits()} keyed={(item) => item.name}>
                {(item) => (
                  <button
                    type="button"
                    title={item().name}
                    class="grid size-8 place-items-center rounded-md hover:bg-muted"
                    onClick={() => choose(`lucide:${item().name}`)}
                  >
                    <Dynamic component={item().icon} class="size-4" />
                  </button>
                )}
              </For>
            </div>
          </div>
        )}

        {tab() === 'emoji' && (
          <div>
            <Input
              value={query()}
              onValueChange={setQuery}
              placeholder="搜索表情，例如 火箭"
              class="mb-2 h-8"
              aria-label="搜索表情"
            />
            {!query().trim() && (
              <div class="mb-2 flex gap-1 overflow-x-auto">
                <For each={emojiGroups} keyed={(group) => group.id}>
                  {(group) => (
                    <button
                      type="button"
                      onClick={() => setEmojiGroup(group().id)}
                      class={cn(
                        'shrink-0 rounded-full border px-2 py-0.5 text-xs',
                        emojiGroup() === group().id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card',
                      )}
                    >
                      {group().label}
                    </button>
                  )}
                </For>
              </div>
            )}
            <div class="grid max-h-56 grid-cols-8 gap-1 overflow-auto">
              <For each={emojiHits()}>
                {(item) => (
                  <button
                    type="button"
                    title={item.k}
                    class="grid size-8 place-items-center rounded-md text-lg hover:bg-muted"
                    onClick={() => choose(`emoji:${item.e}`)}
                  >
                    {item.e}
                  </button>
                )}
              </For>
            </div>
          </div>
        )}

        {tab() === 'favicon' && (
          <div class="space-y-3 py-2">
            <div class="flex items-center gap-3 rounded-lg border bg-card p-3">
              <AppIcon
                icon="favicon"
                url={props.url ?? ''}
                name={hostnameOf((props.url ?? '') || '网站')}
                class="size-10"
              />
              <div class="min-w-0">
                <p class="text-sm font-medium">使用网站自己的图标</p>
                <p class="truncate text-xs text-muted-foreground">
                  {(props.url ?? '') ? hostnameOf(props.url ?? '') : '先填写链接，这里会立刻预览'}
                </p>
              </div>
            </div>
            <Button
              type="button"
              class="w-full"
              disabled={!isHttpUrl(props.url ?? '')}
              onClick={() => choose('favicon')}
            >
              使用这个网站图标
            </Button>
          </div>
        )}

        {tab() === 'image' && (
          <div class="space-y-3">
            <Input
              value={imageUrl()}
              onValueChange={setImageUrl}
              placeholder="https://example.com/icon.png"
              aria-label="图片地址"
            />
            {imageUrl().trim() && <AppIcon icon={`url:${imageUrl().trim()}`} class="size-10" name="图片" />}
            <div class="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const next = imageUrl().trim()
                  if (!next.startsWith('http://') && !next.startsWith('https://')) {
                    toast.error('请填写 http 或 https 图片地址')
                    return
                  }
                  choose(`url:${next}`)
                }}
              >
                使用这个地址
              </Button>
              <label class="inline-flex h-8 cursor-pointer items-center rounded-lg border px-3 text-sm hover:bg-muted">
                上传图片
                <input
                  type="file"
                  accept="image/*"
                  class="sr-only"
                  onInput={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (!file) return
                    void fileToIcon(file)
                      .then((next) => choose(next))
                      .catch((error: Error) => toast.error(error.message))
                  }}
                />
              </label>
            </div>
            <p class="text-[11px] text-muted-foreground">上传会缩到 64 像素再存成图片地址。</p>
          </div>
        )}
        <div class="mt-2 flex items-center justify-between border-t pt-2">
          <span class="text-[11px] text-muted-foreground">{props.value ? '当前已选择图标' : '当前未选择图标'}</span>
          <Button type="button" variant="ghost" size="sm" disabled={!props.value} onClick={() => choose('')}>
            清除图标
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function keepIconPickerOpen(event: { target: EventTarget | null; preventDefault: () => void }) {
  const target = event.target
  if (target instanceof Element && target.closest('[data-icon-picker]')) {
    event.preventDefault()
  }
}

async function fileToIcon(file: File) {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件')
  if (file.size > 2 * 1024 * 1024) throw new Error('图片需小于 2 MB')
  const bitmap = await createImageBitmap(file)
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法处理这张图片')
  const scale = Math.min(size / bitmap.width, size / bitmap.height)
  const width = bitmap.width * scale
  const height = bitmap.height * scale
  ctx.drawImage(bitmap, (size - width) / 2, (size - height) / 2, width, height)
  const data = canvas.toDataURL('image/png')
  bitmap.close()
  if (data.length > 90000) throw new Error('压缩后仍然太大，换一张小图')
  return `url:${data}`
}
