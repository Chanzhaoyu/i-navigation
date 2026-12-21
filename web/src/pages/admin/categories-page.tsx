import {
  DndContext,
  closestCenter,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { FolderTree, GripVertical, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { Field } from '@/components/field'
import { IconPicker, keepIconPickerOpen } from '@/components/icon-picker'
import { ManagementHeadingActions } from '@/components/management-layout'
import { ManagementRowActions } from '@/components/management-row-actions'
import { AppIcon } from '@/components/site-icon'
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
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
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
import { api } from '@/lib/api'
import { invalidateNavigation, queryClient, queryKeys } from '@/lib/query'
import type { Category } from '@/lib/types'

const schema = z.object({
  name: z.string().trim().min(1, '请填写名称').max(64, '名称最多 64 个字'),
  icon: z.string().trim().max(100000, '图标太长'),
  enabled: z.boolean(),
})

type FormValues = z.infer<typeof schema>

export function CategoriesPage() {
  const sensors = useSortableSensors()
  const categories = useQuery({ queryKey: queryKeys.categories, queryFn: api.categories })
  const [order, setOrder] = useState<number[] | null>(null)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Category | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Category | null>(null)

  const rows = useMemo(() => {
    const source = categories.data ?? []
    if (!order) return source
    const byID = new Map(source.map((category) => [category.id, category]))
    return [
      ...order.map((id) => byID.get(id)).filter((category): category is Category => category != null),
      ...source.filter((category) => !order.includes(category.id)),
    ]
  }, [categories.data, order])

  const saveOrder = useMutation({
    mutationFn: api.reorderCategories,
    onError: (error: Error) => {
      setOrder(null)
      toast.error(error.message)
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await invalidateNavigation()
      setOrder(null)
    },
  })

  const save = useMutation({
    mutationFn: (values: FormValues) =>
      editing ? api.updateCategory(editing.id, values) : api.createCategory(values),
    onSuccess: async () => {
      toast.success(editing ? '分类已保存' : '分类已创建')
      setOpen(false)
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await invalidateNavigation()
      setOrder(null)
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const remove = useMutation({
    mutationFn: api.deleteCategory,
    onSuccess: async () => {
      setOrder(null)
      toast.success('分类已删除')
      setPendingDelete(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await queryClient.invalidateQueries({ queryKey: queryKeys.favorites })
      await invalidateNavigation()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      api.updateCategory(id, { enabled }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await invalidateNavigation()
      setOrder(null)
    },
    onError: (error: Error) => toast.error(error.message),
  })

  function onDragEnd(event: DragEndEvent) {
    const next = reorderById(rows, event)
    if (!next) return
    setOrder(next.map((item) => item.id))
    saveOrder.mutate(next.map((item) => item.id))
  }

  return (
    <div>
      <ManagementHeadingActions>
        <Button
          onClick={() => {
            setEditing(null)
            setOpen(true)
          }}
        >
          <Plus />
          新建分类
        </Button>
      </ManagementHeadingActions>

      {categories.isLoading && <Skeleton className="h-64 rounded-xl" />}
      {categories.isError && (
        <Alert variant="destructive" role="alert">
          <TriangleAlert aria-hidden />
          <AlertTitle>分类没有加载出来</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-2">
            {(categories.error as Error).message}
            <Button size="sm" variant="outline" onClick={() => void categories.refetch()}>重试</Button>
          </AlertDescription>
        </Alert>
      )}
      {categories.isSuccess && rows.length === 0 && (
        <div className="interior-panel">
          <Empty className="border-0 py-14">
            <EmptyHeader>
              <EmptyMedia variant="icon"><FolderTree aria-hidden /></EmptyMedia>
              <EmptyTitle>还没有分类</EmptyTitle>
              <EmptyDescription>先建一个分类，再往里面放链接。</EmptyDescription>
            </EmptyHeader>
            <Button size="sm" onClick={() => { setEditing(null); setOpen(true) }}>
              <Plus data-icon="inline-start" />新建分类
            </Button>
          </Empty>
        </div>
      )}
      {rows.length > 0 && (
        <div className="interior-panel overflow-hidden">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <Table label="公开分类" className="management-table table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col" aria-label="排序" className="w-9" />
                  <TableHead scope="col">分类</TableHead>
                  <TableHead scope="col" className="w-12">链接</TableHead>
                  <TableHead scope="col" className="w-12">启用</TableHead>
                  <TableHead scope="col" className="w-18 text-end">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <SortableContext items={rows.map((row) => row.id)} strategy={verticalListSortingStrategy}>
                  {rows.map((row) => (
                    <CategoryRow
                      key={row.id}
                      category={row}
                      onEdit={() => {
                        setEditing(row)
                        setOpen(true)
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

      {open && (
        <CategoryDialog
          key={editing?.id ?? 'new'}
          open
          editing={editing}
          pending={save.isPending}
          onOpenChange={setOpen}
          onSubmit={(values) => save.mutate(values)}
        />
      )}

      <AlertDialog open={pendingDelete !== null} onOpenChange={(next) => !next && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除「{pendingDelete?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              公开链接会一起删除，不能恢复。如果还有用户把个人链接放在这里，系统会阻止删除。
            </AlertDialogDescription>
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
    </div>
  )
}

function CategoryRow({
  category,
  onEdit,
  onDelete,
  onToggle,
}: {
  category: Category
  onEdit: () => void
  onDelete: () => void
  onToggle: (enabled: boolean) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: category.id,
  })
  return (
    <TableRow
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-dragging={isDragging ? '' : undefined}
    >
      <TableCell>
        <button
          type="button"
          className="management-drag-handle"
          aria-label={`拖动 ${category.name} 调整顺序`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
      </TableCell>
      <TableCell className="whitespace-normal">
        <span className="flex items-center gap-2">
          <span className="management-table-icon shrink-0" aria-hidden="true">
            <AppIcon name={category.name} icon={category.icon} className="size-7 rounded-lg text-sm" />
          </span>
          <span className="min-w-0 wrap-anywhere font-medium">{category.name}</span>
        </span>
      </TableCell>
      <TableCell>{category.linkCount}</TableCell>
      <TableCell>
        <Switch
          checked={category.enabled}
          onCheckedChange={onToggle}
          aria-label={`${category.enabled ? '关闭' : '启用'} ${category.name}`}
        />
      </TableCell>
      <TableCell>
        <ManagementRowActions
          label={category.name}
          actions={[
            { label: '编辑', icon: Pencil, onSelect: onEdit },
            { label: '删除', icon: Trash2, onSelect: onDelete, destructive: true },
          ]}
        />
      </TableCell>
    </TableRow>
  )
}

function CategoryDialog({
  open,
  editing,
  pending,
  onOpenChange,
  onSubmit,
}: {
  open: boolean
  editing: Category | null
  pending: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (values: FormValues) => void
}) {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: editing
      ? { name: editing.name, icon: editing.icon, enabled: editing.enabled }
      : { name: '', icon: 'lucide:folder', enabled: true },
  })
  const icon = useWatch({ control: form.control, name: 'icon' })
  const enabled = useWatch({ control: form.control, name: 'enabled' })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        onInteractOutside={keepIconPickerOpen}
        onPointerDownOutside={keepIconPickerOpen}
        onFocusOutside={keepIconPickerOpen}
      >
        <DialogHeader>
          <DialogTitle>{editing ? '编辑分类' : '新建分类'}</DialogTitle>
          <DialogDescription>从图标、表情或图片里挑一个，也可以上传自己的图片。</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={form.handleSubmit(onSubmit)}>
          <Field label="名称" htmlFor="category-name" error={form.formState.errors.name?.message}>
            <Input id="category-name" aria-invalid={!!form.formState.errors.name} {...form.register('name')} />
          </Field>
          <Field label="图标" htmlFor="category-icon" error={form.formState.errors.icon?.message}>
            <IconPicker
              id="category-icon"
              value={icon}
              onChange={(icon) => form.setValue('icon', icon, { shouldValidate: true })}
            />
          </Field>
          <div className="flex items-center justify-between rounded-lg border px-3 py-2">
            <span className="text-sm">启用</span>
            <Switch
              checked={enabled}
              onCheckedChange={(checked) => form.setValue('enabled', checked)}
              aria-label="启用分类"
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
