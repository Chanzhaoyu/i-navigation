import { createSignal } from 'solid-js'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

import { jsonToInterface } from '@/lib/json-to-ts'

export function JsonToTsTool() {
  const [input, setInput] = createSignal('{\n  "name": "拾贰"\n}')
  const [output, setOutput] = createSignal('')
  const [error, setError] = createSignal('')

  return (
    <div class="grid gap-3">
      <p class="text-sm text-muted-foreground">把 JSON 对象转成一个 TypeScript interface。嵌套对象会内联。</p>
      <Textarea rows={8} aria-label="JSON 输入" class="font-mono" value={input()} onValueChange={setInput} />
      <div class="flex gap-2">
        <Button
          type="button"
          onClick={() => {
            try {
              setOutput(jsonToInterface(input()))
              setError('')
            } catch (err) {
              setError(err instanceof Error ? err.message : 'JSON 无法解析')
            }
          }}
        >
          生成
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setInput('')
            setOutput('')
            setError('')
          }}
        >
          清空
        </Button>
      </div>
      {error() && <p class="text-sm text-destructive">{error()}</p>}
      <Textarea rows={8} aria-label="TypeScript 输出" class="font-mono" readonly value={output()} />
    </div>
  )
}
