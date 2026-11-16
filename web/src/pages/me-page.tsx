import { DndContext, closestCenter } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CalendarDays, EyeOff, FolderTree, GripVertical, KeyRound, LayoutDashboard, Palette, Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'

import { AppearanceFields } from '@/components/appearance-fields'
import { IconPicker, keepIconPickerOpen } from '@/components/icon-picker'
import { reorderById, useSortableSensors } from '@/components/sortable'
import { AppIcon } from '@/components/site-icon'
import { UserMenu } from '@/components/user-menu'
import { ThemeToggle } from '@/components/theme-toggle'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { isHttpUrl } from '@/lib/format'
import { queryClient, queryKeys } from '@/lib/query'
import type { CalendarEvent, Category, LinkRecord, Tag } from '@/lib/types'
import { cn } from '@/lib/utils'

type Section = 'overview' | 'library' | 'tags' | 'events' | 'hidden' | 'appearance' | 'account'

const sections: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: '概览', icon: LayoutDashboard },
  { id: 'library', label: '我的分类与链接', icon: FolderTree },
  { id: 'tags', label: '我的标签', icon: Tags },
  { id: 'events', label: '我的日程', icon: CalendarDays },
  { id: 'hidden', label: '隐藏的公共内容', icon: EyeOff },
  { id: 'appearance', label: '外观', icon: Palette },
  { id: 'account', label: '账号设置', icon: KeyRound },
]

async function refreshMine() {
  await queryClient.invalidateQueries({ queryKey: ['me'] })
  await queryClient.invalidateQueries({ queryKey: ['navigation'] })
  await queryClient.invalidateQueries({ queryKey: ['tags'] })
  await queryClient.invalidateQueries({ queryKey: ['calendar'] })
}

export function MePage() {
  const [section, setSection] = useState<Section>('overview')
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me })
  const current = sections.find((item) => item.id === section) ?? sections[0]

  return (
    <div className="flex min-h-svh bg-background">
      <aside className="hidden w-60 shrink-0 flex-col border-r bg-sidebar md:flex">
        <Link to="/" className="font-heading flex h-14 items-center px-5 text-2xl tracking-tight">
          拾贰
        </Link>
        <Nav section={section} onChange={setSection} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center gap-2 border-b px-3 md:px-6">
          <h1 className="font-heading text-2xl">{current.label}</h1>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>
        <div className="flex gap-2 overflow-x-auto border-b px-3 py-2 md:hidden">
          {sections.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1 text-sm',
                section === item.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <main className="flex-1 p-4 md:p-6">
          {me.isLoading ? (
            <Skeleton className="h-40 rounded-2xl" />
          ) : (
            <>
              {section === 'overview' && <Overview name={me.data?.username ?? ''} />}
              {section === 'library' && <LibrarySection />}
              {section === 'tags' && <TagsSection />}
              {section === 'events' && <EventsSection />}
              {section === 'hidden' && <HiddenSection />}
              {section === 'appearance' && (
                <div className="mx-auto max-w-md">
                  <AppearanceFields />
                </div>
              )}
              {section === 'account' && <AccountSection username={me.data?.username ?? ''} />}
            </>
          )}
        </main>
      </div>
    </div>
  )
}

function Nav({ section, onChange }: { section: Section; onChange: (section: Section) => void }) {
  return (
    <nav className="grid gap-1 px-3">
      {sections.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onChange(item.id)}
          className={cn(
            'flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm',
            section === item.id ? 'bg-sidebar-accent font-medium' : 'text-muted-foreground hover:bg-sidebar-accent',
          )}
        >
          <item.icon className="size-4" />
          {item.label}
        </button>
      ))}
      <Link to="/" className="mt-4 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent">
        返回首页
      </Link>
    </nav>
  )
}

