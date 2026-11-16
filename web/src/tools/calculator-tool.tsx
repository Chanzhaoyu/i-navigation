import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

// 手写的四则运算，不使用 eval。只接受数字、小数点和 + - * / ( )。
export function evaluateExpression(source: string) {
  const tokens = source.match(/\d+(?:\.\d+)?|[+*/()-]/g)
  if (!tokens || tokens.join('') !== source.replace(/\s+/g, '')) {
    throw new Error('只能包含数字和 + - * / ( )')
  }
  const output: string[] = []
  const ops: string[] = []
  const prec: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2 }
  for (const token of tokens) {
    if (/^\d/.test(token)) {
      output.push(token)
      continue
    }
    if (token === '(') {
      ops.push(token)
      continue
    }
    if (token === ')') {
      while (ops.length && ops[ops.length - 1] !== '(') output.push(ops.pop()!)
      if (ops.pop() !== '(') throw new Error('括号不配对')
      continue
    }
    while (ops.length && ops[ops.length - 1] !== '(' && (prec[ops[ops.length - 1]!] ?? 0) >= prec[token]!) {
      output.push(ops.pop()!)
    }
    ops.push(token)
  }
  while (ops.length) {
    const op = ops.pop()!
    if (op === '(') throw new Error('括号不配对')
    output.push(op)
  }
  const stack: number[] = []
  for (const token of output) {
    if (/^\d/.test(token)) {
      stack.push(Number(token))
      continue
    }
    const right = stack.pop()
    const left = stack.pop()
    if (left === undefined || right === undefined) throw new Error('表达式不完整')
    if (token === '+') stack.push(left + right)
    if (token === '-') stack.push(left - right)
    if (token === '*') stack.push(left * right)
    if (token === '/') stack.push(left / right)
  }
  if (stack.length !== 1) throw new Error('表达式不完整')
  return stack[0]!
}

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
