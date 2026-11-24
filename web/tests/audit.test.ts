import assert from 'node:assert/strict'
import { test } from 'node:test'

import { evaluateExpression } from '../src/lib/calculator.ts'
import { jsonToInterface } from '../src/lib/json-to-ts.ts'
import { availableEnvironmentFilters, groupEnvironmentVariants, linkEnvironmentFilter } from '../src/lib/link-environment.ts'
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

test('same-name links move together only when their environment labels differ', () => {
  const links = [
    { id: 1, name: 'iControl', label: '测试版' },
    { id: 2, name: 'Client', label: '正式' },
    { id: 3, name: 'iControl', label: '文档' },
    { id: 4, name: 'iControl', label: '正式环境' },
    { id: 5, name: 'Swagger', label: '开发' },
    { id: 6, name: 'Client', label: 'Production' },
  ]

  assert.deepEqual(groupEnvironmentVariants(links).map(({ id }) => id), [1, 4, 2, 3, 5, 6])
  assert.deepEqual(links.map(({ id }) => id), [1, 2, 3, 4, 5, 6])
})

test('environment filters only list labels present in visible links', () => {
  assert.deepEqual(availableEnvironmentFilters([
    { label: '测试版' },
    { label: 'UAT' },
    { label: '沙盒' },
    { label: ' 沙盒 ' },
    { label: '' },
  ]), [
    { id: 'all', label: '全部环境' },
    { id: 'test', label: '测试环境' },
    { id: 'label:沙盒', label: '沙盒' },
    { id: 'unlabeled', label: '未标注' },
  ])
  assert.equal(linkEnvironmentFilter('sandbox'), linkEnvironmentFilter('ＳＡＮＤＢＯＸ'))
  assert.deepEqual(availableEnvironmentFilters([]), [{ id: 'all', label: '全部环境' }])
})
