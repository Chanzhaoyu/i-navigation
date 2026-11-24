import { Show, createSignal, untrack, createMemo, createEffect } from 'solid-js'
import { useMutation } from '@tanstack/solid-query'
import { Eye, EyeOff, FilePenLine, History, Plus, Trash2 } from '@lucide/solid'

import { toast } from '@/components/ui/toast'

import { ConfirmDelete } from '@/components/confirm-delete'
import { Field } from '@/components/field'
import { Badge } from '@/components/ui/badge'
import { Button, ButtonLink } from '@/components/ui/button'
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
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { formatChangelogTime, fromLocalChangelogTime, toLocalChangelogTime } from '@/lib/changelog-time'
import { useAppQuery, queryClient, queryKeys } from '@/lib/query'
import type { ChangelogEntry, ChangelogInput } from '@/lib/types'

function invalidateChangelog() {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.adminChangelog }),
    queryClient.invalidateQueries({ queryKey: queryKeys.changelog }),
  ])
}

export function ChangelogAdminPage() {
  const entries = useAppQuery(() => ({ queryKey: queryKeys.adminChangelog, queryFn: api.adminChangelog }))
  const [editor, setEditor] = createSignal<{ entry: ChangelogEntry | null } | null>(null)
  const [pendingDelete, setPendingDelete] = createSignal<ChangelogEntry | null>(null)
  const publish = useMutation(() => ({
    mutationFn: ({ entry, published }: { entry: ChangelogEntry; published: boolean }) =>
      api.setChangelogPublished(entry.id, published),
    onSuccess: async (entry) => {
      toast.success(entry.published ? '更新日志已发布' : '更新日志已撤回')
      await invalidateChangelog()
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  const remove = useMutation(() => ({
    mutationFn: api.deleteChangelog,
    onSuccess: async () => {
      setPendingDelete(null)
      toast.success('更新日志已删除')
      await invalidateChangelog()
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  return (
    <div class="max-w-5xl space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-sm text-muted-foreground">先保存草稿，确认内容后再发布到公开更新页。</p>
          <ButtonLink class="mt-2 px-0" variant="link" href="/changelog" target="_blank" rel="noopener noreferrer">
              <Eye />
              查看公开更新页
            </ButtonLink>
        </div>
        <Button onClick={() => setEditor({ entry: null })}>
          <Plus />
          新建更新日志
        </Button>
      </div>

      {entries.isLoading && <Skeleton class="h-64 rounded-2xl" />}
      {entries.isError && (
        <div class="rounded-2xl border bg-card p-6" role="alert">
          <p>{(entries.error as Error).message}</p>
          <Button class="mt-3" variant="outline" onClick={() => void entries.refetch()}>
            重试
          </Button>
        </div>
      )}
      {entries.isSuccess && entries.data.length === 0 && (
        <div class="rounded-2xl border border-dashed bg-card px-6 py-14 text-center">
          <History class="mx-auto size-6 text-muted-foreground" />
          <p class="mt-3 font-medium">还没有更新日志</p>
          <p class="mt-1 text-sm text-muted-foreground">创建一条草稿，完成后再发布。</p>
        </div>
      )}
      {entries.isSuccess && entries.data.length > 0 && (
        <ul class="grid gap-3">
          {entries.data.map((entry) => {
            const date = entry.releaseAt ?? entry.publishedAt
            return (
              <li class="rounded-2xl border bg-card p-5">
                <div class="flex flex-wrap items-start gap-3">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <Badge variant={entry.published ? 'default' : 'secondary'}>
                        {entry.published ? '已发布' : '草稿'}
                      </Badge>
                      <span class="text-xs font-medium text-muted-foreground">{entry.version}</span>
                      {date && (
                        <time datetime={date} class="text-xs text-muted-foreground">
                          {!entry.published && '设定时间 · '}{formatChangelogTime(date)}
                        </time>
                      )}
                    </div>
                    <h2 class="mt-2 truncate font-heading text-xl">{entry.title}</h2>
                    <p class="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {entry.summary || '没有摘要'}
                    </p>
                  </div>
                  <div class="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant={entry.published ? 'outline' : 'default'}
                      disabled={publish.isPending && publish.variables?.entry.id === entry.id}
                      onClick={() => publish.mutate({ entry, published: !entry.published })}
                    >
                      {entry.published ? <EyeOff /> : <Eye />}
                      {entry.published ? '撤回' : '发布'}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setEditor({ entry })}>
                      <FilePenLine />
                      编辑
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`删除 ${entry.title}`}
                      onClick={() => setPendingDelete(entry)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Show when={editor()} keyed>{(currentEditor) => (
        <ChangelogDialog
          open
          entry={currentEditor.entry}
          onOpenChange={(open) => !open && setEditor(null)}
        />
        )}</Show>
      <ConfirmDelete
        open={pendingDelete() != null}
        title={`删除更新日志「${pendingDelete()?.title ?? ''}」？`}
        description="草稿和已发布记录都会永久删除，不能恢复。"
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => { const record = pendingDelete(); if (record) void remove.mutate(record.id) }}
      />
    </div>
  )
}

function ChangelogDialog(props: {
  open: boolean
  entry: ChangelogEntry | null
  onOpenChange: (open: boolean) => void
}) {
  const [form, setForm] = createSignal<ChangelogInput>(untrack(() => ({
    version: props.entry?.version ?? '',
    title: props.entry?.title ?? '',
    summary: props.entry?.summary ?? '',
    body: props.entry?.body ?? '',
  })))
  const initialReleaseTime = createMemo(() => (toLocalChangelogTime(props.entry?.releaseAt)))
  const [releaseTime, setReleaseTime] = createSignal(untrack(initialReleaseTime))
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const [error, setError] = createSignal('')
  let errorRef: HTMLParagraphElement | null = null
  const save = useMutation(() => ({
    mutationFn: (input: ChangelogInput) =>
      props.entry ? api.updateChangelog(props.entry.id, input) : api.createChangelog(input),
    onSuccess: async () => {
      toast.success(props.entry ? '更新日志已保存' : '草稿已创建')
      props.onOpenChange(false)
      await invalidateChangelog()
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  }))

  createEffect(() => [error()], () => {
    if (error()) errorRef?.focus()
  })

  function update(patch: Partial<ChangelogInput>) {
    setForm((current) => ({ ...current, ...patch }))
    setError('')
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent class="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{props.entry ? '编辑更新日志' : '新建更新日志'}</DialogTitle>
          <DialogDescription>
            正文支持空行分段、**加粗**、`行内代码` 和完整的 Markdown HTTP(S) 链接。
          </DialogDescription>
        </DialogHeader>
        <form
          class="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            const validation = validateChangelog(form())
            if (validation) {
              setError(validation)
              return
            }
            const input = { ...form() }
            if (releaseTime() !== initialReleaseTime()) {
              const releaseAt = releaseTime() === '' ? '' : fromLocalChangelogTime(releaseTime())
              if (releaseAt == null) {
                setError('请选择有效的发布时间')
                return
              }
              input.releaseAt = releaseAt
            }
            save.mutate(input)
          }}
        >
          <div class="grid gap-4 sm:grid-cols-[10rem_1fr]">
            <Field label="版本号" for="changelog-version">
              <Input
                id="changelog-version"
                name="version"
                value={form().version}
                onValueChange={(inputValue) => update({ version: inputValue })}
                placeholder="v1.2.0"
                autocomplete="off"
                autocapitalize="none"
                spellcheck={false}
                maxlength={32}
                aria-invalid={(Boolean(error()) && !form().version.trim()) ? 'true' : 'false'}
                aria-describedby={error() ? 'changelog-form-error' : undefined}
                required
              />
            </Field>
            <Field label="标题" for="changelog-title">
              <Input
                id="changelog-title"
                name="title"
                value={form().title}
                onValueChange={(inputValue) => update({ title: inputValue })}
                placeholder="这次更新带来了什么"
                maxlength={160}
                aria-invalid={(Boolean(error()) && !form().title.trim()) ? 'true' : 'false'}
                aria-describedby={error() ? 'changelog-form-error' : undefined}
                required
              />
            </Field>
          </div>
          <Field
            label="显示的发布时间（选填）"
            for="changelog-release-at"
            hint={`按浏览器时区（${timeZone}）填写。留空则显示${props.entry?.publishedAt ? `实际发布时间：${formatChangelogTime(props.entry.publishedAt)}` : '实际发布时的时间'}。`}
          >
            <Input
              id="changelog-release-at"
              name="releaseAt"
              type="datetime-local"
              value={releaseTime()}
              onValueChange={(inputValue) => {
                setReleaseTime(inputValue)
                setError('')
              }}
              aria-describedby="changelog-release-at-message"
            />
          </Field>
          <Field
            label="摘要"
            for="changelog-summary"
            hint="可选。会显示在标题下方，最多 500 个字。"
          >
            <Textarea
              id="changelog-summary"
              name="summary"
              value={form().summary}
              onValueChange={(inputValue) => update({ summary: inputValue })}
              rows={3}
              maxlength={500}
              placeholder="用一两句话概括本次更新"
            />
          </Field>
          <Field
            label="更新内容"
            for="changelog-body"
            hint="支持空行分段、**加粗**、`代码` 和完整的 Markdown HTTP(S) 链接。"
          >
            <Textarea
              id="changelog-body"
              name="body"
              value={form().body}
              onValueChange={(inputValue) => update({ body: inputValue })}
              rows={12}
              maxlength={20000}
              placeholder={'- 新增……\n\n- 修复……'}
              aria-invalid={(Boolean(error()) && !form().body.trim()) ? 'true' : 'false'}
              aria-describedby={error() ? 'changelog-form-error' : undefined}
              required
            />
          </Field>
          {error() && (
            <p
              ref={(element) => { errorRef = element }}
              id="changelog-form-error"
              class="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              role="alert"
              tabindex={-1}
            >
              {error()}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? '正在保存…' : props.entry ? '保存修改' : '保存草稿'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function validateChangelog(form: ChangelogInput) {
  if (!form.version.trim()) return '版本号不能为空'
  if (!form.title.trim()) return '标题不能为空'
  if (!form.body.trim()) return '更新内容不能为空'
  return ''
}
