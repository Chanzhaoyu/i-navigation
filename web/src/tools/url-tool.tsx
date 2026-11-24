import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

export function UrlTool() {
  const [text, setText] = useState('https://example.com/a b')
  const [error, setError] = useState('')

  return (
    <div className="grid gap-3">
      <Textarea rows={6} aria-label="URL 文本" className="font-mono" value={text} onChange={(event) => setText(event.target.value)} />
      <div className="flex gap-2">
        <Button type="button" onClick={() => { setText(encodeURIComponent(text)); setError('') }}>
          编码
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            try {
              setText(decodeURIComponent(text))
              setError('')
            } catch {
              setError('这不是合法的编码')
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
