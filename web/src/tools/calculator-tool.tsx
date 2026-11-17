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
      <Input value={expression} onChange={(event) => setExpression(event.target.value)} />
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
      {error ? <p className="text-sm text-destructive">{error}</p> : <p className="font-heading text-3xl">{result}</p>}
    </div>
  )
}
