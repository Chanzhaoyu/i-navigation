import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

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
    const alphabet = sets.lower + sets.upper + sets.digit + sets.symbol
    const bytes = new Uint32Array(length)
    crypto.getRandomValues(bytes)
    setPassword([...bytes].map((byte) => alphabet[byte % alphabet.length]).join(''))
  }

  return (
    <div className="grid max-w-md gap-3">
      <label className="grid gap-1 text-sm">
        长度
        <Input
          type="number"
          min={8}
          max={64}
          value={length}
          onChange={(event) => setLength(Number(event.target.value))}
        />
      </label>
      <Button type="button" onClick={generate}>
        生成
      </Button>
      <Input readOnly value={password} />
      <Button
        type="button"
        variant="outline"
        disabled={!password}
        onClick={() => navigator.clipboard.writeText(password)}
      >
        复制
      </Button>
    </div>
  )
}
