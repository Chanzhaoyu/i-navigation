import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import { evaluateExpression } from '@/lib/calculator'

export function CalculatorTool() {
  const [expression, setExpression] = useState('1+2*(3+4)')
  const [result, setResult] = useState('')
  const [error, setError] = useState('')

  return (
    <div className="grid max-w-md gap-3">
      <Input aria-label="算式" className="font-mono" value={expression} onChange={(event) => setExpression(event.target.value)} />
      <Button
        type="button"
        onClick={() => {
          try {
            setResult(String(evaluateExpression(expression)))
            setError('')
          } catch (err) {
            setError(err instanceof Error ? err.message : '算不了')
          }
        }}
      >
        计算
      </Button>
      {error ? <p className="text-sm text-destructive">{error}</p> : <output className="wrap-anywhere font-mono text-3xl tabular-nums">{result}</output>}
    </div>
  )
}
