import { useState } from 'react'
import QRCode from 'qrcode'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

export function QrCodeTool() {
  const [text, setText] = useState('https://go.dev')
  const [image, setImage] = useState('')
  const [error, setError] = useState('')

  return (
    <div className="grid gap-3">
      <Textarea rows={4} value={text} onChange={(event) => setText(event.target.value)} />
      <Button
        type="button"
        onClick={() => {
          QRCode.toDataURL(text, { margin: 1, width: 280 })
            .then((url) => {
              setImage(url)
              setError('')
            })
            .catch((err: unknown) => setError(err instanceof Error ? err.message : '生成失败'))
        }}
      >
        生成二维码
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {image && <img src={image} alt="二维码" className="h-56 w-56 rounded-xl border bg-white p-2" />}
    </div>
  )
}
