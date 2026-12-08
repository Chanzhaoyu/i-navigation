import assert from 'node:assert/strict'
import { test } from 'node:test'

import { api, ApiError, getToken, setToken } from '../src/lib/api.ts'

test('401 handling preserves newer sessions and incorrect-password retries', async (t) => {
  const storage = new Map<string, string>()
  const redirects: string[] = []
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  } })
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    dispatchEvent: () => true,
    location: { pathname: '/me', assign: (url: string) => redirects.push(url) },
  } })
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow)
    else Reflect.deleteProperty(globalThis, 'window')
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const unauthorized = () => new Response(JSON.stringify({ code: 401, message: 'unauthorized' }), { status: 401 })
  const mockedFetch = t.mock.method(globalThis, 'fetch', async () => unauthorized())

  await assert.rejects(api.me(), ApiError)
  assert.deepEqual(redirects, [], 'anonymous failures must not navigate to login')

  setToken('current')
  await assert.rejects(api.changePassword('wrong-password', 'new-password'), ApiError)
  await assert.rejects(api.login('user', 'wrong-password'), ApiError)
  assert.equal(getToken(), 'current')
  assert.deepEqual(redirects, [])

  for (const request of [() => api.me(), () => api.exportTransfer('json')]) {
    let finish!: (response: Response) => void
    mockedFetch.mock.mockImplementation(() => new Promise<Response>((resolve) => { finish = resolve }))
    setToken('old-session')
    const pending = request()
    setToken('new-session')
    finish(unauthorized())
    await assert.rejects(pending, ApiError)
    assert.equal(getToken(), 'new-session', 'a late 401 must not log out the new session')
    assert.deepEqual(redirects, [])
  }

  mockedFetch.mock.mockImplementation(async () => unauthorized())
  await assert.rejects(api.me(), ApiError)
  assert.equal(getToken(), null)
  assert.deepEqual(redirects, ['/admin/login'])

  mockedFetch.mock.mockImplementation(async () => new Response(JSON.stringify({ code: 0, data: { linkId: 1 } })))
  await api.recordVisit(1)
  assert.equal(mockedFetch.mock.calls.at(-1)?.arguments[1]?.keepalive, true, 'visits must survive same-tab navigation')
})

test('navigation prefetch is scoped to the token it was loaded with', async (t) => {
  const storage = new Map<string, string>()
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  } })
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    dispatchEvent: () => true,
    location: { pathname: '/', assign: () => {} },
  } })
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow)
    else Reflect.deleteProperty(globalThis, 'window')
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage)
    else Reflect.deleteProperty(globalThis, 'localStorage')
    Reflect.deleteProperty(globalThis, '__navigationPrefetch')
    Reflect.deleteProperty(globalThis, '__navigationPrefetchToken')
  })

  const paths: string[] = []
  const mockedFetch = t.mock.method(globalThis, 'fetch', async (input: string) => {
    paths.push(String(input))
    return new Response(JSON.stringify({ code: 0, data: [{ id: 2 }] }))
  })

  setToken('signed-in')
  Reflect.set(globalThis, '__navigationPrefetch', Promise.resolve([{ id: 1 }]))
  Reflect.set(globalThis, '__navigationPrefetchToken', '')
  assert.deepEqual(await api.navigation(), [{ id: 2 }])
  assert.deepEqual(paths, ['/api/navigation'], 'guest prefetch must not leak into a signed-in session')

  mockedFetch.mock.resetCalls()
  Reflect.set(globalThis, '__navigationPrefetch', Promise.resolve([{ id: 3 }]))
  Reflect.set(globalThis, '__navigationPrefetchToken', 'signed-in')
  assert.deepEqual(await api.navigation(), [{ id: 3 }])
  assert.equal(mockedFetch.mock.calls.length, 0, 'matching prefetch should avoid a duplicate request')
  assert.equal(Reflect.get(globalThis, '__navigationPrefetch'), undefined)
  assert.equal(Reflect.get(globalThis, '__navigationPrefetchToken'), undefined)
})
