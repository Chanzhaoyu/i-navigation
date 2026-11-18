import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'

const sets = {
  lower: 'abcdefghijkmnopqrstuvwxyz',
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  digit: '23456789',
  symbol: '!@#$%^&*-_',
}

export function PasswordTool() {
  const [length, setLength] = useState(16)
  const [password, setPassword] = useState('')

  function generate() {
    if (!Number.isInteger(length) || length < 8 || length > 64) return
    const alphabet = sets.lower + sets.upper + sets.digit + sets.symbol
    const bytes = new Uint32Array(length)
    crypto.getRandomValues(bytes)
    setPassword([...bytes].map((byte) => alphabet[byte % alphabet.length]).join(''))
  }

  return (
    <form className="grid max-w-md gap-3" onSubmit={(event) => { event.preventDefault(); generate() }}>
      <label className="grid gap-1 text-sm">
        长度
        <Input
          type="number"
          min={8}
          max={64}
          step={1}
          required
          value={length}
          onChange={(event) => setLength(Number(event.target.value))}
        />
      </label>
      <Button type="submit">
        生成
      </Button>
      <Input readOnly aria-label="生成的密码" className="font-mono" value={password} />
      <Button
        type="button"
        variant="outline"
        disabled={!password}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(password)
            toast.success('已复制密码')
          } catch {
            toast.error('复制失败')
          }
        }}
      >
        复制
      </Button>
    </form>
  )
}
