import { SortableHandle, SortableItem, SortableList } from '@/components/sortable'
import { createSignal, createMemo, For } from 'solid-js'
import { useMutation } from '@tanstack/solid-query'
import { GripVertical, Pencil, Plus, Trash2 } from '@lucide/solid'

import { createForm } from '@/lib/form'
import { toast } from '@/components/ui/toast'
import { z } from 'zod'

import { Field } from '@/components/field'
import { IconPicker } from '@/components/icon-picker'
import { AppIcon } from '@/components/site-icon'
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/lib/api'
import { useAppQuery, invalidateNavigation, queryClient, queryKeys } from '@/lib/query'
import type { Category } from '@/lib/types'

const schema = z.object({
  name: z.string().trim().min(1, '请填写名称').max(64, '名称最多 64 个字'),
  icon: z.string().trim().max(100000, '图标太长'),
  enabled: z.boolean(),
})

type FormValues = z.infer<typeof schema>

export function CategoriesPage() {
  const categories = useAppQuery(() => ({ queryKey: queryKeys.categories, queryFn: api.categories }))
  const [order, setOrder] = createSignal<number[] | null>(null)
  const [open, setOpen] = createSignal(false)
  const [editing, setEditing] = createSignal<Category | null>(null)
  const [pendingDelete, setPendingDelete] = createSignal<Category | null>(null)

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

  const saveOrder = useMutation(() => ({
    mutationFn: api.reorderCategories,
    onError: (error: Error) => {
      setOrder(null)
      toast.error(error.message)
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    },
    onSuccess: async () => {
      setOrder(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await invalidateNavigation()
    },
  }))

  const save = useMutation(() => ({
    mutationFn: (values: FormValues) => {
      const category = editing()
      return category ? api.updateCategory(category.id, values) : api.createCategory(values)
    },
    onSuccess: async () => {
      setOrder(null)
      toast.success(editing() ? '分类已保存' : '分类已创建')
      setOpen(false)
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await invalidateNavigation()
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  const remove = useMutation(() => ({
    mutationFn: api.deleteCategory,
    onSuccess: async () => {
      setOrder(null)
      toast.success('分类已删除')
      setPendingDelete(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await queryClient.invalidateQueries({ queryKey: queryKeys.links })
      await invalidateNavigation()
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  const toggle = useMutation(() => ({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => api.updateCategory(id, { enabled }),
    onSuccess: async () => {
      setOrder(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      await invalidateNavigation()
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  function reorder(next: Category[]) {
    setOrder(next.map((item) => item.id))
    saveOrder.mutate(next.map((item) => item.id))
  }

  return (
    <div class="max-w-5xl">
      <div class="mb-4 flex items-center justify-between gap-3">
        <p class="text-sm text-muted-foreground">拖动手柄调整首页上的分类顺序。</p>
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

      {categories.isLoading && <Skeleton class="h-64 rounded-xl" />}
      {categories.isError && (
        <div class="rounded-xl border bg-card p-6">
          <p>{(categories.error as Error).message}</p>
          <Button class="mt-3" variant="outline" onClick={() => categories.refetch()}>
            重试
          </Button>
        </div>
      )}
      {categories.isSuccess && rows().length === 0 && (
        <div class="rounded-xl border border-dashed bg-card p-10 text-center">
          <p class="font-heading text-2xl">还没有分类</p>
          <p class="mt-2 text-sm text-muted-foreground">先建一个，再往里面放链接。</p>
        </div>
      )}
      {rows().length > 0 && (
        <div class="rounded-xl border bg-card">
          <SortableList label="公开分类排序" items={rows()} busy={saveOrder.isPending} onReorder={reorder}>
            {(sorted) => (
              <Table label="公开分类" class="management-table table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col" aria-label="排序" class="w-9" />
                    <TableHead scope="col">分类</TableHead>
                    <TableHead scope="col" class="w-12">
                      链接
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
                      <CategoryRow
                        category={row()}
                        onEdit={() => {
                          setEditing(row())
                          setOpen(true)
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

      {open() && (
        <CategoryDialog
          open
          editing={editing()}
          pending={save.isPending}
          onOpenChange={setOpen}
          onSubmit={(values) => save.mutate(values)}
        />
      )}

      <AlertDialog open={pendingDelete() !== null} onOpenChange={(next) => !next && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除「{pendingDelete()?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              公开链接会一起删除，不能恢复。如果还有用户把个人链接放在这里，系统会阻止删除。
            </AlertDialogDescription>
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
    </div>
  )
}

function CategoryRow(props: {
  category: Category
  onEdit: () => void
  onDelete: () => void
  onToggle: (enabled: boolean) => void
}) {
  return (
    <SortableItem
      value={String(props.category.id)}
      render={(attributes) => <tr {...attributes} data-slot="table-row" />}
    >
      <TableCell>
        <SortableHandle
          value={String(props.category.id)}
          class="cursor-grab rounded-md p-1 text-muted-foreground hover:bg-muted active:cursor-grabbing"
          aria-label={`拖动 ${props.category.name}`}
        >
          <GripVertical class="size-4" />
        </SortableHandle>
      </TableCell>
      <TableCell class="whitespace-normal">
        <span class="flex items-center gap-2">
          <span class="management-table-icon shrink-0" aria-hidden="true">
            <AppIcon name={props.category.name} icon={props.category.icon} class="size-7 rounded-lg text-sm" />
          </span>
          <span class="min-w-0 wrap-anywhere font-medium">{props.category.name}</span>
        </span>
      </TableCell>
      <TableCell>{props.category.linkCount}</TableCell>
      <TableCell>
        <Switch
          checked={props.category.enabled}
          onCheckedChange={props.onToggle}
          aria-label={`${props.category.enabled ? '关闭' : '启用'} ${props.category.name}`}
        />
      </TableCell>
      <TableCell>
        <div class="flex justify-end">
          <Button variant="ghost" size="icon-sm" aria-label={`编辑 ${props.category.name}`} onClick={props.onEdit}>
            <Pencil />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`删除 ${props.category.name}`} onClick={props.onDelete}>
            <Trash2 />
          </Button>
        </div>
      </TableCell>
    </SortableItem>
  )
}

function CategoryDialog(props: {
  open: boolean
  editing: Category | null
  pending: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (values: FormValues) => void
}) {
  const form = createForm<FormValues>({
    schema: () => schema,
    initial: () =>
      props.editing
        ? { name: props.editing.name, icon: props.editing.icon, enabled: props.editing.enabled }
        : { name: '', icon: 'lucide:folder', enabled: true },
  })
  const icon = () => form.values().icon
  const enabled = () => form.values().enabled

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{props.editing ? '编辑分类' : '新建分类'}</DialogTitle>
          <DialogDescription>从图标、表情或图片里挑一个。存下来的是 lucide:、emoji: 或 url:。</DialogDescription>
        </DialogHeader>
        <form class="grid gap-4" onSubmit={form.submit(props.onSubmit)}>
          <Field label="名称" for="category-name" error={form.errors().name}>
            <Input id="category-name" aria-invalid={form.errors().name ? 'true' : 'false'} {...form.field('name')} />
          </Field>
          <Field label="图标" for="category-icon" error={form.errors().icon}>
            <IconPicker id="category-icon" value={icon()} onChange={(icon) => form.setValue('icon', icon, true)} />
          </Field>
          <div class="flex items-center justify-between rounded-lg border px-3 py-2">
            <span class="text-sm">在首页显示</span>
            <Switch
              checked={enabled()}
              onCheckedChange={(checked) => form.setValue('enabled', checked)}
              aria-label="在首页显示"
            />
          </div>
          <DialogFooter>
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
