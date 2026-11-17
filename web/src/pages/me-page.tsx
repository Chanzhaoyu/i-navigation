import { DndContext, closestCenter } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CalendarDays, EyeOff, FolderTree, GripVertical, KeyRound, LayoutDashboard, MonitorSmartphone, Palette, Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { AppearanceFields } from '@/components/appearance-fields'
import { BrandLogo } from '@/components/branding-provider'
import { ProfileBrandingSection } from '@/components/branding-settings'
import { ConfirmDelete } from '@/components/confirm-delete'
import { EventEditorDialog } from '@/components/event-editor-dialog'
import { IconPicker, keepIconPickerOpen } from '@/components/icon-picker'
import { PasswordForm } from '@/components/password-form'
import { reorderById, useSortableSensors } from '@/components/sortable'
import { Field } from '@/components/field'
import { LinkLabel } from '@/components/link-label'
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
import { isHttpUrl, linkAddressError } from '@/lib/format'
import { invalidateNavigation, queryClient, queryKeys } from '@/lib/query'
import type { CalendarEvent, Category, LinkRecord, Tag } from '@/lib/types'
import { cn } from '@/lib/utils'

type Section = 'overview' | 'library' | 'tags' | 'events' | 'hidden' | 'appearance' | 'sessions' | 'account'

const sections: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: '概览', icon: LayoutDashboard },
  { id: 'library', label: '我的分类与链接', icon: FolderTree },
  { id: 'tags', label: '我的标签', icon: Tags },
  { id: 'events', label: '我的日程', icon: CalendarDays },
  { id: 'hidden', label: '隐藏的公共内容', icon: EyeOff },
  { id: 'appearance', label: '外观', icon: Palette },
  { id: 'sessions', label: '登录设备', icon: MonitorSmartphone },
  { id: 'account', label: '账号设置', icon: KeyRound },
]

async function refreshMine() {
  await queryClient.invalidateQueries({ queryKey: queryKeys.me })
  await invalidateNavigation()
  await queryClient.invalidateQueries({ queryKey: queryKeys.tagsAll })
  await queryClient.invalidateQueries({ queryKey: queryKeys.calendarAll })
  await queryClient.invalidateQueries({ queryKey: queryKeys.countdowns })
}

