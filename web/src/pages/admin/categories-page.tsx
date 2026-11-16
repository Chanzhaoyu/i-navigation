import {
  DndContext,
  closestCenter,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { Field } from '@/components/field'
import { IconPicker, keepIconPickerOpen } from '@/components/icon-picker'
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
import { queryClient, queryKeys } from '@/lib/query'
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
  const [rows, setRows] = useState<Category[]>([])
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Category | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Category | null>(null)

  useEffect(() => {
    if (categories.data) setRows(categories.data)
  }, [categories.data])

  const saveOrder = useMutation({
    mutationFn: api.reorderCategories,
    onError: (error: Error) => {
      toast.error(error.message)
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await queryClient.invalidateQueries({ queryKey: queryKeys.navigation })
    },
  })

  const save = useMutation({
    mutationFn: (values: FormValues) =>
      editing ? api.updateCategory(editing.id, values) : api.createCategory(values),
    onSuccess: async () => {
      toast.success(editing ? '分类已保存' : '分类已创建')
      setOpen(false)
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await queryClient.invalidateQueries({ queryKey: queryKeys.navigation })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const remove = useMutation({
    mutationFn: api.deleteCategory,
    onSuccess: async () => {
      toast.success('分类已删除')
      setPendingDelete(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await queryClient.invalidateQueries({ queryKey: queryKeys.navigation })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      api.updateCategory(id, { enabled }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await queryClient.invalidateQueries({ queryKey: queryKeys.navigation })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  function onDragEnd(event: DragEndEvent) {
    const next = reorderById(rows, event)
    if (!next) return
    setRows(next)
    saveOrder.mutate(next.map((item) => item.id))
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">拖动手柄调整首页上的分类顺序。</p>
        <Button
          onClick={() => {
            setEditing(null)
            setOpen(true)
          }}
        >
          <Plus />
          新建分类
        </Button>
      </div>

      {categories.isLoading && <Skeleton className="h-64 rounded-xl" />}
      {categories.isError && (
        <div className="rounded-xl border bg-card p-6">
          <p>{(categories.error as Error).message}</p>
          <Button className="mt-3" variant="outline" onClick={() => categories.refetch()}>
            重试
          </Button>
        </div>
      )}
      {categories.isSuccess && rows.length === 0 && (
        <div className="rounded-xl border border-dashed bg-card p-10 text-center">
          <p className="font-heading text-2xl">还没有分类</p>
          <p className="mt-2 text-sm text-muted-foreground">先建一个，再往里面放链接。</p>
        </div>
      )}
      {rows.length > 0 && (
        <div className="rounded-xl border bg-card">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10" />
                  <TableHead>分类</TableHead>
                  <TableHead className="w-24">链接</TableHead>
                  <TableHead className="w-24">启用</TableHead>
                  <TableHead className="w-28 text-right">操作</TableHead>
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

      <CategoryDialog
        open={open}
        editing={editing}
        pending={save.isPending}
        onOpenChange={setOpen}
        onSubmit={(values) => save.mutate(values)}
      />

      <AlertDialog open={pendingDelete !== null} onOpenChange={(next) => !next && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除「{pendingDelete?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>这个分类里的链接会一起删除，不能恢复。</AlertDialogDescription>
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
      className={isDragging ? 'bg-muted' : undefined}
    >
      <TableCell>
        <button
          type="button"
          className="cursor-grab rounded-md p-1 text-muted-foreground hover:bg-muted active:cursor-grabbing"
          aria-label={`拖动 ${category.name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
      </TableCell>
      <TableCell>
        <span className="inline-flex items-center gap-2">
          <AppIcon name={category.name} icon={category.icon} className="size-7 rounded-lg text-sm" />
          {category.name}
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
    defaultValues: { name: '', icon: 'lucide:folder', enabled: true },
  })

  useEffect(() => {
    if (!open) return
    form.reset(
      editing
        ? { name: editing.name, icon: editing.icon, enabled: editing.enabled }
        : { name: '', icon: 'lucide:folder', enabled: true },
    )
  }, [open, editing, form])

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
          <DialogDescription>从图标、表情或图片里挑一个。存下来的是 lucide:、emoji: 或 url:。</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={form.handleSubmit(onSubmit)}>
          <Field label="名称" htmlFor="category-name" error={form.formState.errors.name?.message}>
            <Input id="category-name" aria-invalid={!!form.formState.errors.name} {...form.register('name')} />
          </Field>
          <Field label="图标" htmlFor="category-icon" error={form.formState.errors.icon?.message}>
            <IconPicker
              id="category-icon"
              value={form.watch('icon')}
              onChange={(icon) => form.setValue('icon', icon, { shouldValidate: true })}
            />
          </Field>
          <div className="flex items-center justify-between rounded-lg border px-3 py-2">
            <span className="text-sm">在首页显示</span>
            <Switch
              checked={form.watch('enabled')}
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
