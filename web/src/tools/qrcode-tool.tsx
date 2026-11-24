import { createSignal } from 'solid-js'
import QRCode from 'qrcode'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

export function QrCodeTool() {
  const [text, setText] = createSignal('https://go.dev')
  const [image, setImage] = createSignal('')
  const [error, setError] = createSignal('')

  return (
    <div class="grid gap-3">
      <Textarea rows={4} aria-label="二维码内容" value={text()} onValueChange={setText} />
      <Button
        type="button"
        onClick={() => {
          QRCode.toDataURL(text(), { margin: 1, width: 280 })
            .then((url) => {
              setImage(url)
              setError('')
            })
            .catch((err: unknown) => setError(err instanceof Error ? err.message : '生成失败'))
        }}
      >
        生成二维码
      </Button>
      {error() && <p class="text-sm text-destructive">{error()}</p>}
      {image() && <img src={image()} alt="二维码" class="aspect-square h-auto w-56 max-w-full rounded-xl border bg-white p-2" />}
    </div>
  )
}
