import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

import { jsonToInterface } from '@/lib/json-to-ts'

export function JsonToTsTool() {
  const [input, setInput] = useState('{\n  "name": "拾贰"\n}')
  const [output, setOutput] = useState('')
  const [error, setError] = useState('')

  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">把 JSON 对象转成一个 TypeScript interface。嵌套对象会内联。</p>
      <Textarea rows={8} aria-label="JSON 输入" className="font-mono" value={input} onChange={(event) => setInput(event.target.value)} />
      <div className="flex gap-2">
        <Button
          type="button"
          onClick={() => {
            try {
              setOutput(jsonToInterface(input))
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
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Textarea rows={8} aria-label="TypeScript 输出" className="font-mono" readOnly value={output} />
    </div>
  )
}
