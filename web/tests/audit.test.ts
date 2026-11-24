import assert from 'node:assert/strict'
import { test } from 'node:test'

import { accentForeground } from '../src/lib/appearance.ts'
import { evaluateExpression } from '../src/lib/calculator.ts'
import { jsonToInterface } from '../src/lib/json-to-ts.ts'
import { passwordError } from '../src/lib/password.ts'
import { renderNote } from '../src/lib/note.ts'
import { safeRedirect } from '../src/lib/redirect.ts'

test('redirects stay on the current origin after URL normalization', () => {
  const origin = 'https://navigation.example'
  for (const input of ['//evil.example', '/\\evil.example', '/\n/evil.example', 'https://evil.example', '/admin/login', 42]) {
    assert.equal(safeRedirect(input, origin), undefined, String(input))
  }
  assert.equal(safeRedirect('/me?tab=links#top', origin), '/me?tab=links#top')
  assert.equal(safeRedirect('/calendar/../me', origin), '/me')
})

test('password limits count UTF-8 bytes, matching bcrypt', () => {
  for (const input of ['short', 'a'.repeat(73), '字'.repeat(25)]) assert.ok(passwordError(input))
  for (const input of ['123456', 'a'.repeat(72), '字'.repeat(24)]) assert.equal(passwordError(input), '')
})

test('calculator respects grouping and rejects malformed or nonfinite results', () => {
  assert.equal(evaluateExpression('1+2*(3+4)'), 15)
  assert.equal(evaluateExpression('(10-2)/4'), 2)
  assert.equal(evaluateExpression('1.5 * 2 + 1'), 4)
  for (const input of ['1(2+)', '1 2+', '1+', '()', '(1+2', '1/0', '0/0', 'alert(1)']) {
    assert.throws(() => evaluateExpression(input), undefined, input)
  }
})

test('JSON type inference covers every heterogeneous array element', () => {
  assert.equal(jsonToInterface('[1,"a",null,2]'), 'export type Root = (number | string | null)[]')
  assert.equal(jsonToInterface('[[1],["a"]]'), 'export type Root = (number[] | string[])[]')
  assert.equal(jsonToInterface('{"a-b": [true,false]}'), 'export interface Root {\n  "a-b": boolean[]\n}')
  assert.match(jsonToInterface('[{"a":1},{"b":"s"}]'), /"a": number.*\|.*"b": string/)
})

test('rendered note links open separately without opener access', () => {
  const html = renderNote('查看 [文档](https://example.com/docs)')
  assert.match(html, /target="_blank"/)
  assert.match(html, /rel="noopener noreferrer"/)
})


test('a custom accent uses the higher-contrast black or white text', () => {
  assert.equal(accentForeground('#757575'), '#ffffff')
  assert.equal(accentForeground('#767676'), '#000000')
  assert.equal(accentForeground('#ffff00'), '#000000')
  assert.equal(accentForeground('#0000ff'), '#ffffff')
})
