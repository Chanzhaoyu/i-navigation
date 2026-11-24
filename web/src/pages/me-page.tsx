import { SortableHandle, SortableItem, SortableList } from '@/components/sortable'
import { Dynamic } from '@solidjs/web'
import { Show, createSignal, untrack, createMemo, For } from 'solid-js'
import { useMutation } from '@tanstack/solid-query'
import { useSearchParams } from '@solidjs/router'
import {
  CalendarDays,
  EyeOff,
  FolderTree,
  GripVertical,
  KeyRound,
  LayoutDashboard,
  MonitorSmartphone,
  Palette,
  Pencil,
  Plus,
  Tags,
  Trash2,
} from '@lucide/solid'

import { toast } from '@/components/ui/toast'

import { AppearanceFields } from '@/components/appearance-fields'
import { ManagementLayout } from '@/components/management-layout'
import { ProfileBrandingSection } from '@/components/branding-settings'
import { ConfirmDelete } from '@/components/confirm-delete'
import { EventEditorDialog } from '@/components/event-editor-dialog'
import { IconPicker } from '@/components/icon-picker'
import { PasswordForm } from '@/components/password-form'
import { Field } from '@/components/field'
import { LinkLabel } from '@/components/link-label'
import { AppIcon } from '@/components/site-icon'
import { SortableTag } from '@/components/sortable-tag'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { isHttpUrl, linkAddressError } from '@/lib/format'
import { useAppQuery, invalidateNavigation, queryClient, queryKeys } from '@/lib/query'
import type { CalendarEvent, Category, LinkRecord, Tag } from '@/lib/types'

export type MeSection = 'overview' | 'library' | 'tags' | 'events' | 'hidden' | 'appearance' | 'sessions' | 'account'

const sections: { id: MeSection; label: string; icon: typeof LayoutDashboard }[] = [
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
  const [search, setSearch] = useSearchParams()
  const me = useAppQuery(() => ({ queryKey: queryKeys.me, queryFn: api.me }))
  const current = createMemo(() => sections.find((item) => item.id === search.section) ?? sections[0])
  const selectSection = (next: MeSection) => setSearch({ section: next })

  return (
    <ManagementLayout
      label="个人中心"
      title={current().label}
      navigation={
        <For each={sections} keyed={(item) => item.id}>
          {(item) => (
            <a href={`/me?section=${item().id}`} aria-current={current().id === item().id ? 'page' : undefined}>
              <Dynamic component={item().icon} aria-hidden="true" />
              {item().label}
            </a>
          )}
        </For>
      }
    >
      {me.isLoading ? (
        <Skeleton class="h-40 rounded-2xl" />
      ) : me.isError ? (
        <div class="interior-panel p-5" role="alert">
          <p>暂时无法读取账号信息。</p>
          <Button variant="outline" class="mt-3" onClick={() => void me.refetch()}>
            重试
          </Button>
        </div>
      ) : (
        <>
          {current().id === 'overview' && (
            <Overview name={me.data?.displayName || me.data?.username || ''} onSelect={selectSection} />
          )}
          {current().id === 'library' && <LibrarySection />}
          {current().id === 'tags' && <TagsSection />}
          {current().id === 'events' && <EventsSection />}
          {current().id === 'hidden' && <HiddenSection />}
          {current().id === 'appearance' && (
            <div class="interior-panel max-w-2xl p-5 sm:p-6">
              <AppearanceFields />
            </div>
          )}
          {current().id === 'sessions' && <SessionsSection />}
          {current().id === 'account' && <AccountSection username={me.data?.username ?? ''} />}
        </>
      )}
    </ManagementLayout>
  )
}

