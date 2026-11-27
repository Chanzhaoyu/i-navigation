import {
  DndContext,
  closestCenter,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronDown, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { Field } from '@/components/field'
import { LinkLabel } from '@/components/link-label'
import { LinkParamsEditor, type ParamDraft } from '@/components/link-params-editor'
import { ManagementRowActions } from '@/components/management-row-actions'
import { AppIcon } from '@/components/site-icon'
import { IconPicker, keepIconPickerOpen } from '@/components/icon-picker'
import { reorderById, useSortableSensors } from '@/components/sortable'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { hostnameOf, linkAddressError } from '@/lib/format'
import { invalidateNavigation, queryClient, queryKeys } from '@/lib/query'
import type { Category, LinkRecord } from '@/lib/types'

const schema = z.object({
  categoryId: z.string().min(1, '请选择分类'),
  name: z.string().trim().min(1, '请填写名称').max(128, '名称最多 128 个字'),
  url: z.string().trim().superRefine((value, ctx) => {
    const message = linkAddressError(value)
    if (message) ctx.addIssue({ code: 'custom', message })
  }),
  label: z.string().trim().refine((value) => [...value].length <= 32, '标识最多 32 个字'),
  publicNote: z.string().trim().refine((value) => [...value].length <= 4000, '公开备注最多 4000 个字'),
  description: z.string().trim().max(512, '描述最多 512 个字'),
  icon: z.string().trim().max(100000, '图标太长'),
  enabled: z.boolean(),
})

const emptyLinkSelection = new Set<number>()

type FormValues = z.infer<typeof schema>
type LinkSubmission = FormValues & {
  params: (Omit<ParamDraft, 'options'> & { options: string[] })[]
}

export function LinksPage() {
  const navigate = useNavigate({ from: '/admin/links' })
  const search = useSearch({ from: '/admin/links' })
  const sensors = useSortableSensors()
  const categories = useQuery({ queryKey: queryKeys.categories, queryFn: api.categories })
  const [orderedLinks, setOrderedLinks] = useState<{ categoryId: number | null; ids: number[] } | null>(null)
  const [open, setOpen] = useState(() => Boolean(search.new))
  const [editing, setEditing] = useState<LinkRecord | null>(null)
  const [pendingDelete, setPendingDelete] = useState<LinkRecord | null>(null)
  const [linkSelection, setLinkSelection] = useState<{ categoryId: number | null; ids: Set<number> }>({
    categoryId: null,
    ids: new Set(),
  })
  const [bulkCategory, setBulkCategory] = useState<{ categoryId: number | null; value: string }>({
    categoryId: null,
    value: '',
  })
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)

  const selectedCategoryId = search.category != null && categories.data?.some((item) => item.id === search.category)
    ? search.category
    : (categories.data?.[0]?.id ?? null)

  useEffect(() => {
    const firstCategoryId = categories.data?.[0]?.id
    if (firstCategoryId == null || selectedCategoryId === search.category) return
    void navigate({
      to: '/admin/links',
      search: { ...search, category: firstCategoryId },
      replace: true,
    })
  }, [categories.data, navigate, search, selectedCategoryId])

  const order = orderedLinks?.categoryId === selectedCategoryId ? orderedLinks.ids : null
  const selectedLinkIds = linkSelection.categoryId === selectedCategoryId ? linkSelection.ids : emptyLinkSelection
  const activeBulkCategory = bulkCategory.categoryId === selectedCategoryId ? bulkCategory.value : ''

  const links = useQuery({
    queryKey: queryKeys.linksByCategory(selectedCategoryId ?? 0),
    queryFn: () => api.links(selectedCategoryId ?? undefined),
    enabled: selectedCategoryId != null,
  })

  const rows = useMemo(() => {
    const source = links.data ?? []
    if (!order) return source
    const byID = new Map(source.map((link) => [link.id, link]))
    return [
      ...order.map((id) => byID.get(id)).filter((link): link is LinkRecord => link != null),
      ...source.filter((link) => !order.includes(link.id)),
    ]
  }, [links.data, order])

  const activeSelectedIds = useMemo(() => {
    const ids = new Set(rows.map((row) => row.id))
    return new Set([...selectedLinkIds].filter((id) => ids.has(id)))
  }, [rows, selectedLinkIds])

  const saveOrder = useMutation({
    mutationFn: api.reorderLinks,
    onError: (error: Error) => {
      setOrderedLinks(null)
      toast.error(error.message)
      void queryClient.invalidateQueries({ queryKey: queryKeys.links })
    },
    onSuccess: async () => {
      setOrderedLinks(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await invalidateNavigation()
    },
  })

  const save = useMutation({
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
      return editing ? api.updateLink(editing.id, input) : api.createLink(input)
    },
    onSuccess: async () => {
      setOrderedLinks(null)
      toast.success(editing ? '链接已保存' : '链接已创建')
      setEditorOpen(false)
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await invalidateNavigation()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const remove = useMutation({
    mutationFn: api.deleteLink,
    onSuccess: async () => {
      setOrderedLinks(null)
      toast.success('链接已删除')
      setPendingDelete(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await invalidateNavigation()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => api.updateLink(id, { enabled }),
    onSuccess: async () => {
      setOrderedLinks(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await invalidateNavigation()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const bulk = useMutation({
    mutationFn: ({ action, categoryId }: { action: 'enable' | 'disable' | 'move' | 'delete'; categoryId?: number }) =>
      api.bulkLinks([...activeSelectedIds], action, categoryId),
    onSuccess: async (result, variables) => {
      toast.success(
        variables.action === 'delete'
          ? `已删除 ${result.deleted} 条链接`
          : `已更新 ${result.updated} 条链接`,
      )
      setLinkSelection({ categoryId: selectedCategoryId, ids: new Set() })
      setBulkCategory({ categoryId: selectedCategoryId, value: '' })
      setBulkDeleteOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.links }),
        queryClient.invalidateQueries({ queryKey: queryKeys.categories }),
        invalidateNavigation(),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  function toggleSelected(id: number, checked: boolean) {
    if (linkSelection.categoryId !== selectedCategoryId) {
      setBulkCategory({ categoryId: selectedCategoryId, value: '' })
    }
    setLinkSelection((current) => {
      const next = new Set(current.categoryId === selectedCategoryId ? current.ids : [])
      if (checked) next.add(id)
      else next.delete(id)
      return { categoryId: selectedCategoryId, ids: next }
    })
  }

  function toggleAll(checked: boolean) {
    if (linkSelection.categoryId !== selectedCategoryId) {
      setBulkCategory({ categoryId: selectedCategoryId, value: '' })
    }
    setLinkSelection({
      categoryId: selectedCategoryId,
      ids: checked ? new Set(rows.map((row) => row.id)) : new Set(),
    })
  }

  function onDragEnd(event: DragEndEvent) {
    const next = reorderById(rows, event)
    if (!next) return
    setOrderedLinks({ categoryId: selectedCategoryId, ids: next.map((item) => item.id) })
    saveOrder.mutate(next.map((item) => item.id))
  }

  const selected = categories.data?.find((item) => item.id === selectedCategoryId) ?? null

  function setEditorOpen(next: boolean) {
    setOpen(next)
    if (!next && search.new) {
      void navigate({
        to: '/admin/links',
        search: { category: selectedCategoryId ?? undefined },
        replace: true,
      })
    }
  }

  return (
    <div className="min-w-0">
      <section className="min-w-0">
        <div className="workspace-directory-heading management-section-heading">
          <div className="min-w-0">
            <h2 className="workspace-group-title">
              {selected && <AppIcon name={selected.name} icon={selected.icon} className="size-5 rounded-sm p-0" />}
              <span className="workspace-group-name">{selected?.name ?? '分类链接'}</span>
              <span className="workspace-group-count">{rows.length}</span>
            </h2>
            <p className="management-section-note">
              {categories.data?.length === 0
                ? <>还没有分类。<Link to="/admin/categories" className="text-primary underline-offset-4 hover:underline">去创建分类</Link></>
                : '拖动左侧手柄调整首页顺序。'}
            </p>
          </div>
          <div className="workspace-directory-controls">
            <Select
              value={selectedCategoryId ? String(selectedCategoryId) : ''}
              onValueChange={(value) => void navigate({
                to: '/admin/links',
                search: { ...search, category: Number(value) },
              })}
            >
              <SelectTrigger className="workspace-select" aria-label="链接分类">
                <SelectValue placeholder="选择分类" />
              </SelectTrigger>
              <SelectContent position="popper" align="start" className="workspace-select-content">
                {(categories.data ?? []).map((category) => (
                  <SelectItem key={category.id} value={String(category.id)}>{category.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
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
        </div>

        {links.isLoading && <Skeleton className="h-64 rounded-xl" />}
        {links.isError && (
          <div className="interior-panel p-6">
            <p>{(links.error as Error).message}</p>
            <Button className="mt-3" variant="outline" onClick={() => links.refetch()}>
              重试
            </Button>
          </div>
        )}
        {links.isSuccess && rows.length === 0 && (
          <div className="workspace-empty">
            <p className="font-heading text-2xl">这个分类还是空的</p>
            <p className="mt-2 text-sm text-muted-foreground">添加第一条常去的链接。</p>
          </div>
        )}
        {rows.length > 0 && (
          <div className="interior-panel overflow-hidden">
            {activeSelectedIds.size > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-b bg-muted/25 px-3 py-2">
                <span className="text-sm font-medium">已选 {activeSelectedIds.size} 条</span>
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
                <Select
                  value={activeBulkCategory}
                  onValueChange={(value) => setBulkCategory({ categoryId: selectedCategoryId, value })}
                >
                  <SelectTrigger className="h-8 w-36" aria-label="移动到分类">
                    <SelectValue placeholder="移动到…" />
                  </SelectTrigger>
                  <SelectContent>
                    {(categories.data ?? []).map((category) => (
                      <SelectItem key={category.id} value={String(category.id)}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={bulk.isPending || !activeBulkCategory}
                  onClick={() => bulk.mutate({ action: 'move', categoryId: Number(activeBulkCategory) })}
                >
                  移动
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  className="ml-auto"
                  disabled={bulk.isPending}
                  onClick={() => setBulkDeleteOpen(true)}
                >
                  删除
                </Button>
              </div>
            )}
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <Table label="当前分类的链接" className="management-table table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col" className="w-9">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={rows.length > 0 && rows.every((row) => activeSelectedIds.has(row.id))}
                        onChange={(event) => toggleAll(event.target.checked)}
                        aria-label="全选当前分类"
                      />
                    </TableHead>
                    <TableHead scope="col" aria-label="排序" className="w-9" />
                    <TableHead scope="col">链接</TableHead>
                    <TableHead scope="col" className="management-table-address w-[23%]">地址</TableHead>
                    <TableHead scope="col" className="w-12">启用</TableHead>
                    <TableHead scope="col" className="w-18 text-end">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <SortableContext items={rows.map((row) => row.id)} strategy={verticalListSortingStrategy}>
                    {rows.map((row) => (
                      <LinkRow
                        key={row.id}
                        link={row}
                        selected={activeSelectedIds.has(row.id)}
                        onSelect={(checked) => toggleSelected(row.id, checked)}
                        onEdit={() => {
                          setEditing(row)
                          setEditorOpen(true)
                        }}
                        onDelete={() => setPendingDelete(row)}
                        onToggle={(enabled) => toggle.mutate({ id: row.id, enabled })}
                      />
                    ))}
                  </SortableContext>
                </TableBody>
              </Table>
            </DndContext>
          </div>
        )}
      </section>

      {open && categories.isSuccess && (
        <LinkDialog
          key={editing?.id ?? `new-${selectedCategoryId ?? 0}`}
          open
          editing={editing}
          categories={categories.data ?? []}
          defaultCategoryId={selectedCategoryId}
          pending={save.isPending}
          onOpenChange={setEditorOpen}
          onSubmit={(values) => save.mutate(values)}
        />
      )}

      <AlertDialog open={pendingDelete !== null} onOpenChange={(next) => !next && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除「{pendingDelete?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>只删除这一条链接。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => pendingDelete && remove.mutate(pendingDelete.id)}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除选中的 {activeSelectedIds.size} 条链接？</AlertDialogTitle>
            <AlertDialogDescription>
              对应的环境、模板参数、收藏和私人备注会一起清理，不能恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => bulk.mutate({ action: 'delete' })}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function LinkRow({
  link,
  selected,
  onSelect,
  onEdit,
  onDelete,
  onToggle,
}: {
  link: LinkRecord
  selected: boolean
  onSelect: (checked: boolean) => void
  onEdit: () => void
  onDelete: () => void
  onToggle: (enabled: boolean) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: link.id,
  })
  return (
    <TableRow
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? 'bg-muted' : selected ? 'bg-primary/5' : undefined}
    >
      <TableCell>
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={selected}
          onChange={(event) => onSelect(event.target.checked)}
          aria-label={`选择 ${link.name}`}
        />
      </TableCell>
      <TableCell>
        <button
          type="button"
          className="cursor-grab rounded-md p-1 text-muted-foreground hover:bg-muted active:cursor-grabbing"
          aria-label={`拖动 ${link.name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
      </TableCell>
      <TableCell className="whitespace-normal">
        <span className="flex items-center gap-2">
          <span className="management-table-icon shrink-0" aria-hidden="true">
            <AppIcon name={link.name} icon={link.icon} url={link.url} className="size-8 rounded-lg" />
          </span>
          <span className="min-w-0">
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span className="min-w-0 wrap-anywhere font-medium">{link.name}</span>
              <LinkLabel label={link.label} color={link.labelColor} />
            </span>
            {link.description && <span className="block truncate text-xs text-muted-foreground">{link.description}</span>}
            <span className="management-table-address-inline truncate text-xs text-muted-foreground">{hostnameOf(link.url)}</span>
          </span>
        </span>
      </TableCell>
      <TableCell className="management-table-address truncate text-muted-foreground">
        {hostnameOf(link.url)}
      </TableCell>
      <TableCell>
        <Switch
          checked={link.enabled}
          onCheckedChange={onToggle}
          aria-label={`${link.enabled ? '关闭' : '启用'} ${link.name}`}
        />
      </TableCell>
      <TableCell>
        <ManagementRowActions
          label={link.name}
          actions={[
            { label: '编辑', icon: Pencil, onSelect: onEdit },
            { label: '删除', icon: Trash2, onSelect: onDelete, destructive: true },
          ]}
        />
      </TableCell>
    </TableRow>
  )
}

function LinkDialog({
  open,
  editing,
  categories,
  defaultCategoryId,
  pending,
  onOpenChange,
  onSubmit,
}: {
  open: boolean
  editing: LinkRecord | null
  categories: Category[]
  defaultCategoryId: number | null
  pending: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (values: LinkSubmission) => void
}) {
  const [params, setParams] = useState<ParamDraft[]>(() =>
    (editing?.params ?? []).map((param) => ({
      key: param.key,
      label: param.label,
      defaultValue: param.defaultValue,
      type: (param.type as ParamDraft['type']) || 'text',
      options: (param.options ?? []).join(', '),
      required: param.required,
    })),
  )
  const [advanced, setAdvanced] = useState(false)
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      categoryId: String(editing?.categoryId ?? defaultCategoryId ?? ''),
      name: editing?.name ?? '',
      url: editing?.url ?? '',
      label: editing?.label ?? '',
      publicNote: editing?.publicNote ?? '',
      description: editing?.description ?? '',
      icon: editing?.icon || 'favicon',
      enabled: editing?.enabled ?? true,
    },
  })

  const categoryId = useWatch({ control: form.control, name: 'categoryId' })
  const icon = useWatch({ control: form.control, name: 'icon' })
  const url = useWatch({ control: form.control, name: 'url' })
  const enabled = useWatch({ control: form.control, name: 'enabled' })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
        onInteractOutside={keepIconPickerOpen}
        onPointerDownOutside={keepIconPickerOpen}
        onFocusOutside={keepIconPickerOpen}
      >
        <DialogHeader className="shrink-0 border-b px-4 py-4 pr-12">
          <DialogTitle>{editing ? '编辑链接' : '新建链接'}</DialogTitle>
          <DialogDescription>选择分类，填好名称和链接即可保存。</DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          noValidate
          onSubmit={form.handleSubmit((values) => onSubmit({
            ...values,
            params: params.map((param) => ({
              key: param.key,
              label: param.label,
              defaultValue: param.defaultValue,
              type: param.type,
              options: param.options.split(/[,，]/).map((item) => item.trim()).filter(Boolean),
              required: param.required,
            })),
          }), (errors) => {
            if (errors.description || errors.publicNote || errors.icon) setAdvanced(true)
          })}
        >
          <div className="grid min-h-0 content-start gap-4 overflow-y-auto p-4">
            <Field label="分类" htmlFor="link-category" error={form.formState.errors.categoryId?.message}>
              <Select value={categoryId} onValueChange={(value) => form.setValue('categoryId', value, { shouldValidate: true })}>
                <SelectTrigger id="link-category" className="w-full" aria-required="true" aria-invalid={!!form.formState.errors.categoryId}>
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
            <Field label="名称" htmlFor="link-name" error={form.formState.errors.name?.message}>
              <Input id="link-name" required aria-invalid={!!form.formState.errors.name} aria-describedby={form.formState.errors.name ? 'link-name-message' : undefined} {...form.register('name')} />
            </Field>
            <Field label="链接" htmlFor="link-url" error={form.formState.errors.url?.message}>
              <Input id="link-url" required inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="https://example.com" aria-invalid={!!form.formState.errors.url} aria-describedby={form.formState.errors.url ? 'link-url-message' : undefined} {...form.register('url')} />
            </Field>
            <Field label="标识（选填）" htmlFor="link-label" error={form.formState.errors.label?.message}>
              <Input id="link-label" placeholder="如：测试版" aria-invalid={!!form.formState.errors.label} aria-describedby={form.formState.errors.label ? 'link-label-message' : undefined} {...form.register('label')} />
            </Field>
            <details open={advanced} onToggle={(event) => setAdvanced(event.currentTarget.open)} className="group border-t pt-2">
              <summary className="flex cursor-pointer list-none items-center justify-between rounded-md py-1.5 text-sm text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                更多选项
                <ChevronDown aria-hidden className="size-4 group-open:rotate-180" />
              </summary>
              <div className="grid gap-4 pt-3">
                <Field label="描述" htmlFor="link-description" error={form.formState.errors.description?.message}>
                  <Textarea id="link-description" rows={2} {...form.register('description')} />
                </Field>
                <Field label="图标" htmlFor="link-icon" error={form.formState.errors.icon?.message}>
                  <IconPicker id="link-icon" value={icon} url={url} allowFavicon onChange={(value) => form.setValue('icon', value, { shouldValidate: true })} />
                </Field>
                <Field label="公开备注" htmlFor="link-note" error={form.formState.errors.publicNote?.message}>
                  <Textarea id="link-note" rows={2} placeholder="所有人可见。支持 **加粗**。" {...form.register('publicNote')} />
                </Field>
                <LinkParamsEditor params={params} onParams={setParams} />
                <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                  <span className="text-sm">在首页显示</span>
                  <Switch checked={enabled} onCheckedChange={(checked) => form.setValue('enabled', checked)} aria-label="在首页显示" />
                </div>
              </div>
            </details>
          </div>
          <DialogFooter className="m-0 shrink-0 flex-row justify-end px-4 py-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" disabled={pending}>
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
