import { useMutation } from '@tanstack/react-query'
import { Download, FileJson, FileUp, ShieldCheck } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api } from '@/lib/api'
import { queryClient, queryKeys } from '@/lib/query'
import type { TransferResult } from '@/lib/types'

type Format = 'json' | 'html'

export function TransferPage() {
  const fileInput = useRef<HTMLInputElement>(null)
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
      link.click()
      URL.revokeObjectURL(url)
    },
    onSuccess: () => toast.success('备份已下载'),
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
        queryClient.invalidateQueries({ queryKey: queryKeys.navigation }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tagsAll }),
        queryClient.invalidateQueries({ queryKey: queryKeys.adminTags }),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  async function chooseFile(next: File | null) {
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
    const detected = next.name.toLowerCase().endsWith('.html') ? 'html' : 'json'
    setFormat(detected)
    setContent(await next.text())
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="rounded-2xl border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck className="size-5" />
          </span>
          <div>
            <h2 className="font-medium">公开导航数据</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              备份分类、公开链接、环境、模板参数和快捷标签。用户账号、密码、私人链接与私人备注不会写入文件。
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border bg-card p-5">
        <div>
          <h2 className="font-medium">导出</h2>
          <p className="mt-1 text-sm text-muted-foreground">JSON 可完整恢复本站结构；HTML 可导入 Chrome、Safari 等浏览器。</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            className="flex items-center gap-3 rounded-xl border p-4 text-left hover:border-primary/40 hover:bg-muted/30"
            onClick={() => exportData.mutate('json')}
            disabled={exportData.isPending}
          >
            <span className="grid size-10 place-items-center rounded-xl bg-muted">
              <FileJson className="size-5" />
            </span>
            <span>
              <span className="block text-sm font-medium">JSON 完整备份</span>
              <span className="block text-xs text-muted-foreground">推荐用于迁移和恢复</span>
            </span>
            <Download className="ml-auto size-4 text-muted-foreground" />
          </button>
          <button
            type="button"
            className="flex items-center gap-3 rounded-xl border p-4 text-left hover:border-primary/40 hover:bg-muted/30"
            onClick={() => exportData.mutate('html')}
            disabled={exportData.isPending}
          >
            <span className="grid size-10 place-items-center rounded-xl bg-muted">
              <FileUp className="size-5" />
            </span>
            <span>
              <span className="block text-sm font-medium">浏览器书签 HTML</span>
              <span className="block text-xs text-muted-foreground">分类会变成书签文件夹</span>
            </span>
            <Download className="ml-auto size-4 text-muted-foreground" />
          </button>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border bg-card p-5">
        <div>
          <h2 className="font-medium">导入</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            只新增内容；同名分类会复用，同一分类里地址相同的链接和标签会跳过，不覆盖现有数据。
          </p>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept=".json,.html,.htm,application/json,text/html"
          className="hidden"
          onChange={(event) => void chooseFile(event.target.files?.[0] ?? null)}
        />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className="flex w-full flex-col items-center justify-center rounded-xl border border-dashed bg-muted/20 px-4 py-8 text-center hover:border-primary/40 hover:bg-muted/35"
        >
          <FileUp className="size-6 text-muted-foreground" />
          <span className="mt-2 text-sm font-medium">{file ? file.name : '选择 JSON 或 HTML 文件'}</span>
          <span className="mt-1 text-xs text-muted-foreground">
            {file ? `${Math.max(1, Math.round(file.size / 1024))} KB · 点击更换` : '最大 8 MB'}
          </span>
        </button>
        {file && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1.5 text-xs text-muted-foreground">
              文件格式
              <Select value={format} onValueChange={(value) => setFormat(value as Format)}>
                <SelectTrigger className="w-40" aria-label="文件格式">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="json">JSON 备份</SelectItem>
                  <SelectItem value="html">浏览器书签 HTML</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <Button disabled={importData.isPending || !content} onClick={() => importData.mutate()}>
              {importData.isPending ? '正在导入…' : '开始导入'}
            </Button>
          </div>
        )}
        {result && (
          <div className="grid gap-2 rounded-xl border bg-muted/20 p-3 text-sm sm:grid-cols-3">
            <span>新建分类 <strong>{result.categoriesCreated}</strong></span>
            <span>复用分类 <strong>{result.categoriesReused}</strong></span>
            <span>新建链接 <strong>{result.linksCreated}</strong></span>
            <span>跳过链接 <strong>{result.linksSkipped}</strong></span>
            <span>新建标签 <strong>{result.tagsCreated}</strong></span>
            <span>跳过标签 <strong>{result.tagsSkipped}</strong></span>
          </div>
        )}
      </section>
    </div>
  )
}