function Overview(props: { name: string; onSelect: (section: MeSection) => void }) {
  const categories = useAppQuery(() => ({ queryKey: queryKeys.meCategories, queryFn: api.myCategories }))
  const links = useAppQuery(() => ({ queryKey: queryKeys.meLinks, queryFn: api.myLinks }))
  const tags = useAppQuery(() => ({ queryKey: queryKeys.meTags, queryFn: api.myTags }))
  const events = useAppQuery(() => ({ queryKey: queryKeys.meEvents, queryFn: api.myEvents }))
  const cards = createMemo(
    () =>
      [
        ['分类', categories.data?.length, 'library', FolderTree],
        ['链接', links.data?.length, 'library', LayoutDashboard],
        ['标签', tags.data?.length, 'tags', Tags],
        ['日程', events.data?.length, 'events', CalendarDays],
      ] as const,
  )
  return (
    <div class="space-y-5">
      <h2 class="text-xl font-semibold">{props.name ? `${props.name} 的导航` : '我的导航'}</h2>
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <For each={cards()}>
          {([label, count, target, Icon]) => (
            <button
              type="button"
              class="interior-panel grid gap-3 p-4 text-start hover:border-primary/40"
              onClick={() => props.onSelect(target)}
            >
              <span class="interior-icon">
                <Icon aria-hidden="true" />
              </span>
              <span class="text-sm text-muted-foreground">{label}</span>
              <strong class="text-2xl leading-none tabular-nums">{count ?? '—'}</strong>
            </button>
          )}
        </For>
      </div>
      <div class="rounded-2xl border bg-card p-4">
        <h3 class="font-medium">最近的链接</h3>
        {links.isLoading ? (
          <Skeleton class="mt-3 h-12" />
        ) : links.isError ? (
          <Button variant="outline" class="mt-3" onClick={() => void links.refetch()}>
            重试加载链接
          </Button>
        ) : (links.data ?? []).length === 0 ? (
          <p class="mt-2 text-sm text-muted-foreground">还没有自己的链接。去「我的分类与链接」加一条。</p>
        ) : (
          <ul class="mt-3 divide-y text-sm">
            <For each={(links.data ?? []).slice(0, 5)} keyed={(link) => link.id}>
              {(link) => (
                <li class="flex items-center gap-2 py-2">
                  <AppIcon name={link().name} icon={link().icon} url={link().url} class="size-7 rounded-lg text-sm" />
                  <span class="truncate">{link().name}</span>
                  <span class="ml-auto truncate text-xs text-muted-foreground">{link().categoryName}</span>
                </li>
              )}
            </For>
          </ul>
        )}
      </div>
    </div>
  )
}

