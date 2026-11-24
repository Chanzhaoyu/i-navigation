import { createSignal, createMemo, For } from 'solid-js'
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
  const [pattern, setPattern] = createSignal(samples[0]?.pattern ?? '')
  const [text, setText] = createSignal('ada@example.com')
  const result = createMemo(() => {
    try {
      const expression = new RegExp(pattern())
      return { ok: true as const, matched: expression.test(text()) }
    } catch (error) {
      return { ok: false as const, message: error instanceof Error ? error.message : '正则无效' }
    }
  })

  return (
    <div class="grid gap-3">
      <div class="flex flex-wrap gap-2">
        <For each={samples} keyed={(sample) => sample.name}>{(sample) => (
          <button
            type="button"
            class="rounded-full border px-3 py-1 text-xs hover:bg-muted"
            onClick={() => setPattern(sample().pattern)}
          >
            {sample().name}
          </button>
        )}</For>
      </div>
      <Input value={pattern()} onValueChange={setPattern} aria-label="正则" />
      <Textarea rows={4} value={text()} onValueChange={setText} />
      {result().ok ? (
        <p class="text-sm">{result().matched ? '匹配' : '不匹配'}</p>
      ) : (
        <p class="text-sm text-destructive">{result().message}</p>
      )}
    </div>
  )
}
