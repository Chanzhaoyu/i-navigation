import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

function tsType(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) {
    if (value.length === 0) return 'unknown[]'
    return `${tsType(value[0])}[]`
  }
  if (typeof value === 'object') {
    const fields = Object.entries(value).map(([key, child]) => `${JSON.stringify(key)}: ${tsType(child)}`)
    return `{ ${fields.join('; ')} }`
  }
  return typeof value
}

export function jsonToInterface(source: string) {
  const value = JSON.parse(source) as unknown
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return `export type Root = ${tsType(value)}`
  }
  const fields = Object.entries(value)
    .map(([key, child]) => `  ${/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ? key : JSON.stringify(key)}: ${tsType(child)}`)
    .join('\n')
  return `export interface Root {\n${fields}\n}`
}

export function JsonToTsTool() {
  const [input, setInput] = useState('{\n  "name": "拾贰"\n}')
  const [output, setOutput] = useState('')
  const [error, setError] = useState('')

  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">把 JSON 对象转成一个 TypeScript interface。嵌套对象会内联。</p>
      <Textarea rows={8} value={input} onChange={(event) => setInput(event.target.value)} />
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
      <Textarea rows={8} readOnly value={output} />
    </div>
  )
}