function LibrarySection() {
  const categories = useAppQuery(() => ({ queryKey: queryKeys.meCategories, queryFn: api.myCategories }))
  const links = useAppQuery(() => ({ queryKey: queryKeys.meLinks, queryFn: api.myLinks }))
  const catalog = useAppQuery(() => ({ queryKey: queryKeys.meCatalog, queryFn: api.catalog }))
  const [order, setOrder] = createSignal<number[] | null>(null)
  const [categoryOpen, setCategoryOpen] = createSignal(false)
  const [editingCategory, setEditingCategory] = createSignal<Category | null>(null)
  const [linkOpen, setLinkOpen] = createSignal(false)
  const [editingLink, setEditingLink] = createSignal<LinkRecord | null>(null)
  const [pendingDelete, setPendingDelete] = createSignal<{
    kind: 'category' | 'link'
    id: number
    name: string
  } | null>(null)
  const [selectedLinks, setSelectedLinks] = createSignal<Set<number>>(untrack(() => new Set<number>()))
  const [bulkCategory, setBulkCategory] = createSignal('')
  const [bulkDeleteOpen, setBulkDeleteOpen] = createSignal(false)

  const rows = createMemo(() => {
    const source = categories.data ?? []
    const desired = order()
    if (!desired) return source
    const byID = new Map(source.map((category) => [category.id, category]))
    return [
      ...desired.map((id) => byID.get(id)).filter((category): category is Category => category != null),
      ...source.filter((category) => !desired.includes(category.id)),
    ]
  })

  const choices = createMemo(() => {
    const map = new Map<number, { id: number; name: string }>()
    for (const item of catalog.data?.categories ?? []) map.set(item.id, item)
    for (const item of categories.data ?? []) map.set(item.id, item)
    return [...map.values()]
  })

  const activeSelectedLinks = createMemo(() => {
    const ids = new Set((links.data ?? []).map((link) => link.id))
    return new Set([...selectedLinks()].filter((id) => ids.has(id)))
  })

  const saveOrder = useMutation(() => ({
    mutationFn: api.reorderMyCategories,
    onSuccess: async () => {
      setOrder(null)
      await refreshMine()
    },
    onError: (error: Error) => {
      setOrder(null)
      toast.error(error.message)
    },
  }))

  const bulkLinks = useMutation(() => ({
    mutationFn: ({ action, categoryId }: { action: 'enable' | 'disable' | 'move' | 'delete'; categoryId?: number }) =>
      api.bulkMyLinks([...activeSelectedLinks()], action, categoryId),
    onSuccess: async (result, variables) => {
      toast.success(
        variables.action === 'delete' ? `已删除 ${result.deleted} 条链接` : `已更新 ${result.updated} 条链接`,
      )
      setSelectedLinks(new Set<number>())
      setBulkCategory('')
      setBulkDeleteOpen(false)
      await refreshMine()
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  return (
    <div class="max-w-4xl space-y-8">
      <section class="space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="font-medium">分类</h2>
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
          <Skeleton class="h-24 rounded-2xl" />
        ) : rows().length === 0 ? (
          <Empty text="还没有自己的分类。建一个，再把链接放进去。" />
        ) : (
          <SortableList
            label="我的分类排序"
            items={rows()}
            busy={saveOrder.isPending}
            onReorder={(next) => {
              const ids = next.map((item) => item.id)
              setOrder(ids)
              void saveOrder.mutate(ids)
            }}
          >
            {(sorted) => (
              <ul class="divide-y rounded-2xl border bg-card">
                <For each={sorted()} keyed={(category) => category.id}>
                  {(category) => (
                    <SortableCategory
                      category={category()}
                      onEdit={() => {
                        setEditingCategory(category())
                        setCategoryOpen(true)
                      }}
                      onDelete={() => setPendingDelete({ kind: 'category', id: category().id, name: category().name })}
                    />
                  )}
                </For>
              </ul>
            )}
          </SortableList>
        )}
      </section>

      <section class="space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="font-medium">链接</h2>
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
        {activeSelectedLinks().size > 0 && (
          <div class="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/25 p-2">
            <span class="text-sm font-medium">已选 {activeSelectedLinks().size} 条</span>
            <Button
              size="sm"
              variant="outline"
              disabled={bulkLinks.isPending}
              onClick={() => bulkLinks.mutate({ action: 'enable' })}
            >
              启用
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={bulkLinks.isPending}
              onClick={() => bulkLinks.mutate({ action: 'disable' })}
            >
              停用
            </Button>
            <Select value={bulkCategory()} onValueChange={setBulkCategory}>
              <SelectTrigger class="h-8 w-36" aria-label="移动到分类">
                <SelectValue placeholder="移动到…" />
              </SelectTrigger>
              <SelectContent>
                <For each={choices()} keyed={(category) => category.id}>
                  {(category) => <SelectItem value={String(category().id)}>{category().name}</SelectItem>}
                </For>
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="outline"
              disabled={bulkLinks.isPending || !bulkCategory()}
              onClick={() => bulkLinks.mutate({ action: 'move', categoryId: Number(bulkCategory()) })}
            >
              移动
            </Button>
            <Button
              size="sm"
              variant="destructive"
              class="ml-auto"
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
          <ul class="divide-y rounded-2xl border bg-card">
            <For each={links.data ?? []} keyed={(link) => link.id}>
              {(link) => (
                <li class="flex items-center gap-3 px-3 py-2">
                  <input
                    type="checkbox"
                    class="size-4 shrink-0 accent-primary"
                    checked={activeSelectedLinks().has(link().id)}
                    onInput={(event) => {
                      setSelectedLinks((current) => {
                        const next = new Set(current)
                        if (event.target.checked) next.add(link().id)
                        else next.delete(link().id)
                        return next
                      })
                    }}
                    aria-label={`选择 ${link().name}`}
                  />
                  <AppIcon name={link().name} icon={link().icon} url={link().url} class="size-8 rounded-lg text-sm" />
                  <div class="min-w-0">
                    <div class="flex min-w-0 items-center gap-1.5">
                      <p class="truncate text-sm font-medium">{link().name}</p>
                      <LinkLabel label={link().label} color={link().labelColor} />
                    </div>
                    <p class="truncate text-xs text-muted-foreground">{link().categoryName}</p>
                  </div>
                  <div class="ml-auto flex">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="编辑"
                      onClick={() => {
                        setEditingLink(link())
                        setLinkOpen(true)
                      }}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="删除"
                      onClick={() => setPendingDelete({ kind: 'link', id: link().id, name: link().name })}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              )}
            </For>
          </ul>
        )}
      </section>

      {categoryOpen() && <CategoryDialog open category={editingCategory()} onOpenChange={setCategoryOpen} />}
      {linkOpen() && <LinkDialog open link={editingLink()} categories={choices()} onOpenChange={setLinkOpen} />}
      <ConfirmDelete
        open={pendingDelete() != null}
        title={`删除「${pendingDelete()?.name ?? ''}」？`}
        description={
          pendingDelete()?.kind === 'category'
            ? '这个私人分类里的链接也会一起删除，不能恢复。'
            : '这条私人链接会从你的导航中移除，不能恢复。'
        }
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => {
          const record = pendingDelete()
          if (!record) return
          const action = record.kind === 'category' ? api.deleteMyCategory(record.id) : api.deleteMyLink(record.id)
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
        open={bulkDeleteOpen()}
        title={`删除选中的 ${activeSelectedLinks().size} 条链接？`}
        description="链接对应的环境、模板参数、收藏和私人备注会一起清理，不能恢复。"
        onOpenChange={setBulkDeleteOpen}
        onConfirm={() => bulkLinks.mutate({ action: 'delete' })}
      />
    </div>
  )
}

function SortableCategory(props: { category: Category; onEdit: () => void; onDelete: () => void }) {
  return (
    <SortableItem
      value={String(props.category.id)}
      render={(attributes) => <li {...attributes} />}
      class="flex items-center gap-2 px-3 py-2"
    >
      <SortableHandle
        value={String(props.category.id)}
        class="cursor-grab text-muted-foreground"
        aria-label={`拖动 ${props.category.name}`}
      >
        <GripVertical class="size-4" />
      </SortableHandle>
      <AppIcon name={props.category.name} icon={props.category.icon} class="size-8 rounded-lg text-sm" />
      <span class="truncate text-sm">{props.category.name}</span>
      <Badge variant="secondary">我的</Badge>
      <span class="ml-auto text-xs text-muted-foreground">{props.category.linkCount}</span>
      <Button variant="ghost" size="icon-sm" aria-label="编辑" onClick={props.onEdit}>
        <Pencil />
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="删除" onClick={props.onDelete}>
        <Trash2 />
      </Button>
    </SortableItem>
  )
}

function CategoryDialog(props: { open: boolean; category: Category | null; onOpenChange: (open: boolean) => void }) {
  const [name, setName] = createSignal(untrack(() => props.category?.name ?? ''))
  const [icon, setIcon] = createSignal(untrack(() => props.category?.icon || 'lucide:folder'))
  const save = useMutation(() => ({
    mutationFn: () =>
      props.category
        ? api.updateMyCategory(props.category.id, { name: name(), icon: icon(), enabled: true })
        : api.createMyCategory({ name: name(), icon: icon(), enabled: true }),
    onSuccess: async () => {
      toast.success(props.category ? '已保存分类' : '已新建分类')
      props.onOpenChange(false)
      await refreshMine()
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{props.category ? '编辑分类' : '新建分类'}</DialogTitle>
        </DialogHeader>
        <form
          class="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!name().trim()) {
              toast.error('请填写名称')
              return
            }
            save.mutate()
          }}
        >
          <Input value={name()} onValueChange={setName} placeholder="分类名" aria-label="分类名" />
          <IconPicker value={icon()} onChange={setIcon} />
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function LinkDialog(props: {
  open: boolean
  link: LinkRecord | null
  categories: { id: number; name: string }[]
  onOpenChange: (open: boolean) => void
}) {
  const [name, setName] = createSignal(untrack(() => props.link?.name ?? ''))
  const [url, setUrl] = createSignal(untrack(() => props.link?.url ?? ''))
  const [label, setLabel] = createSignal(untrack(() => props.link?.label ?? ''))
  const [description, setDescription] = createSignal(untrack(() => props.link?.description ?? ''))
  const [icon, setIcon] = createSignal(untrack(() => props.link?.icon || 'favicon'))
  const [categoryId, setCategoryId] = createSignal(
    untrack(() => String(props.link?.categoryId ?? props.categories[0]?.id ?? '')),
  )
  const save = useMutation(() => ({
    mutationFn: () => {
      const error = linkAddressError(url())
      if (error) throw new Error(error)
      const id = Number(categoryId())
      if (!id) throw new Error('请选择分类')
      const input = {
        categoryId: id,
        name: name(),
        url: url(),
        label: label(),
        description: description(),
        icon: icon(),
        enabled: props.link?.enabled ?? true,
      }
      return props.link ? api.updateMyLink(props.link.id, input) : api.createMyLink(input)
    },
    onSuccess: async () => {
      toast.success(props.link ? '已保存链接' : '已新建链接')
      props.onOpenChange(false)
      await refreshMine()
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{props.link ? '编辑链接' : '新建链接'}</DialogTitle>
        </DialogHeader>
        <form
          class="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate()
          }}
        >
          <Field label="分类" for="my-link-category">
            <Select value={categoryId()} onValueChange={setCategoryId}>
              <SelectTrigger id="my-link-category" class="w-full" aria-required="true">
                <SelectValue placeholder="选择分类" />
              </SelectTrigger>
              <SelectContent>
                <For each={props.categories} keyed={(category) => category.id}>
                  {(category) => <SelectItem value={String(category().id)}>{category().name}</SelectItem>}
                </For>
              </SelectContent>
            </Select>
          </Field>
          <Field label="名称" for="my-link-name">
            <Input id="my-link-name" required value={name()} onValueChange={setName} />
          </Field>
          <Field label="链接" for="my-link-url">
            <Input
              id="my-link-url"
              required
              inputmode="url"
              autocapitalize="none"
              spellcheck={false}
              value={url()}
              onValueChange={setUrl}
              placeholder="https://example.com"
            />
          </Field>
          <Field label="标识（选填）" for="my-link-label">
            <Input id="my-link-label" value={label()} onValueChange={setLabel} placeholder="如：测试版" />
          </Field>
          <details class="border-t pt-2">
            <summary class="cursor-pointer text-sm text-muted-foreground">更多选项</summary>
            <div class="grid gap-3 pt-3">
              <Field label="描述" for="my-link-description">
                <Textarea id="my-link-description" value={description()} onValueChange={setDescription} rows={2} />
              </Field>
              <Field label="图标" for="my-link-icon">
                <IconPicker id="my-link-icon" value={icon()} onChange={setIcon} url={url()} allowFavicon />
              </Field>
            </div>
          </details>
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function TagsSection() {
  const tags = useAppQuery(() => ({ queryKey: queryKeys.meTags, queryFn: api.myTags }))
  const [order, setOrder] = createSignal<number[] | null>(null)
  const [open, setOpen] = createSignal(false)
  const [editing, setEditing] = createSignal<Tag | null>(null)
  const [pendingDelete, setPendingDelete] = createSignal<Tag | null>(null)
  const rows = createMemo(() => {
    const source = tags.data ?? []
    const desired = order()
    if (!desired) return source
    const byID = new Map(source.map((tag) => [tag.id, tag]))
    return [
      ...desired.map((id) => byID.get(id)).filter((tag): tag is Tag => tag != null),
      ...source.filter((tag) => !desired.includes(tag.id)),
    ]
  })
  const saveOrder = useMutation(() => ({
    mutationFn: api.reorderMyTags,
    onSuccess: async () => {
      setOrder(null)
      await refreshMine()
    },
    onError: (error: Error) => {
      setOrder(null)
      toast.error(error.message)
    },
  }))
  return (
    <div class="max-w-3xl space-y-3">
      <div class="flex justify-end">
        <Button
          size="sm"
          onClick={() => {
            setEditing(null)
            setOpen(true)
          }}
        >
          <Plus />
          新建标签
        </Button>
      </div>
      {rows().length === 0 ? (
        <Empty text="标签会出现在首页顶栏。默认用网站图标。" />
      ) : (
        <SortableList
          label="我的标签排序"
          items={rows()}
          busy={saveOrder.isPending}
          onReorder={(next) => {
            const ids = next.map((item) => item.id)
            setOrder(ids)
            void saveOrder.mutate(ids)
          }}
        >
          {(sorted) => (
            <ul class="divide-y rounded-2xl border bg-card">
              <For each={sorted()} keyed={(tag) => tag.id}>
                {(tag) => (
                  <SortableTag
                    tag={tag()}
                    onEdit={() => {
                      setEditing(tag())
                      setOpen(true)
                    }}
                    onDelete={() => setPendingDelete(tag())}
                  />
                )}
              </For>
            </ul>
          )}
        </SortableList>
      )}
      {open() && <TagDialog open tag={editing()} onOpenChange={setOpen} mine />}
      <ConfirmDelete
        open={pendingDelete() != null}
        title={`删除标签「${pendingDelete()?.name ?? ''}」？`}
        description="这个标签会从你的首页顶栏移除，不能恢复。"
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => {
          const record = pendingDelete()
          if (!record) return
          void api
            .deleteMyTag(record.id)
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

export function TagDialog(props: {
  open: boolean
  tag: Tag | null
  onOpenChange: (open: boolean) => void
  mine: boolean
}) {
  const [name, setName] = createSignal(untrack(() => props.tag?.name ?? ''))
  const [url, setUrl] = createSignal(untrack(() => props.tag?.url ?? 'https://'))
  const [icon, setIcon] = createSignal(untrack(() => props.tag?.icon || 'favicon'))
  const save = useMutation(() => ({
    mutationFn: () => {
      if (!isHttpUrl(url())) throw new Error('请填写以 http:// 或 https:// 开头的链接')
      if (props.mine) {
        return props.tag
          ? api.updateMyTag(props.tag.id, { name: name(), url: url(), icon: icon() })
          : api.createMyTag({ name: name(), url: url(), icon: icon() })
      }
      return props.tag
        ? api.updateAdminTag(props.tag.id, { name: name(), url: url(), icon: icon() })
        : api.createAdminTag({ name: name(), url: url(), icon: icon() })
    },
    onSuccess: async () => {
      toast.success('已保存标签')
      props.onOpenChange(false)
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminTags })
      await refreshMine()
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{props.tag ? '编辑标签' : '新建标签'}</DialogTitle>
        </DialogHeader>
        <form
          class="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate()
          }}
        >
          <Input value={name()} onValueChange={setName} placeholder="标签名" aria-label="标签名" />
          <Input value={url()} onValueChange={setUrl} placeholder="https://" aria-label="链接" />
          <IconPicker value={icon()} onChange={setIcon} url={url()} allowFavicon />
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function EventsSection() {
  const events = useAppQuery(() => ({ queryKey: queryKeys.meEvents, queryFn: api.myEvents }))
  const [editor, setEditor] = createSignal<{ event: CalendarEvent | null } | null>(null)
  const [pendingDelete, setPendingDelete] = createSignal<CalendarEvent | null>(null)
  return (
    <div class="max-w-3xl space-y-3">
      <div class="flex justify-end">
        <Button size="sm" onClick={() => setEditor({ event: null })}>
          <Plus />
          新建日程
        </Button>
      </div>
      {(events.data ?? []).length === 0 ? (
        <Empty text="生日、待办和当天的事都会出现在日历和首页问候里。" />
      ) : (
        <ul class="divide-y rounded-2xl border bg-card text-sm">
          <For each={events.data ?? []} keyed={(event) => event.id}>
            {(event) => (
              <li class="flex items-center gap-2 px-3 py-2">
                <span class="font-medium">{event().title}</span>
                <span class="text-xs text-muted-foreground">
                  {event().kind === 'birthday' ? '生日' : event().kind === 'todo' ? '待办' : '日程'}
                  {' · '}
                  {event().eventDate || `${event().calendar === 'lunar' ? '农历' : ''}${event().month}/${event().day}`}
                  {event().countdown ? ' · 首页倒计时' : ''}
                </span>
                <div class="ml-auto">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="编辑"
                    onClick={() => setEditor({ event: event() })}
                  >
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label="删除" onClick={() => setPendingDelete(event())}>
                    <Trash2 />
                  </Button>
                </div>
              </li>
            )}
          </For>
        </ul>
      )}
      <Show when={editor()} keyed>
        {(currentEditor) => (
          <EventEditorDialog
            open
            event={currentEditor.event}
            isAdmin={false}
            onOpenChange={(open) => !open && setEditor(null)}
          />
        )}
      </Show>
      <ConfirmDelete
        open={pendingDelete() != null}
        title={`删除日程「${pendingDelete()?.title ?? ''}」？`}
        description="日程、首页倒计时和提醒会一起消失，不能恢复。"
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => {
          const record = pendingDelete()
          if (!record) return
          void api
            .deleteMyEvent(record.id)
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
  const catalog = useAppQuery(() => ({ queryKey: queryKeys.meCatalog, queryFn: api.catalog }))
  const hidden = useAppQuery(() => ({ queryKey: queryKeys.meHidden, queryFn: api.hidden }))
  const visibility = useMutation(() => ({
    mutationFn: ({ kind, target, hide }: { kind: 'category' | 'tag'; target: number | 'all'; hide: boolean }) =>
      api.setHidden(kind, target, hide),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.meHidden }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tagsAll }),
        invalidateNavigation(),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  const failure = () => (
    <div class="interior-panel p-5" role="alert">
      <p>暂时无法读取首页可见性设置。</p>
      <Button class="mt-3" variant="outline" onClick={() => void Promise.all([catalog.refetch(), hidden.refetch()])}>
        重试
      </Button>
    </div>
  )

  return (
    <Show when={!catalog.isError && !hidden.isError} fallback={failure()}>
      <Show when={catalog.data && hidden.data} fallback={<Skeleton class="h-44 rounded-2xl" />}>
        <div class="space-y-4">
          <p class="text-sm text-muted-foreground">设置哪些公共分类和快捷标签显示在你的首页。</p>
          <div class="grid items-start gap-4 xl:grid-cols-2">
            <VisibilityGroup
              title="公共分类"
              rows={catalog.data?.categories ?? []}
              hiddenIds={hidden.data?.categories ?? []}
              pending={visibility.isPending}
              onChange={(target, hide) => visibility.mutate({ kind: 'category', target, hide })}
            />
            <VisibilityGroup
              title="公共标签"
              rows={catalog.data?.tags ?? []}
              hiddenIds={hidden.data?.tags ?? []}
              pending={visibility.isPending}
              onChange={(target, hide) => visibility.mutate({ kind: 'tag', target, hide })}
            />
          </div>
        </div>
      </Show>
    </Show>
  )
}

function VisibilityGroup(props: {
  title: string
  rows: { id: number; name: string; icon: string; url?: string }[]
  hiddenIds: number[]
  pending: boolean
  onChange: (target: number | 'all', hide: boolean) => void
}) {
  const hidden = createMemo(() => new Set(props.hiddenIds))
  const hiddenCount = createMemo(() => props.rows.filter((row) => hidden().has(row.id)).length)

  return (
    <section class="interior-panel">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3.5">
        <div>
          <h2 class="font-semibold">{props.title}</h2>
          <p class="text-xs text-muted-foreground" aria-live="polite">
            已隐藏 {hiddenCount()} / {props.rows.length}
          </p>
        </div>
        <div class="flex flex-wrap gap-1.5" role="group" aria-label={`${props.title}批量操作`}>
          <Button
            variant="outline"
            size="sm"
            disabled={props.pending || hiddenCount() === props.rows.length}
            onClick={() => props.onChange('all', true)}
          >
            全选隐藏
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={props.pending || hiddenCount() === 0}
            onClick={() => props.onChange('all', false)}
          >
            全部显示
          </Button>
        </div>
      </div>
      {props.rows.length === 0 ? (
        <p class="px-4 py-5 text-sm text-muted-foreground">暂无{props.title}。</p>
      ) : (
        <ul class="visibility-list" aria-busy={props.pending ? 'true' : 'false'}>
          <For each={props.rows} keyed={(row) => row.id}>
            {(row) => (
              <li class="flex min-w-0 items-center gap-2.5 px-3 py-2">
                <AppIcon name={row().name} icon={row().icon} url={row().url} class="size-7 rounded-md text-sm" />
                <label
                  for={`visibility-${props.title}-${row().id}`}
                  class="min-w-0 flex-1 cursor-pointer break-words text-sm"
                >
                  {row().name}
                </label>
                <Switch
                  id={`visibility-${props.title}-${row().id}`}
                  aria-label={`在首页显示 ${row().name}`}
                  checked={!hidden().has(row().id)}
                  disabled={props.pending}
                  onCheckedChange={(visible) => props.onChange(row().id, !visible)}
                />
              </li>
            )}
          </For>
        </ul>
      )}
    </section>
  )
}

function SessionsSection() {
  const sessions = useAppQuery(() => ({ queryKey: queryKeys.sessions, queryFn: api.sessions }))
  const revoke = useMutation(() => ({
    mutationFn: api.revokeSession,
    onSuccess: async () => {
      toast.success('设备已下线')
      await queryClient.invalidateQueries({ queryKey: queryKeys.sessions })
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  const revokeOthers = useMutation(() => ({
    mutationFn: api.revokeOtherSessions,
    onSuccess: async (result) => {
      toast.success(result.revoked > 0 ? `已下线 ${result.revoked} 台设备` : '没有其他在线设备')
      await queryClient.invalidateQueries({ queryKey: queryKeys.sessions })
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  const others = createMemo(() => (sessions.data ?? []).filter((session) => !session.current))

  return (
    <div class="max-w-3xl space-y-4">
      <div class="flex items-start justify-between gap-4">
        <div>
          <h2 class="font-medium">登录设备</h2>
          <p class="mt-1 text-sm text-muted-foreground">
            修改密码会撤销全部会话；在这里可以单独下线某台设备，或退出除当前设备外的所有会话。
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={others().length === 0 || revokeOthers.isPending}
          onClick={() => revokeOthers.mutate()}
        >
          退出其他设备
        </Button>
      </div>
      {sessions.isLoading && <Skeleton class="h-32 rounded-2xl" />}
      {sessions.isError && (
        <div class="rounded-2xl border bg-card p-4 text-sm">
          <p>{(sessions.error as Error).message}</p>
          <Button class="mt-3" size="sm" variant="outline" onClick={() => sessions.refetch()}>
            重试
          </Button>
        </div>
      )}
      <ul class="divide-y rounded-2xl border bg-card">
        <For each={sessions.data ?? []} keyed={(session) => session.id}>
          {(session) => (
            <li class="flex flex-wrap items-center gap-3 px-4 py-3">
              <span class="grid size-9 shrink-0 place-items-center rounded-xl bg-muted">
                <MonitorSmartphone class="size-4" />
              </span>
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <p class="truncate text-sm font-medium">{sessionDevice(session().userAgent)}</p>
                  {session().current && <Badge class="h-4 px-1.5 text-[10px]">当前设备</Badge>}
                </div>
                <p class="mt-0.5 truncate text-xs text-muted-foreground">
                  {session().ip ? `${session().ip} · ` : ''}最近活动 {formatSessionTime(session().lastSeenAt)}
                </p>
                <p class="truncate text-[11px] text-muted-foreground">
                  登录于 {formatSessionTime(session().createdAt)} · 有效至 {formatSessionTime(session().expiresAt)}
                </p>
              </div>
              {!session().current && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate(session().id)}
                >
                  退出
                </Button>
              )}
            </li>
          )}
        </For>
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

function AccountSection(props: { username: string }) {
  return (
    <div class="mx-auto grid max-w-3xl gap-6">
      <ProfileBrandingSection />
      <section class="rounded-2xl border bg-card p-4">
        <h2 class="mb-3 font-medium">修改密码</h2>
        <PasswordForm username={props.username} compact />
      </section>
    </div>
  )
}

function Empty(props: { text: string }) {
  return <div class="rounded-2xl border border-dashed bg-card/70 p-6 text-sm text-muted-foreground">{props.text}</div>
}
