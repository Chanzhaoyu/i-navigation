import { SortableHandle, SortableItem, SortableList } from '@/components/sortable'
import { createSignal, untrack, createMemo, For } from 'solid-js'
import { useMutation } from '@tanstack/solid-query'
import { useSearchParams } from '@solidjs/router'
import { ChevronDown, GripVertical, Pencil, Plus, Trash2 } from '@lucide/solid'

import { createForm } from '@/lib/form'
import { toast } from '@/components/ui/toast'
import { z } from 'zod'

import { Field } from '@/components/field'
import { LinkLabel } from '@/components/link-label'
import { LinkParamsEditor, type ParamDraft } from '@/components/link-params-editor'
import { AppIcon } from '@/components/site-icon'
import { IconPicker } from '@/components/icon-picker'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { hostnameOf, linkAddressError } from '@/lib/format'
import { useAppQuery, invalidateNavigation, queryClient, queryKeys } from '@/lib/query'
import { cn } from '@/lib/utils'
import type { Category, LinkRecord } from '@/lib/types'

const schema = z.object({
  categoryId: z.string().min(1, '请选择分类'),
  name: z.string().trim().min(1, '请填写名称').max(128, '名称最多 128 个字'),
  url: z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      const message = linkAddressError(value)
      if (message) ctx.addIssue({ code: 'custom', message })
    }),
  label: z
    .string()
    .trim()
    .refine((value) => [...value].length <= 32, '标识最多 32 个字'),
  publicNote: z
    .string()
    .trim()
    .refine((value) => [...value].length <= 4000, '公开备注最多 4000 个字'),
  description: z.string().trim().max(512, '描述最多 512 个字'),
  icon: z.string().trim().max(100000, '图标太长'),
  enabled: z.boolean(),
})

type FormValues = z.infer<typeof schema>
type LinkSubmission = FormValues & {
  params: (Omit<ParamDraft, 'id' | 'options'> & { options: string[] })[]
}

