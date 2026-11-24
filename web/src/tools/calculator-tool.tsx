import { createSignal } from 'solid-js'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import { evaluateExpression } from '@/lib/calculator'

export function CalculatorTool() {
  const [expression, setExpression] = createSignal('1+2*(3+4)')
  const [result, setResult] = createSignal('')
  const [error, setError] = createSignal('')

  return (
    <div class="grid max-w-md gap-3">
      <Input aria-label="算式" class="font-mono" value={expression()} onValueChange={setExpression} />
      <Button
        type="button"
        onClick={() => {
          try {
            setResult(String(evaluateExpression(expression())))
            setError('')
          } catch (err) {
            setError(err instanceof Error ? err.message : '算不了')
          }
        }}
      >
        计算
      </Button>
      {error() ? <p class="text-sm text-destructive">{error()}</p> : <output class="wrap-anywhere font-mono text-3xl tabular-nums">{result()}</output>}
    </div>
  )
}
