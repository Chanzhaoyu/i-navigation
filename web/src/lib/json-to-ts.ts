function tsType(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) {
    if (value.length === 0) return 'unknown[]'
    const types = [...new Set(value.map(tsType))]
    return types.length === 1 ? `${types[0]}[]` : `(${types.join(' | ')})[]`
  }
  if (typeof value === 'object') {
    const fields = Object.entries(value).map(([key, child]) => `${JSON.stringify(key)}: ${tsType(child)}`)
    return `{ ${fields.join('; ')} }`
  }
  return typeof value
}

export function jsonToInterface(source: string) {
  const value = JSON.parse(source) as unknown
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return `export type Root = ${tsType(value)}`
  }
  const fields = Object.entries(value)
    .map(([key, child]) => `  ${/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ? key : JSON.stringify(key)}: ${tsType(child)}`)
    .join('\n')
  return `export interface Root {\n${fields}\n}`
}