export function MePage() {
  const [section, setSection] = useState<Section>('overview')
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me })
  const current = sections.find((item) => item.id === section) ?? sections[0]

  return (
    <div className="flex min-h-svh bg-background">
      <aside className="hidden w-60 shrink-0 flex-col border-r bg-sidebar md:flex">
        <Link to="/" aria-label="返回首页" className="flex h-14 min-w-0 items-center px-5">
          <BrandLogo textClassName="truncate font-heading text-2xl tracking-tight" />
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
              {section === 'overview' && <Overview name={me.data?.displayName || me.data?.username || ''} />}
              {section === 'library' && <LibrarySection />}
              {section === 'tags' && <TagsSection />}
              {section === 'events' && <EventsSection />}
              {section === 'hidden' && <HiddenSection />}
              {section === 'appearance' && (
                <div className="mx-auto max-w-md">
                  <AppearanceFields />
                </div>
              )}
              {section === 'sessions' && <SessionsSection />}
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
  const categories = useQuery({ queryKey: queryKeys.meCategories, queryFn: api.myCategories })
  const links = useQuery({ queryKey: queryKeys.meLinks, queryFn: api.myLinks })
  const tags = useQuery({ queryKey: queryKeys.meTags, queryFn: api.myTags })
  const events = useQuery({ queryKey: queryKeys.meEvents, queryFn: api.myEvents })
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
  const categories = useQuery({ queryKey: queryKeys.meCategories, queryFn: api.myCategories })
  const links = useQuery({ queryKey: queryKeys.meLinks, queryFn: api.myLinks })
  const catalog = useQuery({ queryKey: queryKeys.meCatalog, queryFn: api.catalog })
  const [order, setOrder] = useState<number[] | null>(null)
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [linkOpen, setLinkOpen] = useState(false)
  const [editingLink, setEditingLink] = useState<LinkRecord | null>(null)
  const [pendingDelete, setPendingDelete] = useState<{
    kind: 'category' | 'link'
    id: number
    name: string
  } | null>(null)
  const [selectedLinks, setSelectedLinks] = useState<Set<number>>(() => new Set())
  const [bulkCategory, setBulkCategory] = useState('')
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)

  const rows = useMemo(() => {
    const source = categories.data ?? []
    if (!order) return source
    const byID = new Map(source.map((category) => [category.id, category]))
    return [
      ...order.map((id) => byID.get(id)).filter((category): category is Category => category != null),
      ...source.filter((category) => !order.includes(category.id)),
    ]
  }, [categories.data, order])

  const choices = useMemo(() => {
    const map = new Map<number, { id: number; name: string }>()
    for (const item of catalog.data?.categories ?? []) map.set(item.id, item)
    for (const item of categories.data ?? []) map.set(item.id, item)
    return [...map.values()]
  }, [catalog.data, categories.data])

  const activeSelectedLinks = useMemo(() => {
    const ids = new Set((links.data ?? []).map((link) => link.id))
    return new Set([...selectedLinks].filter((id) => ids.has(id)))
  }, [links.data, selectedLinks])

  const saveOrder = useMutation({
    mutationFn: api.reorderMyCategories,
    onSuccess: async () => {
      setOrder(null)
      await refreshMine()
    },
    onError: (error: Error) => {
      setOrder(null)
      toast.error(error.message)
    },
  })

  const bulkLinks = useMutation({
    mutationFn: ({ action, categoryId }: { action: 'enable' | 'disable' | 'move' | 'delete'; categoryId?: number }) =>
      api.bulkMyLinks([...activeSelectedLinks], action, categoryId),
    onSuccess: async (result, variables) => {
      toast.success(
        variables.action === 'delete'
          ? `已删除 ${result.deleted} 条链接`
          : `已更新 ${result.updated} 条链接`,
      )
      setSelectedLinks(new Set())
      setBulkCategory('')
      setBulkDeleteOpen(false)
      await refreshMine()
    },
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
              setOrder(next.map((item) => item.id))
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
                    onDelete={() =>
                      setPendingDelete({ kind: 'category', id: category.id, name: category.name })
                    }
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
        {activeSelectedLinks.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/25 p-2">
            <span className="text-sm font-medium">已选 {activeSelectedLinks.size} 条</span>
            <Button size="sm" variant="outline" disabled={bulkLinks.isPending} onClick={() => bulkLinks.mutate({ action: 'enable' })}>
              启用
            </Button>
            <Button size="sm" variant="outline" disabled={bulkLinks.isPending} onClick={() => bulkLinks.mutate({ action: 'disable' })}>
              停用
            </Button>
            <Select value={bulkCategory} onValueChange={setBulkCategory}>
              <SelectTrigger className="h-8 w-36" aria-label="移动到分类">
                <SelectValue placeholder="移动到…" />
              </SelectTrigger>
              <SelectContent>
                {choices.map((category) => (
                  <SelectItem key={category.id} value={String(category.id)}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="outline"
              disabled={bulkLinks.isPending || !bulkCategory}
              onClick={() => bulkLinks.mutate({ action: 'move', categoryId: Number(bulkCategory) })}
            >
              移动
            </Button>
            <Button
              size="sm"
              variant="destructive"
              className="ml-auto"
              disabled={bulkLinks.isPending}
              onClick={() => setBulkDeleteOpen(true)}
            >
              删除
            </Button>
          </div>
        )}
        {(links.data ?? []).length === 0 ? (
          <Empty text="链接可以放进自己的分类，也可以挂在一个公开分类下面。只有你能看见。" />
        ) : (
          <ul className="divide-y rounded-2xl border bg-card">
            {(links.data ?? []).map((link) => (
              <li key={link.id} className="flex items-center gap-3 px-3 py-2">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-primary"
                  checked={activeSelectedLinks.has(link.id)}
                  onChange={(event) => {
                    setSelectedLinks((current) => {
                      const next = new Set(current)
                      if (event.target.checked) next.add(link.id)
                      else next.delete(link.id)
                      return next
                    })
                  }}
                  aria-label={`选择 ${link.name}`}
                />
                <AppIcon name={link.name} icon={link.icon} url={link.url} className="size-8 rounded-lg text-sm" />
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <p className="truncate text-sm font-medium">{link.name}</p>
                    <LinkLabel label={link.label} color={link.labelColor} />
                  </div>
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
                    onClick={() => setPendingDelete({ kind: 'link', id: link.id, name: link.name })}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {categoryOpen && (
        <CategoryDialog
          key={editingCategory?.id ?? 'new'}
          open
          category={editingCategory}
          onOpenChange={setCategoryOpen}
        />
      )}
      {linkOpen && (
        <LinkDialog
          key={editingLink?.id ?? 'new'}
          open
          link={editingLink}
          categories={choices}
          onOpenChange={setLinkOpen}
        />
      )}
      <ConfirmDelete
        open={pendingDelete != null}
        title={`删除「${pendingDelete?.name ?? ''}」？`}
        description={
          pendingDelete?.kind === 'category'
            ? '这个私人分类里的链接也会一起删除，不能恢复。'
            : '这条私人链接会从你的导航中移除，不能恢复。'
        }
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          const action =
            pendingDelete.kind === 'category'
              ? api.deleteMyCategory(pendingDelete.id)
              : api.deleteMyLink(pendingDelete.id)
          void action
            .then(async () => {
              setPendingDelete(null)
              toast.success('已删除')
              await refreshMine()
            })
            .catch((error: Error) => toast.error(error.message))
        }}
      />
      <ConfirmDelete
        open={bulkDeleteOpen}
        title={`删除选中的 ${activeSelectedLinks.size} 条链接？`}
        description="链接对应的环境、模板参数、收藏和私人备注会一起清理，不能恢复。"
        onOpenChange={setBulkDeleteOpen}
        onConfirm={() => bulkLinks.mutate({ action: 'delete' })}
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
  const [name, setName] = useState(category?.name ?? '')
  const [icon, setIcon] = useState(category?.icon || 'lucide:folder')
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
  const [name, setName] = useState(link?.name ?? '')
  const [url, setUrl] = useState(link?.url ?? '')
  const [label, setLabel] = useState(link?.label ?? '')
  const [description, setDescription] = useState(link?.description ?? '')
  const [icon, setIcon] = useState(link?.icon || 'favicon')
  const [categoryId, setCategoryId] = useState(String(link?.categoryId ?? categories[0]?.id ?? ''))
  const save = useMutation({
    mutationFn: () => {
      const error = linkAddressError(url)
      if (error) throw new Error(error)
      const id = Number(categoryId)
      if (!id) throw new Error('请选择分类')
      const input = { categoryId: id, name, url, label, description, icon, enabled: link?.enabled ?? true }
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
          <Field label="分类" htmlFor="my-link-category">
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger id="my-link-category" className="w-full" aria-required="true">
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
          </Field>
          <Field label="名称" htmlFor="my-link-name">
            <Input id="my-link-name" required value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="链接" htmlFor="my-link-url">
            <Input id="my-link-url" required inputMode="url" autoCapitalize="none" spellCheck={false} value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com" />
          </Field>
          <Field label="标识（选填）" htmlFor="my-link-label">
            <Input id="my-link-label" value={label} onChange={(event) => setLabel(event.target.value)} placeholder="如：测试版" />
          </Field>
          <details className="border-t pt-2">
            <summary className="cursor-pointer text-sm text-muted-foreground">更多选项</summary>
            <div className="grid gap-3 pt-3">
              <Field label="描述" htmlFor="my-link-description">
                <Textarea id="my-link-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={2} />
              </Field>
              <Field label="图标" htmlFor="my-link-icon">
                <IconPicker id="my-link-icon" value={icon} onChange={setIcon} url={url} allowFavicon />
              </Field>
            </div>
          </details>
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
  const tags = useQuery({ queryKey: queryKeys.meTags, queryFn: api.myTags })
  const [order, setOrder] = useState<number[] | null>(null)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Tag | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Tag | null>(null)
  const rows = useMemo(() => {
    const source = tags.data ?? []
    if (!order) return source
    const byID = new Map(source.map((tag) => [tag.id, tag]))
    return [
      ...order.map((id) => byID.get(id)).filter((tag): tag is Tag => tag != null),
      ...source.filter((tag) => !order.includes(tag.id)),
    ]
  }, [tags.data, order])
  const saveOrder = useMutation({
    mutationFn: api.reorderMyTags,
    onSuccess: async () => {
      setOrder(null)
      await refreshMine()
    },
    onError: (error: Error) => {
      setOrder(null)
      toast.error(error.message)
    },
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
            setOrder(next.map((item) => item.id))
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
                  onDelete={() => setPendingDelete(tag)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      {open && (
        <TagDialog
          key={editing?.id ?? 'new'}
          open
          tag={editing}
          onOpenChange={setOpen}
          mine
        />
      )}
      <ConfirmDelete
        open={pendingDelete != null}
        title={`删除标签「${pendingDelete?.name ?? ''}」？`}
        description="这个标签会从你的首页顶栏移除，不能恢复。"
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          void api
            .deleteMyTag(pendingDelete.id)
            .then(async () => {
              setPendingDelete(null)
              toast.success('标签已删除')
              await refreshMine()
            })
            .catch((error: Error) => toast.error(error.message))
        }}
      />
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
  const [name, setName] = useState(tag?.name ?? '')
  const [url, setUrl] = useState(tag?.url ?? 'https://')
  const [icon, setIcon] = useState(tag?.icon || 'favicon')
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
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminTags })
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
  const events = useQuery({ queryKey: queryKeys.meEvents, queryFn: api.myEvents })
  const [editor, setEditor] = useState<{ event: CalendarEvent | null } | null>(null)
  const [pendingDelete, setPendingDelete] = useState<CalendarEvent | null>(null)
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setEditor({ event: null })}>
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
                {event.countdown ? ' · 首页倒计时' : ''}
              </span>
              <div className="ml-auto">
                <Button variant="ghost" size="icon-sm" aria-label="编辑" onClick={() => setEditor({ event })}>
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="删除"
                  onClick={() => setPendingDelete(event)}
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editor && (
        <EventEditorDialog
          key={editor.event?.id ?? 'new'}
          open
          event={editor.event}
          isAdmin={false}
          onOpenChange={(open) => !open && setEditor(null)}
        />
      )}
      <ConfirmDelete
        open={pendingDelete != null}
        title={`删除日程「${pendingDelete?.title ?? ''}」？`}
        description="日程、首页倒计时和提醒会一起消失，不能恢复。"
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          void api
            .deleteMyEvent(pendingDelete.id)
            .then(async () => {
              setPendingDelete(null)
              toast.success('日程已删除')
              await refreshMine()
            })
            .catch((error: Error) => toast.error(error.message))
        }}
      />
    </div>
  )
}

function HiddenSection() {
  const catalog = useQuery({ queryKey: queryKeys.meCatalog, queryFn: api.catalog })
  const hidden = useQuery({ queryKey: queryKeys.meHidden, queryFn: api.hidden })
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

function SessionsSection() {
  const sessions = useQuery({ queryKey: queryKeys.sessions, queryFn: api.sessions })
  const revoke = useMutation({
    mutationFn: api.revokeSession,
    onSuccess: async () => {
      toast.success('设备已下线')
      await queryClient.invalidateQueries({ queryKey: queryKeys.sessions })
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const revokeOthers = useMutation({
    mutationFn: api.revokeOtherSessions,
    onSuccess: async (result) => {
      toast.success(result.revoked > 0 ? `已下线 ${result.revoked} 台设备` : '没有其他在线设备')
      await queryClient.invalidateQueries({ queryKey: queryKeys.sessions })
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const others = (sessions.data ?? []).filter((session) => !session.current)

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-medium">登录设备</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            修改密码会撤销全部会话；在这里可以单独下线某台设备，或退出除当前设备外的所有会话。
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={others.length === 0 || revokeOthers.isPending}
          onClick={() => revokeOthers.mutate()}
        >
          退出其他设备
        </Button>
      </div>
      {sessions.isLoading && <Skeleton className="h-32 rounded-2xl" />}
      {sessions.isError && (
        <div className="rounded-2xl border bg-card p-4 text-sm">
          <p>{(sessions.error as Error).message}</p>
          <Button className="mt-3" size="sm" variant="outline" onClick={() => sessions.refetch()}>
            重试
          </Button>
        </div>
      )}
      <ul className="divide-y rounded-2xl border bg-card">
        {(sessions.data ?? []).map((session) => (
          <li key={session.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted">
              <MonitorSmartphone className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-medium">{sessionDevice(session.userAgent)}</p>
                {session.current && <Badge className="h-4 px-1.5 text-[10px]">当前设备</Badge>}
              </div>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {session.ip ? `${session.ip} · ` : ''}最近活动 {formatSessionTime(session.lastSeenAt)}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                登录于 {formatSessionTime(session.createdAt)} · 有效至 {formatSessionTime(session.expiresAt)}
              </p>
            </div>
            {!session.current && (
              <Button
                variant="ghost"
                size="sm"
                disabled={revoke.isPending}
                onClick={() => revoke.mutate(session.id)}
              >
                退出
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function sessionDevice(userAgent: string) {
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /Chrome\//.test(userAgent)
      ? 'Chrome'
      : /Firefox\//.test(userAgent)
        ? 'Firefox'
        : /Safari\//.test(userAgent)
          ? 'Safari'
          : '浏览器'
  const system = /iPhone|iPad/.test(userAgent)
    ? 'iOS/iPadOS'
    : /Android/.test(userAgent)
      ? 'Android'
      : /Macintosh/.test(userAgent)
        ? 'macOS'
        : /Windows/.test(userAgent)
          ? 'Windows'
          : /Linux/.test(userAgent)
            ? 'Linux'
            : '未知系统'
  return `${browser} · ${system}`
}

function formatSessionTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

function AccountSection({ username }: { username: string }) {
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <ProfileBrandingSection />
      <section className="rounded-2xl border bg-card p-4">
        <h2 className="mb-3 font-medium">修改密码</h2>
        <PasswordForm username={username} compact />
      </section>
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-2xl border border-dashed bg-card/70 p-6 text-sm text-muted-foreground">{text}</div>
}