function Overview({ name }: { name: string }) {
  const categories = useQuery({ queryKey: ['me', 'categories'], queryFn: api.myCategories })
  const links = useQuery({ queryKey: ['me', 'links'], queryFn: api.myLinks })
  const tags = useQuery({ queryKey: ['me', 'tags'], queryFn: api.myTags })
  const events = useQuery({ queryKey: ['me', 'events'], queryFn: api.myEvents })
  const cards = [
    ['分类', categories.data?.length ?? 0],
    ['链接', links.data?.length ?? 0],
    ['标签', tags.data?.length ?? 0],
    ['日程', events.data?.length ?? 0],
  ] as const
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">私人空间</p>
        <h2 className="font-heading text-3xl">{name ? `${name} 的导航` : '我的导航'}</h2>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          这里的分类、链接、标签和日程只有你能看见。公开内容在首页上可以单独藏起来，不会改到别人的页面。
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        {cards.map(([label, count]) => (
          <div key={label} className="rounded-2xl border bg-card p-4">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="font-heading mt-1 text-3xl">{count}</p>
          </div>
        ))}
      </div>
      <div className="rounded-2xl border bg-card p-4">
        <h3 className="font-medium">最近的链接</h3>
        {(links.data ?? []).length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">还没有自己的链接。去「我的分类与链接」加一条。</p>
        ) : (
          <ul className="mt-3 divide-y text-sm">
            {(links.data ?? []).slice(0, 5).map((link) => (
              <li key={link.id} className="flex items-center gap-2 py-2">
                <AppIcon name={link.name} icon={link.icon} url={link.url} className="size-7 rounded-lg text-sm" />
                <span className="truncate">{link.name}</span>
                <span className="ml-auto truncate text-xs text-muted-foreground">{link.categoryName}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function LibrarySection() {
  const sensors = useSortableSensors()
  const categories = useQuery({ queryKey: ['me', 'categories'], queryFn: api.myCategories })
  const links = useQuery({ queryKey: ['me', 'links'], queryFn: api.myLinks })
  const catalog = useQuery({ queryKey: ['me', 'catalog'], queryFn: api.catalog })
  const [rows, setRows] = useState<Category[]>([])
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [linkOpen, setLinkOpen] = useState(false)
  const [editingLink, setEditingLink] = useState<LinkRecord | null>(null)

  useEffect(() => {
    if (categories.data) setRows(categories.data)
  }, [categories.data])

  const choices = useMemo(() => {
    const map = new Map<number, { id: number; name: string }>()
    for (const item of catalog.data?.categories ?? []) map.set(item.id, item)
    for (const item of categories.data ?? []) map.set(item.id, item)
    return [...map.values()]
  }, [catalog.data, categories.data])

  const saveOrder = useMutation({
    mutationFn: api.reorderMyCategories,
    onSuccess: refreshMine,
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">分类</h2>
          <Button
            size="sm"
            onClick={() => {
              setEditingCategory(null)
              setCategoryOpen(true)
            }}
          >
            <Plus />
            新建分类
          </Button>
        </div>
        {categories.isLoading ? (
          <Skeleton className="h-24 rounded-2xl" />
        ) : rows.length === 0 ? (
          <Empty text="还没有自己的分类。建一个，再把链接放进去。" />
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={(event) => {
              const next = reorderById(rows, event)
              if (!next) return
              setRows(next)
              saveOrder.mutate(next.map((item) => item.id))
            }}
          >
            <SortableContext items={rows.map((item) => item.id)} strategy={verticalListSortingStrategy}>
              <ul className="divide-y rounded-2xl border bg-card">
                {rows.map((category) => (
                  <SortableCategory
                    key={category.id}
                    category={category}
                    onEdit={() => {
                      setEditingCategory(category)
                      setCategoryOpen(true)
                    }}
                    onDelete={() => {
                      void api.deleteMyCategory(category.id).then(refreshMine).catch((error: Error) => toast.error(error.message))
                    }}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">链接</h2>
          <Button
            size="sm"
            onClick={() => {
              setEditingLink(null)
              setLinkOpen(true)
            }}
          >
            <Plus />
            新建链接
          </Button>
        </div>
        {(links.data ?? []).length === 0 ? (
          <Empty text="链接可以放进自己的分类，也可以挂在一个公开分类下面。只有你能看见。" />
        ) : (
          <ul className="divide-y rounded-2xl border bg-card">
            {(links.data ?? []).map((link) => (
              <li key={link.id} className="flex items-center gap-3 px-3 py-2">
                <AppIcon name={link.name} icon={link.icon} url={link.url} className="size-8 rounded-lg text-sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{link.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{link.categoryName}</p>
                </div>
                <div className="ml-auto flex">
                  <Button variant="ghost" size="icon-sm" aria-label="编辑" onClick={() => { setEditingLink(link); setLinkOpen(true) }}>
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="删除"
                    onClick={() => void api.deleteMyLink(link.id).then(refreshMine)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CategoryDialog
        open={categoryOpen}
        category={editingCategory}
        onOpenChange={setCategoryOpen}
      />
      <LinkDialog
        open={linkOpen}
        link={editingLink}
        categories={choices}
        onOpenChange={setLinkOpen}
      />
    </div>
  )
}

function SortableCategory({
  category,
  onEdit,
  onDelete,
}: {
  category: Category
  onEdit: () => void
  onDelete: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: category.id })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="flex items-center gap-2 px-3 py-2"
    >
      <button type="button" className="cursor-grab text-muted-foreground" aria-label={`拖动 ${category.name}`} {...attributes} {...listeners}>
        <GripVertical className="size-4" />
      </button>
      <AppIcon name={category.name} icon={category.icon} className="size-8 rounded-lg text-sm" />
      <span className="truncate text-sm">{category.name}</span>
      <Badge variant="secondary">我的</Badge>
      <span className="ml-auto text-xs text-muted-foreground">{category.linkCount}</span>
      <Button variant="ghost" size="icon-sm" aria-label="编辑" onClick={onEdit}>
        <Pencil />
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="删除" onClick={onDelete}>
        <Trash2 />
      </Button>
    </li>
  )
}

function CategoryDialog({
  open,
  category,
  onOpenChange,
}: {
  open: boolean
  category: Category | null
  onOpenChange: (open: boolean) => void
}) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('lucide:folder')
  useEffect(() => {
    if (!open) return
    setName(category?.name ?? '')
    setIcon(category?.icon || 'lucide:folder')
  }, [open, category])
  const save = useMutation({
    mutationFn: () =>
      category
        ? api.updateMyCategory(category.id, { name, icon, enabled: true })
        : api.createMyCategory({ name, icon, enabled: true }),
    onSuccess: async () => {
      toast.success(category ? '已保存分类' : '已新建分类')
      onOpenChange(false)
      await refreshMine()
    },
    onError: (error: Error) => toast.error(error.message),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        onInteractOutside={keepIconPickerOpen}
        onPointerDownOutside={keepIconPickerOpen}
        onFocusOutside={keepIconPickerOpen}
      >
        <DialogHeader>
          <DialogTitle>{category ? '编辑分类' : '新建分类'}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!name.trim()) {
              toast.error('请填写名称')
              return
            }
            save.mutate()
          }}
        >
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="分类名" aria-label="分类名" />
          <IconPicker value={icon} onChange={setIcon} />
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>保存</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function LinkDialog({
  open,
  link,
  categories,
  onOpenChange,
}: {
  open: boolean
  link: LinkRecord | null
  categories: { id: number; name: string }[]
  onOpenChange: (open: boolean) => void
}) {
  const [name, setName] = useState('')
  const [url, setUrl] = useState('https://')
  const [description, setDescription] = useState('')
  const [icon, setIcon] = useState('favicon')
  const [categoryId, setCategoryId] = useState('')
  useEffect(() => {
    if (!open) return
    setName(link?.name ?? '')
    setUrl(link?.url ?? 'https://')
    setDescription(link?.description ?? '')
    setIcon(link?.icon || 'favicon')
    setCategoryId(String(link?.categoryId ?? categories[0]?.id ?? ''))
  }, [open, link, categories])
  const save = useMutation({
    mutationFn: () => {
      if (!isHttpUrl(url)) throw new Error('请填写以 http:// 或 https:// 开头的链接')
      const id = Number(categoryId)
      if (!id) throw new Error('请选择分类')
      const input = { categoryId: id, name, url, description, icon, enabled: true }
      return link ? api.updateMyLink(link.id, input) : api.createMyLink(input)
    },
    onSuccess: async () => {
      toast.success(link ? '已保存链接' : '已新建链接')
      onOpenChange(false)
      await refreshMine()
    },
    onError: (error: Error) => toast.error(error.message),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-lg"
        onInteractOutside={keepIconPickerOpen}
        onPointerDownOutside={keepIconPickerOpen}
        onFocusOutside={keepIconPickerOpen}
      >
        <DialogHeader>
          <DialogTitle>{link ? '编辑链接' : '新建链接'}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate()
          }}
        >
          <Select value={categoryId} onValueChange={setCategoryId}>
            <SelectTrigger aria-label="分类">
              <SelectValue placeholder="选择分类" />
            </SelectTrigger>
            <SelectContent>
              {categories.map((category) => (
                <SelectItem key={category.id} value={String(category.id)}>
                  {category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="名称" aria-label="名称" />
          <Input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" aria-label="链接" />
          <Textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={2} placeholder="描述，可空" aria-label="描述" />
          <IconPicker value={icon} onChange={setIcon} url={url} allowFavicon />
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>保存</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function TagsSection() {
  const sensors = useSortableSensors()
  const tags = useQuery({ queryKey: ['me', 'tags'], queryFn: api.myTags })
  const [rows, setRows] = useState<Tag[]>([])
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Tag | null>(null)
  useEffect(() => {
    if (tags.data) setRows(tags.data)
  }, [tags.data])
  const saveOrder = useMutation({
    mutationFn: api.reorderMyTags,
    onSuccess: refreshMine,
    onError: (error: Error) => toast.error(error.message),
  })
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => { setEditing(null); setOpen(true) }}>
          <Plus />
          新建标签
        </Button>
      </div>
      {rows.length === 0 ? (
        <Empty text="标签会出现在首页顶栏。默认用网站图标。" />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={(event) => {
            const next = reorderById(rows, event)
            if (!next) return
            setRows(next)
            saveOrder.mutate(next.map((item) => item.id))
          }}
        >
          <SortableContext items={rows.map((item) => item.id)} strategy={verticalListSortingStrategy}>
            <ul className="divide-y rounded-2xl border bg-card">
              {rows.map((tag) => (
                <SortableTag
                  key={tag.id}
                  tag={tag}
                  onEdit={() => { setEditing(tag); setOpen(true) }}
                  onDelete={() => void api.deleteMyTag(tag.id).then(refreshMine)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      <TagDialog open={open} tag={editing} onOpenChange={setOpen} mine />
    </div>
  )
}

function SortableTag({ tag, onEdit, onDelete }: { tag: Tag; onEdit: () => void; onDelete: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: tag.id })
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className="flex items-center gap-2 px-3 py-2">
      <button type="button" className="cursor-grab text-muted-foreground" aria-label={`拖动 ${tag.name}`} {...attributes} {...listeners}>
        <GripVertical className="size-4" />
      </button>
      <AppIcon name={tag.name} icon={tag.icon || 'favicon'} url={tag.url} className="size-7 rounded-lg text-sm" />
      <span className="text-sm">{tag.name}</span>
      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{tag.url}</span>
      <Button variant="ghost" size="icon-sm" aria-label="编辑" onClick={onEdit}><Pencil /></Button>
      <Button variant="ghost" size="icon-sm" aria-label="删除" onClick={onDelete}><Trash2 /></Button>
    </li>
  )
}

export function TagDialog({
  open,
  tag,
  onOpenChange,
  mine,
}: {
  open: boolean
  tag: Tag | null
  onOpenChange: (open: boolean) => void
  mine: boolean
}) {
  const [name, setName] = useState('')
  const [url, setUrl] = useState('https://')
  const [icon, setIcon] = useState('favicon')
  useEffect(() => {
    if (!open) return
    setName(tag?.name ?? '')
    setUrl(tag?.url ?? 'https://')
    setIcon(tag?.icon || 'favicon')
  }, [open, tag])
  const save = useMutation({
    mutationFn: () => {
      if (!isHttpUrl(url)) throw new Error('请填写以 http:// 或 https:// 开头的链接')
      if (mine) {
        return tag ? api.updateMyTag(tag.id, { name, url, icon }) : api.createMyTag({ name, url, icon })
      }
      return tag ? api.updateAdminTag(tag.id, { name, url, icon }) : api.createAdminTag({ name, url, icon })
    },
    onSuccess: async () => {
      toast.success('已保存标签')
      onOpenChange(false)
      await queryClient.invalidateQueries({ queryKey: ['admin', 'tags'] })
      await refreshMine()
    },
    onError: (error: Error) => toast.error(error.message),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        onInteractOutside={keepIconPickerOpen}
        onPointerDownOutside={keepIconPickerOpen}
        onFocusOutside={keepIconPickerOpen}
      >
        <DialogHeader>
          <DialogTitle>{tag ? '编辑标签' : '新建标签'}</DialogTitle>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); save.mutate() }}>
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="标签名" aria-label="标签名" />
          <Input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" aria-label="链接" />
          <IconPicker value={icon} onChange={setIcon} url={url} allowFavicon />
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>保存</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function EventsSection() {
  const events = useQuery({ queryKey: ['me', 'events'], queryFn: api.myEvents })
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<CalendarEvent | null>(null)
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => { setEditing(null); setOpen(true) }}>
          <Plus />
          新建日程
        </Button>
      </div>
      {(events.data ?? []).length === 0 ? (
        <Empty text="生日、待办和当天的事都会出现在日历和首页问候里。" />
      ) : (
        <ul className="divide-y rounded-2xl border bg-card text-sm">
          {(events.data ?? []).map((event) => (
            <li key={event.id} className="flex items-center gap-2 px-3 py-2">
              <span className="font-medium">{event.title}</span>
              <span className="text-xs text-muted-foreground">
                {event.kind === 'birthday' ? '生日' : event.kind === 'todo' ? '待办' : '日程'}
                {' · '}
                {event.eventDate || `${event.calendar === 'lunar' ? '农历' : ''}${event.month}/${event.day}`}
              </span>
              <div className="ml-auto">
                <Button variant="ghost" size="icon-sm" aria-label="编辑" onClick={() => { setEditing(event); setOpen(true) }}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label="删除" onClick={() => void api.deleteMyEvent(event.id).then(refreshMine)}>
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <EventDialog open={open} event={editing} onOpenChange={setOpen} />
    </div>
  )
}

function EventDialog({
  open,
  event,
  onOpenChange,
}: {
  open: boolean
  event: CalendarEvent | null
  onOpenChange: (open: boolean) => void
}) {
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<'birthday' | 'todo' | 'event'>('event')
  const [calendar, setCalendar] = useState<'gregorian' | 'lunar'>('gregorian')
  const [date, setDate] = useState('2026-11-16')
  const [month, setMonth] = useState(1)
  const [day, setDay] = useState(1)
  useEffect(() => {
    if (!open) return
    setTitle(event?.title ?? '')
    setKind(event?.kind ?? 'event')
    setCalendar(event?.calendar ?? 'gregorian')
    setDate(event?.eventDate || '2026-11-16')
    setMonth(event?.month || 1)
    setDay(event?.day || 1)
  }, [open, event])
  const save = useMutation({
    mutationFn: () => {
      const yearly = kind === 'birthday' || calendar === 'lunar'
      const input = {
        title,
        kind,
        calendar: yearly ? calendar : 'gregorian',
        allDay: true,
        repeatYearly: yearly,
        eventDate: yearly ? '' : date,
        month: yearly ? month : Number(date.slice(5, 7)),
        day: yearly ? day : Number(date.slice(8, 10)),
      }
      return event ? api.updateMyEvent(event.id, input) : api.createMyEvent(input)
    },
    onSuccess: async () => {
      toast.success('已保存日程')
      onOpenChange(false)
      await refreshMine()
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const yearly = kind === 'birthday' || calendar === 'lunar'
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{event ? '编辑日程' : '新建日程'}</DialogTitle>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="标题" aria-label="标题" />
          <div className="grid grid-cols-2 gap-2">
            <Select value={kind} onValueChange={(value) => setKind(value as typeof kind)}>
              <SelectTrigger aria-label="类型">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="event">日程</SelectItem>
                <SelectItem value="todo">待办</SelectItem>
                <SelectItem value="birthday">生日</SelectItem>
              </SelectContent>
            </Select>
            <Select value={calendar} onValueChange={(value) => setCalendar(value as typeof calendar)}>
              <SelectTrigger aria-label="历法">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="gregorian">公历</SelectItem>
                <SelectItem value="lunar">农历</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {yearly ? (
            <div className="grid grid-cols-2 gap-2">
              <Input type="number" min={1} max={12} value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="月" />
              <Input type="number" min={1} max={30} value={day} onChange={(e) => setDay(Number(e.target.value))} aria-label="日" />
            </div>
          ) : (
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="日期" />
          )}
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>保存</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function HiddenSection() {
  const catalog = useQuery({ queryKey: ['me', 'catalog'], queryFn: api.catalog })
  const hidden = useQuery({ queryKey: ['me', 'hidden'], queryFn: api.hidden })
  const hiddenCategories = new Set(hidden.data?.categories ?? [])
  const hiddenTags = new Set(hidden.data?.tags ?? [])
  async function toggle(kind: 'category' | 'tag', id: number, hide: boolean) {
    try {
      if (hide) await api.hide(kind, id)
      else await api.unhide(kind, id)
      await refreshMine()
    } catch (error) {
      toast.error((error as Error).message)
    }
  }
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <p className="text-sm text-muted-foreground">藏起来只影响你的首页。公开内容本身还在，管理员和其他人不受影响。</p>
      <section className="space-y-2">
        <h2 className="font-medium">公共分类</h2>
        {(catalog.data?.categories ?? []).length === 0 ? (
          <Empty text="没有可隐藏的公共分类。" />
        ) : (
          <ul className="divide-y rounded-2xl border bg-card">
            {(catalog.data?.categories ?? []).map((category) => (
              <li key={category.id} className="flex items-center justify-between px-3 py-2 text-sm">
                <span className="flex items-center gap-2">
                  <AppIcon name={category.name} icon={category.icon} className="size-7 rounded-lg text-sm" />
                  {category.name}
                </span>
                <Switch
                  checked={!hiddenCategories.has(category.id)}
                  onCheckedChange={(checked) => void toggle('category', category.id, !checked)}
                  aria-label={`${hiddenCategories.has(category.id) ? '显示' : '隐藏'} ${category.name}`}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="space-y-2">
        <h2 className="font-medium">公共标签</h2>
        <ul className="divide-y rounded-2xl border bg-card">
          {(catalog.data?.tags ?? []).map((tag) => (
            <li key={tag.id} className="flex items-center justify-between px-3 py-2 text-sm">
              <span className="flex items-center gap-2">
                <AppIcon name={tag.name} icon={tag.icon || 'favicon'} url={tag.url} className="size-7 rounded-lg text-sm" />
                {tag.name}
              </span>
              <Switch
                checked={!hiddenTags.has(tag.id)}
                onCheckedChange={(checked) => void toggle('tag', tag.id, !checked)}
                aria-label={`${hiddenTags.has(tag.id) ? '显示' : '隐藏'} ${tag.name}`}
              />
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function AccountSection({ username }: { username: string }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const save = useMutation({
    mutationFn: () => {
      if (next.length < 6) throw new Error('新密码至少 6 位')
      if (next !== again) throw new Error('两次输入的新密码不一致')
      return api.changePassword(current, next)
    },
    onSuccess: () => {
      setCurrent('')
      setNext('')
      setAgain('')
      toast.success('密码已更新')
    },
    onError: (error: Error) => toast.error(error.message),
  })
  return (
    <form
      className="mx-auto max-w-md space-y-3 rounded-2xl border bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate()
      }}
    >
      <h2 className="font-medium">修改密码</h2>
      <p className="text-sm text-muted-foreground">当前账号 {username}</p>
      <Input type="password" value={current} onChange={(event) => setCurrent(event.target.value)} placeholder="当前密码" aria-label="当前密码" />
      <Input type="password" value={next} onChange={(event) => setNext(event.target.value)} placeholder="新密码，至少 6 位" aria-label="新密码" />
      <Input type="password" value={again} onChange={(event) => setAgain(event.target.value)} placeholder="再输入一次" aria-label="确认新密码" />
      <Button type="submit" disabled={save.isPending}>更新密码</Button>
    </form>
  )
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-2xl border border-dashed bg-card/70 p-6 text-sm text-muted-foreground">{text}</div>
}
