import { useMutation } from '@tanstack/react-query'
import { ArrowLeftRight, Download, FileJson, FileUp, Loader2, ShieldCheck, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { api } from '@/lib/api'
import { invalidateNavigation, queryClient, queryKeys } from '@/lib/query'
import type { TransferResult } from '@/lib/types'

type Format = 'json' | 'html'

export function TransferPage() {
  const fileInput = useRef<HTMLInputElement>(null)
  const selection = useRef(0)
  const [file, setFile] = useState<File | null>(null)
  const [content, setContent] = useState('')
  const [format, setFormat] = useState<Format>('json')
  const [result, setResult] = useState<TransferResult | null>(null)

  const exportData = useMutation({
    mutationFn: async (next: Format) => {
      const blob = await api.exportTransfer(next)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `navigation-${new Date().toISOString().slice(0, 10)}.${next}`
      link.style.display = 'none'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      return next
    },
    onSuccess: (next) => toast.success(`已下载 ${next.toUpperCase()} 备份`),
    onError: (error: Error) => toast.error(error.message),
  })

  const importData = useMutation({
    mutationFn: () => api.importTransfer(format, content),
    onSuccess: async (data) => {
      setResult(data)
      toast.success(`已导入 ${data.linksCreated} 条链接`)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.categories }),
        queryClient.invalidateQueries({ queryKey: queryKeys.links }),
        invalidateNavigation(),
        queryClient.invalidateQueries({ queryKey: queryKeys.tagsAll }),
        queryClient.invalidateQueries({ queryKey: queryKeys.adminTags }),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  async function chooseFile(next: File | null) {
    const id = ++selection.current
    setFile(next)
    setResult(null)
    if (!next) {
      setContent('')
      return
    }
    if (next.size > 8 * 1024 * 1024) {
      toast.error('文件不能超过 8 MB')
      setFile(null)
      setContent('')
      return
    }
    const detected = /\.html?$/i.test(next.name) ? 'html' : 'json'
    setFormat(detected)
    const text = await next.text()
    if (selection.current !== id) return
    setContent(text)
  }

  const busy = exportData.isPending || importData.isPending

  return (
    <div className="flex flex-col gap-5">
      <div className="interior-panel flex items-start gap-3 p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <ShieldCheck className="size-4.5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">只导出公开数据</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
            备份分类、公开链接、标识、模板参数和快捷标签。用户账号、密码、私人链接与私人备注不会写入文件。
          </p>
        </div>
      </div>

      <section className="interior-panel p-4 sm:p-5" aria-labelledby="transfer-export">
        <div className="management-panel-heading">
          <div>
            <h2 id="transfer-export" className="text-sm font-semibold">导出</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">选一种格式下载当前站点数据。</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <ExportTile
            icon={FileJson}
            title="JSON 完整备份"
            hint="保留分类顺序、参数与环境标识，推荐用于迁移和恢复。"
            badge="推荐"
            pending={exportData.isPending && exportData.variables === 'json'}
            disabled={busy}
            onClick={() => exportData.mutate('json')}
          />
          <ExportTile
            icon={FileUp}
            title="浏览器书签 HTML"
            hint="分类会变成书签文件夹，可直接导入 Chrome、Safari。"
            pending={exportData.isPending && exportData.variables === 'html'}
            disabled={busy}
            onClick={() => exportData.mutate('html')}
          />
        </div>
      </section>

      <section className="interior-panel p-4 sm:p-5" aria-labelledby="transfer-import">
        <div className="management-panel-heading">
          <div>
            <h2 id="transfer-import" className="text-sm font-semibold">导入</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              只新增内容。同名分类会复用，同一分类里地址相同的链接会跳过，不覆盖现有数据。
            </p>
          </div>
        </div>

        <input
          ref={fileInput}
          type="file"
          accept=".json,.html,.htm,application/json,text/html"
          className="hidden"
          onChange={(event) => {
            const next = event.target.files?.[0] ?? null
            event.target.value = ''
            void chooseFile(next)
          }}
        />

        {file ? (
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex items-center gap-3 rounded-xl border border-border/80 bg-muted/25 p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-card text-muted-foreground">
                {format === 'json' ? <FileJson className="size-4.5" aria-hidden /> : <FileUp className="size-4.5" aria-hidden />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{file.name}</p>
                <p className="text-xs text-muted-foreground">
                  {Math.max(1, Math.round(file.size / 1024))} KB · 已识别为 {format === 'json' ? 'JSON 备份' : '书签 HTML'}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => fileInput.current?.click()}
                disabled={busy}
              >
                更换
              </Button>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
                文件格式
                <Select value={format} onValueChange={(value) => setFormat(value as Format)}>
                  <SelectTrigger className="h-9 w-44" aria-label="文件格式">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="json">JSON 备份</SelectItem>
                    <SelectItem value="html">浏览器书签 HTML</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <Button disabled={busy || !content} onClick={() => importData.mutate()}>
                {importData.isPending ? (
                  <><Loader2 className="animate-spin" data-icon="inline-start" />正在导入…</>
                ) : (
                  <><Upload data-icon="inline-start" />开始导入</>
                )}
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              void chooseFile(event.dataTransfer.files?.[0] ?? null)
            }}
            disabled={busy}
            className="management-dropzone mt-4"
          >
            <span className="grid size-10 place-items-center rounded-full bg-card text-muted-foreground shadow-[var(--shadow-1)]">
              <ArrowLeftRight className="size-4.5" aria-hidden />
            </span>
            <span className="mt-2.5 text-sm font-medium">选择 JSON 或 HTML 文件</span>
            <span className="mt-1 text-xs text-muted-foreground">最大 8 MB，拖放或点击选择</span>
          </button>
        )}

        {result && (
          <>
            <Separator className="my-4" />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">导入结果</h3>
                <Badge variant="secondary">已完成</Badge>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Stat label="新建分类" value={result.categoriesCreated} tone="created" />
                <Stat label="复用分类" value={result.categoriesReused} />
                <Stat label="新建链接" value={result.linksCreated} tone="created" />
                <Stat label="跳过链接" value={result.linksSkipped} />
                <Stat label="新建标签" value={result.tagsCreated} tone="created" />
                <Stat label="跳过标签" value={result.tagsSkipped} />
              </dl>
            </div>
          </>
        )}
      </section>
    </div>
  )
}

function ExportTile({ icon: Icon, title, hint, badge, pending, disabled, onClick }: {
  icon: typeof Download
  title: string
  hint: string
  badge?: string
  pending: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="management-export-tile"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-foreground">
        {pending ? <Loader2 className="size-4.5 animate-spin" aria-hidden /> : <Icon className="size-4.5" aria-hidden />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="text-sm font-medium">{title}</span>
          {badge && <Badge variant="secondary" className="h-4 px-1.5 text-[11px]">{badge}</Badge>}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{hint}</span>
      </span>
      <Download className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'created' }) {
  return (
    <div className="rounded-lg border border-border/80 bg-card px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={tone === 'created' ? 'text-lg font-semibold tabular-nums text-primary' : 'text-lg font-semibold tabular-nums'}>
        {value}
      </dd>
    </div>
  )
}
