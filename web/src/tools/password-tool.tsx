import { createSignal } from 'solid-js'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'

const sets = {
  lower: 'abcdefghijkmnopqrstuvwxyz',
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  digit: '23456789',
  symbol: '!@#$%^&*-_',
}

export function PasswordTool() {
  const [length, setLength] = createSignal(16)
  const [password, setPassword] = createSignal('')

  function generate() {
    if (!Number.isInteger(length()) || length() < 8 || length() > 64) return
    const alphabet = sets.lower + sets.upper + sets.digit + sets.symbol
    const bytes = new Uint32Array(length())
    crypto.getRandomValues(bytes)
    setPassword([...bytes].map((byte) => alphabet[byte % alphabet.length]).join(''))
  }

  return (
    <form class="grid max-w-md gap-3" onSubmit={(event) => { event.preventDefault(); generate() }}>
      <label class="grid gap-1 text-sm">
        长度
        <Input
          type="number"
          min={8}
          max={64}
          step={1}
          required
          value={String(length())}
          onValueChange={(inputValue) => setLength(Number(inputValue))}
        />
      </label>
      <Button type="submit">
        生成
      </Button>
      <Input readonly aria-label="生成的密码" class="font-mono" value={password()} />
      <Button
        type="button"
        variant="outline"
        disabled={!password()}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(password())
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
