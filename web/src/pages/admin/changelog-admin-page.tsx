import { useMutation, useQuery } from '@tanstack/react-query'
import { Eye, EyeOff, FilePenLine, History, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDelete } from '@/components/confirm-delete'
import { Field } from '@/components/field'
import { Badge } from '@/components/ui/badge'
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
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { formatChangelogTime, fromLocalChangelogTime, toLocalChangelogTime } from '@/lib/changelog-time'
import { queryClient, queryKeys } from '@/lib/query'
import type { ChangelogEntry, ChangelogInput } from '@/lib/types'

function invalidateChangelog() {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.adminChangelog }),
    queryClient.invalidateQueries({ queryKey: queryKeys.changelog }),
  ])
}

export function ChangelogAdminPage() {
  const entries = useQuery({ queryKey: queryKeys.adminChangelog, queryFn: api.adminChangelog })
  const [editor, setEditor] = useState<{ entry: ChangelogEntry | null } | null>(null)
  const [pendingDelete, setPendingDelete] = useState<ChangelogEntry | null>(null)
  const publish = useMutation({
    mutationFn: ({ entry, published }: { entry: ChangelogEntry; published: boolean }) =>
      api.setChangelogPublished(entry.id, published),
    onSuccess: async (entry) => {
      toast.success(entry.published ? '更新日志已发布' : '更新日志已撤回')
      await invalidateChangelog()
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const remove = useMutation({
    mutationFn: api.deleteChangelog,
    onSuccess: async () => {
      setPendingDelete(null)
      toast.success('更新日志已删除')
      await invalidateChangelog()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">先保存草稿，确认内容后再发布到公开更新页。</p>
          <Button className="mt-2 px-0" variant="link" asChild>
            <a href="/changelog" target="_blank" rel="noopener noreferrer">
              <Eye />
              查看公开更新页
            </a>
          </Button>
        </div>
        <Button onClick={() => setEditor({ entry: null })}>
          <Plus />
          新建更新日志
        </Button>
      </div>

      {entries.isLoading && <Skeleton className="h-64 rounded-2xl" />}
      {entries.isError && (
        <div className="rounded-2xl border bg-card p-6" role="alert">
          <p>{(entries.error as Error).message}</p>
          <Button className="mt-3" variant="outline" onClick={() => void entries.refetch()}>
            重试
          </Button>
        </div>
      )}
      {entries.isSuccess && entries.data.length === 0 && (
        <div className="rounded-2xl border border-dashed bg-card px-6 py-14 text-center">
          <History className="mx-auto size-6 text-muted-foreground" />
          <p className="mt-3 font-medium">还没有更新日志</p>
          <p className="mt-1 text-sm text-muted-foreground">创建一条草稿，完成后再发布。</p>
        </div>
      )}
      {entries.isSuccess && entries.data.length > 0 && (
        <ul className="grid gap-3">
          {entries.data.map((entry) => {
            const date = entry.releaseAt ?? entry.publishedAt
            return (
              <li key={entry.id} className="rounded-2xl border bg-card p-5">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={entry.published ? 'default' : 'secondary'}>
                        {entry.published ? '已发布' : '草稿'}
                      </Badge>
                      <span className="text-xs font-medium text-muted-foreground">{entry.version}</span>
                      {date && (
                        <time dateTime={date} className="text-xs text-muted-foreground">
                          {!entry.published && '设定时间 · '}{formatChangelogTime(date)}
                        </time>
                      )}
                    </div>
                    <h2 className="mt-2 truncate font-heading text-xl">{entry.title}</h2>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {entry.summary || '没有摘要'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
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

      {editor && (
        <ChangelogDialog
          key={editor.entry?.id ?? 'new'}
          open
          entry={editor.entry}
          onOpenChange={(open) => !open && setEditor(null)}
        />
      )}
      <ConfirmDelete
        open={pendingDelete != null}
        title={`删除更新日志「${pendingDelete?.title ?? ''}」？`}
        description="草稿和已发布记录都会永久删除，不能恢复。"
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => pendingDelete && remove.mutate(pendingDelete.id)}
      />
    </div>
  )
}

function ChangelogDialog({
  open,
  entry,
  onOpenChange,
}: {
  open: boolean
  entry: ChangelogEntry | null
  onOpenChange: (open: boolean) => void
}) {
  const [form, setForm] = useState<ChangelogInput>(() => ({
    version: entry?.version ?? '',
    title: entry?.title ?? '',
    summary: entry?.summary ?? '',
    body: entry?.body ?? '',
  }))
  const initialReleaseTime = toLocalChangelogTime(entry?.releaseAt)
  const [releaseTime, setReleaseTime] = useState(initialReleaseTime)
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const [error, setError] = useState('')
  const errorRef = useRef<HTMLParagraphElement>(null)
  const save = useMutation({
    mutationFn: (input: ChangelogInput) =>
      entry ? api.updateChangelog(entry.id, input) : api.createChangelog(input),
    onSuccess: async () => {
      toast.success(entry ? '更新日志已保存' : '草稿已创建')
      onOpenChange(false)
      await invalidateChangelog()
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])

  function update(patch: Partial<ChangelogInput>) {
    setForm((current) => ({ ...current, ...patch }))
    setError('')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{entry ? '编辑更新日志' : '新建更新日志'}</DialogTitle>
          <DialogDescription>
            正文支持空行分段、**加粗**、`行内代码` 和完整的 Markdown HTTP(S) 链接。
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            const validation = validateChangelog(form)
            if (validation) {
              setError(validation)
              return
            }
            const input = { ...form }
            if (releaseTime !== initialReleaseTime) {
              const releaseAt = releaseTime === '' ? '' : fromLocalChangelogTime(releaseTime)
              if (releaseAt == null) {
                setError('请选择有效的发布时间')
                return
              }
              input.releaseAt = releaseAt
            }
            save.mutate(input)
          }}
        >
          <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
            <Field label="版本号" htmlFor="changelog-version">
              <Input
                id="changelog-version"
                name="version"
                value={form.version}
                onChange={(event) => update({ version: event.target.value })}
                placeholder="v1.2.0"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={32}
                aria-invalid={Boolean(error) && !form.version.trim()}
                aria-describedby={error ? 'changelog-form-error' : undefined}
                required
              />
            </Field>
            <Field label="标题" htmlFor="changelog-title">
              <Input
                id="changelog-title"
                name="title"
                value={form.title}
                onChange={(event) => update({ title: event.target.value })}
                placeholder="这次更新带来了什么"
                maxLength={160}
                aria-invalid={Boolean(error) && !form.title.trim()}
                aria-describedby={error ? 'changelog-form-error' : undefined}
                required
              />
            </Field>
          </div>
          <Field
            label="显示的发布时间（选填）"
            htmlFor="changelog-release-at"
            hint={`按浏览器时区（${timeZone}）填写。留空则显示${entry?.publishedAt ? `实际发布时间：${formatChangelogTime(entry.publishedAt)}` : '实际发布时的时间'}。`}
          >
            <Input
              id="changelog-release-at"
              name="releaseAt"
              type="datetime-local"
              value={releaseTime}
              onChange={(event) => {
                setReleaseTime(event.target.value)
                setError('')
              }}
              aria-describedby="changelog-release-at-message"
            />
          </Field>
          <Field
            label="摘要"
            htmlFor="changelog-summary"
            hint="可选。会显示在标题下方，最多 500 个字。"
          >
            <Textarea
              id="changelog-summary"
              name="summary"
              value={form.summary}
              onChange={(event) => update({ summary: event.target.value })}
              rows={3}
              maxLength={500}
              placeholder="用一两句话概括本次更新"
            />
          </Field>
          <Field
            label="更新内容"
            htmlFor="changelog-body"
            hint="支持空行分段、**加粗**、`代码` 和完整的 Markdown HTTP(S) 链接。"
          >
            <Textarea
              id="changelog-body"
              name="body"
              value={form.body}
              onChange={(event) => update({ body: event.target.value })}
              rows={12}
              maxLength={20000}
              placeholder={'- 新增……\n\n- 修复……'}
              aria-invalid={Boolean(error) && !form.body.trim()}
              aria-describedby={error ? 'changelog-form-error' : undefined}
              required
            />
          </Field>
          {error && (
            <p
              ref={errorRef}
              id="changelog-form-error"
              className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              role="alert"
              tabIndex={-1}
            >
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? '正在保存…' : entry ? '保存修改' : '保存草稿'}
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
