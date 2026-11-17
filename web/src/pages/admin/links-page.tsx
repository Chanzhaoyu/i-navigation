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
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { Field } from '@/components/field'
import { LinkShapeEditor, emptyEnv, type EnvDraft, type ParamDraft } from '@/components/link-shape-editor'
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
import { hostnameOf, isHttpUrl } from '@/lib/format'
import { queryClient, queryKeys } from '@/lib/query'
import { cn } from '@/lib/utils'
import type { Category, LinkRecord } from '@/lib/types'

const schema = z.object({
  categoryId: z.string().min(1, '请选择分类'),
  name: z.string().trim().min(1, '请填写名称').max(128, '名称最多 128 个字'),
  url: z
    .string()
    .trim()
    .min(1, '请填写链接')
    .refine((value) => value.includes('{{') || isHttpUrl(value), '请填写以 http:// 或 https:// 开头的链接'),
  description: z.string().trim().max(512, '描述最多 512 个字'),
  icon: z.string().trim().max(100000, '图标太长'),
  enabled: z.boolean(),
})

type FormValues = z.infer<typeof schema>

export function LinksPage() {
  const navigate = useNavigate()
  const search = useSearch({ from: '/admin/links' })
  const sensors = useSortableSensors()
  const categories = useQuery({ queryKey: queryKeys.categories, queryFn: api.categories })
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [order, setOrder] = useState<number[] | null>(null)
  const [open, setOpen] = useState(() => Boolean(search.new))
  const [editing, setEditing] = useState<LinkRecord | null>(null)
  const [pendingDelete, setPendingDelete] = useState<LinkRecord | null>(null)
  const [selectedLinkIds, setSelectedLinkIds] = useState<Set<number>>(() => new Set())
  const [bulkCategory, setBulkCategory] = useState('')
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)

  const selectedCategoryId =
    selectedId != null && categories.data?.some((item) => item.id === selectedId)
      ? selectedId
      : (categories.data?.[0]?.id ?? null)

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
      setOrder(null)
      toast.error(error.message)
      void queryClient.invalidateQueries({ queryKey: queryKeys.links })
    },
    onSuccess: async () => {
      setOrder(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await queryClient.invalidateQueries({ queryKey: queryKeys.navigation })
    },
  })

  const save = useMutation({
    mutationFn: (values: FormValues & { publicNote?: string; envs?: EnvDraft[]; params?: { key: string; label: string; defaultValue: string; type: string; options: string[]; required: boolean }[] }) => {
      const input = {
        categoryId: Number(values.categoryId),
        name: values.name,
        url: values.url,
        description: values.description,
        publicNote: values.publicNote,
        icon: values.icon,
        enabled: values.enabled,
        envs: values.envs,
        params: values.params,
      }
      return editing ? api.updateLink(editing.id, input) : api.createLink(input)
    },
    onSuccess: async () => {
      setOrder(null)
      toast.success(editing ? '链接已保存' : '链接已创建')
      setEditorOpen(false)
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await queryClient.invalidateQueries({ queryKey: queryKeys.navigation })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const remove = useMutation({
    mutationFn: api.deleteLink,
    onSuccess: async () => {
      setOrder(null)
      toast.success('链接已删除')
      setPendingDelete(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await queryClient.invalidateQueries({ queryKey: queryKeys.navigation })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => api.updateLink(id, { enabled }),
    onSuccess: async () => {
      setOrder(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await queryClient.invalidateQueries({ queryKey: queryKeys.navigation })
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
      setSelectedLinkIds(new Set())
      setBulkCategory('')
      setBulkDeleteOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.links }),
        queryClient.invalidateQueries({ queryKey: queryKeys.categories }),
        queryClient.invalidateQueries({ queryKey: queryKeys.navigation }),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  function toggleSelected(id: number, checked: boolean) {
    setSelectedLinkIds((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function toggleAll(checked: boolean) {
    setSelectedLinkIds(checked ? new Set(rows.map((row) => row.id)) : new Set())
  }

  function onDragEnd(event: DragEndEvent) {
    const next = reorderById(rows, event)
    if (!next) return
    setOrder(next.map((item) => item.id))
    saveOrder.mutate(next.map((item) => item.id))
  }

  const selected = categories.data?.find((item) => item.id === selectedCategoryId) ?? null

  function setEditorOpen(next: boolean) {
    setOpen(next)
    if (!next && search.new) {
      void navigate({ to: '/admin/links', search: {}, replace: true })
    }
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="h-fit rounded-xl border bg-card p-2">
        <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">分类</p>
        {categories.isLoading && <Skeleton className="h-24" />}
        {categories.data?.length === 0 && (
          <p className="px-2 py-3 text-sm text-muted-foreground">
            还没有分类。
            <Link to="/admin/categories" className="ml-1 text-primary underline-offset-4 hover:underline">
              去创建
            </Link>
          </p>
        )}
        <div className="grid gap-1">
          {categories.data?.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => {
                setSelectedId(category.id)
                setOrder(null)
              setSelectedLinkIds(new Set())
              }}
              className={cn(
                'flex items-center justify-between rounded-lg px-2 py-2 text-left text-sm',
                category.id === selectedCategoryId ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
              )}
            >
              <span className="truncate">
                <span className="mr-1.5">{category.icon || '·'}</span>
                {category.name}
              </span>
              <span className="text-xs opacity-70">{category.linkCount}</span>
            </button>
          ))}
        </div>
      </aside>

      <section className="min-w-0">
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {selected ? `正在排列「${selected.name}」` : '选择一个分类'}
          </p>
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

        {links.isLoading && <Skeleton className="h-64 rounded-xl" />}
        {links.isError && (
          <div className="rounded-xl border bg-card p-6">
            <p>{(links.error as Error).message}</p>
            <Button className="mt-3" variant="outline" onClick={() => links.refetch()}>
              重试
            </Button>
          </div>
        )}
        {links.isSuccess && rows.length === 0 && (
          <div className="rounded-xl border border-dashed bg-card p-10 text-center">
            <p className="font-heading text-2xl">这个分类还是空的</p>
            <p className="mt-2 text-sm text-muted-foreground">添加第一条常去的链接。</p>
          </div>
        )}
        {rows.length > 0 && (
          <div className="rounded-xl border bg-card">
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
                <Select value={bulkCategory} onValueChange={setBulkCategory}>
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
                  disabled={bulk.isPending || !bulkCategory}
                  onClick={() => bulk.mutate({ action: 'move', categoryId: Number(bulkCategory) })}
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
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={rows.length > 0 && rows.every((row) => activeSelectedIds.has(row.id))}
                        onChange={(event) => toggleAll(event.target.checked)}
                        aria-label="全选当前分类"
                      />
                    </TableHead>
                    <TableHead className="w-10" />
                    <TableHead>链接</TableHead>
                    <TableHead className="hidden md:table-cell">地址</TableHead>
                    <TableHead className="w-20">启用</TableHead>
                    <TableHead className="w-28 text-right">操作</TableHead>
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
        <span className="flex items-center gap-3">
          <AppIcon name={link.name} icon={link.icon} url={link.url} className="size-8 rounded-lg" />
          <span className="min-w-0">
            <span className="block truncate font-medium">{link.name}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {link.description || '没有描述'}
            </span>
          </span>
        </span>
      </TableCell>
      <TableCell className="hidden max-w-48 truncate text-muted-foreground md:table-cell">
        {hostnameOf(link.url)}
      </TableCell>
      <TableCell>
        <Switch
          checked={link.enabled}
          onCheckedChange={onToggle}
          aria-label={`${link.enabled ? '关闭' : '启用'} ${link.name}`}
        />
      </TableCell>
      <TableCell className="text-right">
        <Button variant="ghost" size="icon-sm" aria-label="编辑" onClick={onEdit}>
          <Pencil />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="删除" onClick={onDelete}>
          <Trash2 />
        </Button>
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
  onSubmit: (values: FormValues & { publicNote: string; envs: EnvDraft[]; params: { key: string; label: string; defaultValue: string; type: string; options: string[]; required: boolean }[] }) => void
}) {
  const [envs, setEnvs] = useState<EnvDraft[]>(() =>
    editing?.envs?.length
      ? editing.envs.map((env) => ({
          name: env.name,
          url: env.url,
          color: env.color,
          isDefault: env.isDefault,
        }))
      : [{ ...emptyEnv(), url: editing?.url || 'https://' }],
  )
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
  const [note, setNote] = useState(editing?.publicNote ?? '')
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: editing
      ? {
          categoryId: String(editing.categoryId),
          name: editing.name,
          url: editing.url,
          description: editing.description,
          icon: editing.icon || 'favicon',
          enabled: editing.enabled,
        }
      : {
          categoryId: defaultCategoryId ? String(defaultCategoryId) : '',
          name: '',
          url: '',
          description: '',
          icon: 'favicon',
          enabled: true,
        },
  })

  useEffect(() => {
    const fallback = envs.find((env) => env.isDefault) ?? envs[0]
    if (fallback) form.setValue('url', fallback.url)
  }, [envs, form])

  const categoryId = useWatch({ control: form.control, name: 'categoryId' })
  const icon = useWatch({ control: form.control, name: 'icon' })
  const url = useWatch({ control: form.control, name: 'url' })
  const enabled = useWatch({ control: form.control, name: 'enabled' })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[85vh] overflow-y-auto sm:max-w-2xl"
        onInteractOutside={keepIconPickerOpen}
        onPointerDownOutside={keepIconPickerOpen}
        onFocusOutside={keepIconPickerOpen}
      >
        <DialogHeader>
          <DialogTitle>{editing ? '编辑链接' : '新建链接'}</DialogTitle>
          <DialogDescription>默认使用网站图标。也可以换成 Lucide、表情或自己的图片。</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={form.handleSubmit((values) =>
            onSubmit({
              ...values,
              publicNote: note,
              envs,
              params: params.map((param) => ({
                key: param.key,
                label: param.label,
                defaultValue: param.defaultValue,
                type: param.type,
                options: param.options.split(/[,，]/).map((item) => item.trim()).filter(Boolean),
                required: param.required,
              })),
            }),
          )}
        >
          <Field label="分类" htmlFor="link-category" error={form.formState.errors.categoryId?.message}>
            <Select value={categoryId} onValueChange={(value) => form.setValue('categoryId', value, { shouldValidate: true })}>
              <SelectTrigger id="link-category" className="w-full" aria-invalid={!!form.formState.errors.categoryId}>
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
            <Input id="link-name" aria-invalid={!!form.formState.errors.name} {...form.register('name')} />
          </Field>
          <input type="hidden" {...form.register('url')} />
          {form.formState.errors.url && <p className="text-xs text-destructive">{form.formState.errors.url.message}</p>}
          <LinkShapeEditor envs={envs} params={params} note={note} onEnvs={setEnvs} onParams={setParams} onNote={setNote} />
          <Field label="描述" htmlFor="link-description" error={form.formState.errors.description?.message}>
            <Textarea id="link-description" rows={3} {...form.register('description')} />
          </Field>
          <Field label="图标" htmlFor="link-icon" error={form.formState.errors.icon?.message}>
            <IconPicker
              id="link-icon"
              value={icon}
              url={url}
              allowFavicon
              onChange={(icon) => form.setValue('icon', icon, { shouldValidate: true })}
            />
          </Field>
          <div className="flex items-center justify-between rounded-lg border px-3 py-2">
            <span className="text-sm">在首页显示</span>
            <Switch
              checked={enabled}
              onCheckedChange={(checked) => form.setValue('enabled', checked)}
              aria-label="在首页显示"
            />
          </div>
          <DialogFooter>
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
