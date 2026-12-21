import { Image as ImageIcon } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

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

export function IconPicker({ value, onChange, url = '', allowFavicon = false, id }: IconPickerProps) {
  const parsed = parseIcon(value)
  const initial: Tab =
    parsed.kind === 'lucide' ? 'lucide' : parsed.kind === 'emoji' ? 'emoji' : parsed.kind === 'image' ? 'image' : 'favicon'
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>(allowFavicon ? initial : initial === 'favicon' ? 'lucide' : initial)
  const [query, setQuery] = useState('')
  const [emojiGroup, setEmojiGroup] = useState(emojiGroups[0]?.id ?? 'smile')
  const [imageUrl, setImageUrl] = useState(parsed.kind === 'image' && !parsed.src.startsWith('data:') ? parsed.src : '')

  const lucideHits = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return lucideCatalog
    return lucideCatalog.filter((item) => item.name.includes(needle) || item.keywords.toLowerCase().includes(needle))
  }, [query])

  const emojiHits = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return emojiGroups.find((group) => group.id === emojiGroup)?.items ?? []
    return emojiGroups.flatMap((group) => group.items).filter((item) => item.e.includes(needle) || item.k.toLowerCase().includes(needle))
  }, [query, emojiGroup])

  function choose(next: string) {
    onChange(next)
    setOpen(false)
  }

  function handleOpenChange(next: boolean) {
    if (next) {
      setTab(allowFavicon ? initial : initial === 'favicon' ? 'lucide' : initial)
      setQuery('')
      setImageUrl(parsed.kind === 'image' && !parsed.src.startsWith('data:') ? parsed.src : '')
    }
    setOpen(next)
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'lucide', label: '图标' },
    { id: 'emoji', label: '表情' },
    ...(allowFavicon ? [{ id: 'favicon' as const, label: '网站图标' }] : []),
    { id: 'image', label: '图片' },
  ]

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          className="flex h-11 w-full items-center gap-3 rounded-lg border bg-card px-2 text-left hover:border-primary/40"
        >
          {value || allowFavicon ? (
            <AppIcon name="图标" icon={value || 'favicon'} url={url} className="size-8 rounded-lg text-base" />
          ) : (
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
              <ImageIcon className="size-4" aria-hidden />
            </span>
          )}
          <span className="min-w-0">
            <span className="block text-sm">选择图标</span>
            <span className="block truncate text-xs text-muted-foreground">{value || (allowFavicon ? 'favicon' : '未选择')}</span>
          </span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          data-icon-picker
          align="start"
          sideOffset={8}
          className="z-[80] w-[min(22rem,calc(100vw-2rem))] rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg outline-none"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <div className="mb-2 flex gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label="图标来源">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => {
                  setTab(item.id)
                  setQuery('')
                }}
                className={cn(
                  'flex-1 rounded-md px-2 py-1 text-xs',
                  tab === item.id ? 'bg-background shadow-sm' : 'text-muted-foreground',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'lucide' && (
            <div>
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索 Lucide，例如 github"
                className="mb-2 h-8"
                aria-label="搜索图标"
              />
              <p className="mb-2 text-[12.5px] text-muted-foreground">{lucideHits.length} 个图标</p>
              <div className="grid max-h-56 grid-cols-8 gap-1 overflow-auto">
                {lucideHits.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    title={item.name}
                    aria-label={item.name}
                    className="grid size-8 place-items-center rounded-md hover:bg-muted"
                    onClick={() => choose(`lucide:${item.name}`)}
                  >
                    <item.icon className="size-4" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'emoji' && (
            <div>
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索表情，例如 火箭"
                className="mb-2 h-8"
                aria-label="搜索表情"
              />
              {!query.trim() && (
                <div className="mb-2 flex gap-1 overflow-x-auto">
                  {emojiGroups.map((group) => (
                    <button
                      key={group.id}
                      type="button"
                      aria-pressed={emojiGroup === group.id}
                      onClick={() => setEmojiGroup(group.id)}
                      className={cn(
                        'shrink-0 rounded-full border px-2 py-0.5 text-xs',
                        emojiGroup === group.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card',
                      )}
                    >
                      {group.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid max-h-56 grid-cols-8 gap-1 overflow-auto">
                {emojiHits.map((item) => (
                  <button
                    key={`${item.e}-${item.k}`}
                    type="button"
                    title={item.k}
                    aria-label={item.k}
                    className="grid size-8 place-items-center rounded-md text-lg hover:bg-muted"
                    onClick={() => choose(`emoji:${item.e}`)}
                  >
                    {item.e}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'favicon' && (
            <div className="flex flex-col gap-3 py-2">
              <div className="flex items-center gap-3 rounded-lg border bg-card p-3">
                <AppIcon icon="favicon" url={url} name={hostnameOf(url || '网站')} className="size-10" />
                <div className="min-w-0">
                  <p className="text-sm font-medium">使用网站自己的图标</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {url ? hostnameOf(url) : '先填写链接，这里会立刻预览'}
                  </p>
                </div>
              </div>
              <Button type="button" className="w-full" disabled={!isHttpUrl(url)} onClick={() => choose('favicon')}>
                使用这个网站图标
              </Button>
            </div>
          )}

          {tab === 'image' && (
            <div className="flex flex-col gap-3">
              <Input
                value={imageUrl}
                onChange={(event) => setImageUrl(event.target.value)}
                placeholder="https://example.com/icon.png"
                aria-label="图片地址"
              />
              {imageUrl.trim() && (
                <AppIcon icon={`url:${imageUrl.trim()}`} className="size-10" name="图片" />
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const next = imageUrl.trim()
                    if (!next.startsWith('http://') && !next.startsWith('https://')) {
                      toast.error('请填写 http 或 https 图片地址')
                      return
                    }
                    choose(`url:${next}`)
                  }}
                >
                  使用这个地址
                </Button>
                <label className="inline-flex h-8 cursor-pointer items-center rounded-lg border px-3 text-sm hover:bg-muted">
                  上传图片
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(event) => {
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
              <p className="text-[12.5px] text-muted-foreground">上传会缩到 64 像素再存成图片地址。</p>
            </div>
          )}
          <div className="mt-2 flex items-center justify-between border-t pt-2">
            <span className="text-[12.5px] text-muted-foreground">{value ? '当前已选择图标' : '当前未选择图标'}</span>
            <Button type="button" variant="ghost" size="sm" disabled={!value} onClick={() => choose('')}>
              清除图标
            </Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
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
