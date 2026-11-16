import { useMemo, useState } from 'react'

import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

const samples = [
  { name: '邮箱', pattern: String.raw`^[\w.+-]+@[\w-]+\.[\w.-]+$` },
  { name: 'URL', pattern: String.raw`^https?:\/\/\S+$` },
  { name: '手机号', pattern: String.raw`^1[3-9]\d{9}$` },
  { name: '日期', pattern: String.raw`^\d{4}-\d{2}-\d{2}$` },
  { name: 'IPv4', pattern: String.raw`^(?:\d{1,3}\.){3}\d{1,3}$` },
]

export function RegexTool() {
  const [pattern, setPattern] = useState(samples[0]?.pattern ?? '')
  const [text, setText] = useState('ada@example.com')
  const result = useMemo(() => {
    try {
      const expression = new RegExp(pattern)
      return { ok: true as const, matched: expression.test(text) }
    } catch (error) {
      return { ok: false as const, message: error instanceof Error ? error.message : '正则无效' }
    }
  }, [pattern, text])

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {samples.map((sample) => (
          <button
            key={sample.name}
            type="button"
            className="rounded-full border px-3 py-1 text-xs hover:bg-muted"
            onClick={() => setPattern(sample.pattern)}
          >
            {sample.name}
          </button>
        ))}
      </div>
      <Input value={pattern} onChange={(event) => setPattern(event.target.value)} aria-label="正则" />
      <Textarea rows={4} value={text} onChange={(event) => setText(event.target.value)} />
      {result.ok ? (
        <p className="text-sm">{result.matched ? '匹配' : '不匹配'}</p>
      ) : (
        <p className="text-sm text-destructive">{result.message}</p>
      )}
    </div>
  )
}
