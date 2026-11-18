import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

function encode(value: string) {
  const bytes = new TextEncoder().encode(value)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function decode(value: string) {
  const binary = atob(value)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export function Base64Tool() {
  const [text, setText] = useState('拾贰')
  const [error, setError] = useState('')

  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">按 UTF-8 处理，中文不会变成乱码。</p>
      <Textarea rows={6} aria-label="Base64 文本" className="font-mono" value={text} onChange={(event) => setText(event.target.value)} />
      <div className="flex gap-2">
        <Button
          type="button"
          onClick={() => {
            setText(encode(text))
            setError('')
          }}
        >
          编码
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            try {
              setText(decode(text))
              setError('')
            } catch {
              setError('这不是合法的 Base64')
            }
          }}
        >
          解码
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