export function LinksPage() {
  const [search, setSearch] = useSearchParams()
  const categories = useAppQuery(() => ({ queryKey: queryKeys.categories, queryFn: api.categories }))
  const [selectedId, setSelectedId] = createSignal<number | null>(null)
  const [order, setOrder] = createSignal<number[] | null>(null)
  const [open, setOpen] = createSignal(untrack(() => search.new === '1' || search.new === 'true'))
  const [editing, setEditing] = createSignal<LinkRecord | null>(null)
  const [pendingDelete, setPendingDelete] = createSignal<LinkRecord | null>(null)
  const [selectedLinkIds, setSelectedLinkIds] = createSignal<Set<number>>(untrack(() => new Set<number>()))
  const [bulkCategory, setBulkCategory] = createSignal('')
  const [bulkDeleteOpen, setBulkDeleteOpen] = createSignal(false)

  const selectedCategoryId = createMemo(() => {
    if (!categories.isSuccess) return null
    const list = categories.data ?? []
    const selected = selectedId()
    return list.some((category) => category.id === selected) ? selected : (list[0]?.id ?? null)
  })

  const links = useAppQuery(() => ({
    queryKey: queryKeys.linksByCategory(selectedCategoryId() ?? 0),
    queryFn: ({ queryKey: [, categoryId] }) => api.links(categoryId),
    enabled: selectedCategoryId() != null,
  }))

  const rows = createMemo(() => {
    const source = selectedCategoryId() == null ? [] : (links.data ?? [])
    const desired = order()
    if (!desired) return source
    const byID = new Map(source.map((link) => [link.id, link]))
    return [
      ...desired.map((id) => byID.get(id)).filter((link): link is LinkRecord => link != null),
      ...source.filter((link) => !desired.includes(link.id)),
    ]
  })

  const activeSelectedIds = createMemo(() => {
    const ids = new Set(rows().map((row) => row.id))
    return new Set([...selectedLinkIds()].filter((id) => ids.has(id)))
  })

  const saveOrder = useMutation(() => ({
    mutationFn: api.reorderLinks,
    onError: (error: Error) => {
      setOrder(null)
      toast.error(error.message)
      void queryClient.invalidateQueries({ queryKey: queryKeys.links })
    },
    onSuccess: async () => {
      setOrder(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await invalidateNavigation()
    },
  }))

  const save = useMutation(() => ({
    mutationFn: (values: LinkSubmission) => {
      const input = {
        categoryId: Number(values.categoryId),
        name: values.name,
        url: values.url,
        description: values.description,
        publicNote: values.publicNote,
        icon: values.icon,
        enabled: values.enabled,
        label: values.label,
        params: values.params,
      }
      const link = editing()
      return link ? api.updateLink(link.id, input) : api.createLink(input)
    },
    onSuccess: async () => {
      setOrder(null)
      toast.success(editing() ? '链接已保存' : '链接已创建')
      setEditorOpen(false)
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await invalidateNavigation()
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  const remove = useMutation(() => ({
    mutationFn: api.deleteLink,
    onSuccess: async () => {
      setOrder(null)
      toast.success('链接已删除')
      setPendingDelete(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await invalidateNavigation()
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  const toggle = useMutation(() => ({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => api.updateLink(id, { enabled }),
    onSuccess: async () => {
      setOrder(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await invalidateNavigation()
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  const bulk = useMutation(() => ({
    mutationFn: ({ action, categoryId }: { action: 'enable' | 'disable' | 'move' | 'delete'; categoryId?: number }) =>
      api.bulkLinks([...activeSelectedIds()], action, categoryId),
    onSuccess: async (result, variables) => {
      toast.success(
        variables.action === 'delete' ? `已删除 ${result.deleted} 条链接` : `已更新 ${result.updated} 条链接`,
      )
      setSelectedLinkIds(new Set<number>())
      setBulkCategory('')
      setBulkDeleteOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.links }),
        queryClient.invalidateQueries({ queryKey: queryKeys.categories }),
        invalidateNavigation(),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  function toggleSelected(id: number, checked: boolean) {
    setSelectedLinkIds((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function toggleAll(checked: boolean) {
    setSelectedLinkIds(checked ? new Set(rows().map((row) => row.id)) : new Set<number>())
  }

  function reorder(next: LinkRecord[]) {
    setOrder(next.map((item) => item.id))
    saveOrder.mutate(next.map((item) => item.id))
  }

  const selected = createMemo(() => categories.data?.find((item) => item.id === selectedCategoryId()) ?? null)

  function setEditorOpen(next: boolean) {
    setOpen(next)
    if (!next && search.new) {
      setSearch({ new: undefined }, { replace: true })
    }
  }

  return (
    <div class="grid gap-4 xl:grid-cols-[12rem_minmax(0,1fr)]">
      <aside class="h-fit rounded-xl border bg-card p-2">
        <p class="px-2 py-1.5 text-xs font-medium text-muted-foreground">分类</p>
        {categories.isLoading && <Skeleton class="h-12" />}
        {categories.isError && (
          <div class="px-2 pb-2 text-sm">
            <p>分类暂时无法加载。</p>
            <Button size="sm" variant="outline" class="mt-2" onClick={() => void categories.refetch()}>
              重试
            </Button>
          </div>
        )}
        {categories.data?.length === 0 && (
          <p class="px-2 py-3 text-sm text-muted-foreground">
            还没有分类。
            <a href="/admin/categories" class="ml-1 text-primary underline-offset-4 hover:underline">
              去创建
            </a>
          </p>
        )}
        <div class="flex gap-1 overflow-x-auto p-0.5 xl:grid" role="group" aria-label="链接分类">
          <For each={categories.data} keyed={(category) => category.id}>
            {(category) => (
              <button
                type="button"
                onClick={() => {
                  setSelectedId(category().id)
                  setOrder(null)
                  setSelectedLinkIds(new Set<number>())
                }}
                aria-pressed={category().id === selectedCategoryId() ? 'true' : 'false'}
                class={cn(
                  'flex shrink-0 items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm',
                  category().id === selectedCategoryId() ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                )}
              >
                <span class="flex min-w-0 items-center gap-1.5">
                  <AppIcon name={category().name} icon={category().icon} class="size-5 rounded text-[11px]" />
                  <span class="truncate">{category().name}</span>
                </span>
                <span class="text-xs opacity-70">{category().linkCount}</span>
              </button>
            )}
          </For>
        </div>
      </aside>

      <section class="min-w-0">
        <div class="mb-4 flex items-center justify-between gap-3">
          <h2 class="min-w-0 break-words font-semibold">{selected()?.name ?? '分类链接'}</h2>
          <Button
            disabled={categories.isLoading}
            onClick={() => {
              if (!categories.data?.length) {
                toast.error('先创建一个分类')
                return
              }
              setEditing(null)
              setEditorOpen(true)
            }}
          >
            <Plus />
            新建链接
          </Button>
        </div>

        {links.isLoading && <Skeleton class="h-64 rounded-xl" />}
        {links.isError && (
          <div class="rounded-xl border bg-card p-6">
            <p>{(links.error as Error).message}</p>
            <Button class="mt-3" variant="outline" onClick={() => links.refetch()}>
              重试
            </Button>
          </div>
        )}
        {links.isSuccess && rows().length === 0 && (
          <div class="rounded-xl border border-dashed bg-card p-10 text-center">
            <p class="font-heading text-2xl">这个分类还是空的</p>
            <p class="mt-2 text-sm text-muted-foreground">添加第一条常去的链接。</p>
          </div>
        )}
        {rows().length > 0 && (
          <div class="rounded-xl border bg-card">
            {activeSelectedIds().size > 0 && (
              <div class="flex flex-wrap items-center gap-2 border-b bg-muted/25 px-3 py-2">
                <span class="text-sm font-medium">已选 {activeSelectedIds().size} 条</span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={bulk.isPending}
                  onClick={() => bulk.mutate({ action: 'enable' })}
                >
                  启用
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={bulk.isPending}
                  onClick={() => bulk.mutate({ action: 'disable' })}
                >
                  停用
                </Button>
                <Select value={bulkCategory()} onValueChange={setBulkCategory}>
                  <SelectTrigger class="h-8 w-36" aria-label="移动到分类">
                    <SelectValue placeholder="移动到…" />
                  </SelectTrigger>
                  <SelectContent>
                    <For each={categories.data ?? []} keyed={(category) => category.id}>
                      {(category) => <SelectItem value={String(category().id)}>{category().name}</SelectItem>}
                    </For>
                  </SelectContent>
                </Select>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={bulk.isPending || !bulkCategory()}
                  onClick={() => bulk.mutate({ action: 'move', categoryId: Number(bulkCategory()) })}
                >
                  移动
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  class="ml-auto"
                  disabled={bulk.isPending}
                  onClick={() => setBulkDeleteOpen(true)}
                >
                  删除
                </Button>
              </div>
            )}
            <SortableList label="当前分类的链接排序" items={rows()} busy={saveOrder.isPending} onReorder={reorder}>
              {(sorted) => (
                <Table label="当前分类的链接" class="management-table table-fixed">
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col" class="w-9">
                        <input
                          type="checkbox"
                          class="size-4 accent-primary"
                          checked={rows().length > 0 && rows().every((row) => activeSelectedIds().has(row.id))}
                          onInput={(event) => toggleAll(event.target.checked)}
                          aria-label="全选当前分类"
                        />
                      </TableHead>
                      <TableHead scope="col" aria-label="排序" class="w-9" />
                      <TableHead scope="col">链接</TableHead>
                      <TableHead scope="col" class="management-table-address w-[23%]">
                        地址
                      </TableHead>
                      <TableHead scope="col" class="w-12">
                        启用
                      </TableHead>
                      <TableHead scope="col" class="w-18 text-end">
                        操作
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <For each={sorted()} keyed={(row) => row.id}>
                      {(row) => (
                        <LinkRow
                          link={row()}
                          selected={activeSelectedIds().has(row().id)}
                          onSelect={(checked) => toggleSelected(row().id, checked)}
                          onEdit={() => {
                            setEditing(row())
                            setEditorOpen(true)
                          }}
                          onDelete={() => setPendingDelete(row())}
                          onToggle={(enabled) => toggle.mutate({ id: row().id, enabled })}
                        />
                      )}
                    </For>
                  </TableBody>
                </Table>
              )}
            </SortableList>
          </div>
        )}
      </section>

      {open() && categories.isSuccess && (
        <LinkDialog
          open
          editing={editing()}
          categories={categories.data ?? []}
          defaultCategoryId={selectedCategoryId()}
          pending={save.isPending}
          onOpenChange={setEditorOpen}
          onSubmit={(values) => save.mutate(values)}
        />
      )}

      <AlertDialog open={pendingDelete() !== null} onOpenChange={(next) => !next && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除「{pendingDelete()?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>只删除这一条链接。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const record = pendingDelete()
                if (record) void remove.mutate(record.id)
              }}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={bulkDeleteOpen()} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除选中的 {activeSelectedIds().size} 条链接？</AlertDialogTitle>
            <AlertDialogDescription>对应的环境、模板参数、收藏和私人备注会一起清理，不能恢复。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => bulk.mutate({ action: 'delete' })}>
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function LinkRow(props: {
  link: LinkRecord
  selected: boolean
  onSelect: (checked: boolean) => void
  onEdit: () => void
  onDelete: () => void
  onToggle: (enabled: boolean) => void
}) {
  return (
    <SortableItem
      value={String(props.link.id)}
      render={(attributes) => <tr {...attributes} data-slot="table-row" />}
      class={props.selected ? 'bg-primary/5' : undefined}
    >
      <TableCell>
        <input
          type="checkbox"
          class="size-4 accent-primary"
          checked={props.selected}
          onInput={(event) => props.onSelect(event.target.checked)}
          aria-label={`选择 ${props.link.name}`}
        />
      </TableCell>
      <TableCell>
        <SortableHandle
          value={String(props.link.id)}
          class="cursor-grab rounded-md p-1 text-muted-foreground hover:bg-muted active:cursor-grabbing"
          aria-label={`拖动 ${props.link.name}`}
        >
          <GripVertical class="size-4" />
        </SortableHandle>
      </TableCell>
      <TableCell class="whitespace-normal">
        <span class="flex items-center gap-2">
          <span class="management-table-icon shrink-0" aria-hidden="true">
            <AppIcon name={props.link.name} icon={props.link.icon} url={props.link.url} class="size-8 rounded-lg" />
          </span>
          <span class="min-w-0">
            <span class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span class="min-w-0 wrap-anywhere font-medium">{props.link.name}</span>
              <LinkLabel label={props.link.label} color={props.link.labelColor} />
            </span>
            {props.link.description && (
              <span class="block truncate text-xs text-muted-foreground">{props.link.description}</span>
            )}
            <span class="management-table-address-inline truncate text-xs text-muted-foreground">
              {hostnameOf(props.link.url)}
            </span>
          </span>
        </span>
      </TableCell>
      <TableCell class="management-table-address truncate text-muted-foreground">
        {hostnameOf(props.link.url)}
      </TableCell>
      <TableCell>
        <Switch
          checked={props.link.enabled}
          onCheckedChange={props.onToggle}
          aria-label={`${props.link.enabled ? '关闭' : '启用'} ${props.link.name}`}
        />
      </TableCell>
      <TableCell>
        <div class="flex justify-end">
          <Button variant="ghost" size="icon-sm" aria-label={`编辑 ${props.link.name}`} onClick={props.onEdit}>
            <Pencil />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`删除 ${props.link.name}`} onClick={props.onDelete}>
            <Trash2 />
          </Button>
        </div>
      </TableCell>
    </SortableItem>
  )
}

function LinkDialog(props: {
  open: boolean
  editing: LinkRecord | null
  categories: Category[]
  defaultCategoryId: number | null
  pending: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (values: LinkSubmission) => void
}) {
  const [params, setParams] = createSignal<ParamDraft[]>(
    untrack(() =>
      (props.editing?.params ?? []).map((param, index) => ({
        id: index + 1,
        key: param.key,
        label: param.label,
        defaultValue: param.defaultValue,
        type: (param.type as ParamDraft['type']) || 'text',
        options: (param.options ?? []).join(', '),
        required: param.required,
      })),
    ),
  )
  const [advanced, setAdvanced] = createSignal(false)
  const form = createForm<FormValues>({
    schema: () => schema,
    initial: () => ({
      categoryId: String(props.editing?.categoryId ?? props.defaultCategoryId ?? ''),
      name: props.editing?.name ?? '',
      url: props.editing?.url ?? '',
      label: props.editing?.label ?? '',
      publicNote: props.editing?.publicNote ?? '',
      description: props.editing?.description ?? '',
      icon: props.editing?.icon || 'favicon',
      enabled: props.editing?.enabled ?? true,
    }),
  })

  const categoryId = () => form.values().categoryId
  const icon = () => form.values().icon
  const url = () => form.values().url
  const enabled = () => form.values().enabled

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent class="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader class="shrink-0 border-b px-4 py-4 pr-12">
          <DialogTitle>{props.editing ? '编辑链接' : '新建链接'}</DialogTitle>
          <DialogDescription>选择分类，填好名称和链接即可保存。</DialogDescription>
        </DialogHeader>
        <form
          class="flex min-h-0 flex-col"
          novalidate
          onSubmit={form.submit(
            (values) =>
              props.onSubmit({
                ...values,
                params: params().map((param) => ({
                  key: param.key,
                  label: param.label,
                  defaultValue: param.defaultValue,
                  type: param.type,
                  options: param.options
                    .split(/[,，]/)
                    .map((item) => item.trim())
                    .filter(Boolean),
                  required: param.required,
                })),
              }),
            (errors) => {
              if (errors.description || errors.publicNote || errors.icon) setAdvanced(true)
            },
          )}
        >
          <div class="grid min-h-0 content-start gap-4 overflow-y-auto p-4">
            <Field label="分类" for="link-category" error={form.errors().categoryId}>
              <Select value={categoryId()} onValueChange={(value) => form.setValue('categoryId', value ?? '', true)}>
                <SelectTrigger
                  id="link-category"
                  class="w-full"
                  aria-required="true"
                  aria-invalid={form.errors().categoryId ? 'true' : 'false'}
                >
                  <SelectValue placeholder="选择分类" />
                </SelectTrigger>
                <SelectContent>
                  <For each={props.categories} keyed={(category) => category.id}>
                    {(category) => <SelectItem value={String(category().id)}>{category().name}</SelectItem>}
                  </For>
                </SelectContent>
              </Select>
            </Field>
            <Field label="名称" for="link-name" error={form.errors().name}>
              <Input
                id="link-name"
                required
                aria-invalid={form.errors().name ? 'true' : 'false'}
                aria-describedby={form.errors().name ? 'link-name-message' : undefined}
                {...form.field('name')}
              />
            </Field>
            <Field label="链接" for="link-url" error={form.errors().url}>
              <Input
                id="link-url"
                required
                inputmode="url"
                autocapitalize="none"
                spellcheck={false}
                placeholder="https://example.com"
                aria-invalid={form.errors().url ? 'true' : 'false'}
                aria-describedby={form.errors().url ? 'link-url-message' : undefined}
                {...form.field('url')}
              />
            </Field>
            <Field label="标识（选填）" for="link-label" error={form.errors().label}>
              <Input
                id="link-label"
                placeholder="如：测试版"
                aria-invalid={form.errors().label ? 'true' : 'false'}
                aria-describedby={form.errors().label ? 'link-label-message' : undefined}
                {...form.field('label')}
              />
            </Field>
            <details
              open={advanced()}
              onToggle={(event) => setAdvanced(event.currentTarget.open)}
              class="group border-t pt-2"
            >
              <summary class="flex cursor-pointer list-none items-center justify-between rounded-md py-1.5 text-sm text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                更多选项
                <ChevronDown aria-hidden="true" class="size-4 group-open:rotate-180" />
              </summary>
              <div class="grid gap-4 pt-3">
                <Field label="描述" for="link-description" error={form.errors().description}>
                  <Textarea id="link-description" rows={2} {...form.field('description')} />
                </Field>
                <Field label="图标" for="link-icon" error={form.errors().icon}>
                  <IconPicker
                    id="link-icon"
                    value={icon()}
                    url={url()}
                    allowFavicon
                    onChange={(value) => form.setValue('icon', value, true)}
                  />
                </Field>
                <Field label="公开备注" for="link-note" error={form.errors().publicNote}>
                  <Textarea
                    id="link-note"
                    rows={2}
                    placeholder="所有人可见。支持 **加粗**。"
                    {...form.field('publicNote')}
                  />
                </Field>
                <LinkParamsEditor params={params()} onParams={setParams} />
                <div class="flex items-center justify-between rounded-lg border px-3 py-2">
                  <span class="text-sm">在首页显示</span>
                  <Switch
                    checked={enabled()}
                    onCheckedChange={(checked) => form.setValue('enabled', checked)}
                    aria-label="在首页显示"
                  />
                </div>
              </div>
            </details>
          </div>
          <DialogFooter class="m-0 shrink-0 flex-row justify-end px-4 py-3">
            <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" disabled={props.pending}>
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
