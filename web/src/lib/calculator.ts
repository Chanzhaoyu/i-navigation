// 手写的四则运算，不使用 eval。只接受数字、小数点和 + - * / ( )。
export function evaluateExpression(source: string) {
  const tokens = source.match(/\d+(?:\.\d+)?|[+*/()-]/g)
  if (!tokens || tokens.join('') !== source.replace(/\s+/g, '')) {
    throw new Error('只能包含数字和 + - * / ( )')
  }
  const output: string[] = []
  const ops: string[] = []
  const prec: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2 }
  let expectingOperand = true
  for (const token of tokens) {
    if (/^\d/.test(token)) {
      if (!expectingOperand) throw new Error('缺少运算符')
      output.push(token)
      expectingOperand = false
      continue
    }
    if (token === '(') {
      if (!expectingOperand) throw new Error('缺少运算符')
      ops.push(token)
      continue
    }
    if (token === ')') {
      if (expectingOperand) throw new Error('表达式不完整')
      while (ops.length && ops[ops.length - 1] !== '(') output.push(ops.pop()!)
      if (ops.pop() !== '(') throw new Error('括号不配对')
      continue
    }
    if (expectingOperand) throw new Error('表达式不完整')
    while (ops.length && ops[ops.length - 1] !== '(' && (prec[ops[ops.length - 1]!] ?? 0) >= prec[token]!) {
      output.push(ops.pop()!)
    }
    ops.push(token)
    expectingOperand = true
  }
  if (expectingOperand) throw new Error('表达式不完整')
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
  if (!Number.isFinite(stack[0])) throw new Error('结果不是有限数字，请检查除数及数值范围')
  return stack[0]!
}

