import assert from 'node:assert/strict'
import { test } from 'node:test'

import { invalidateNavigation, queryClient, queryKeys } from '../src/lib/query.ts'

test('navigation mutations invalidate link snapshots held by home widgets', async () => {
  try {
    queryClient.setQueryData(queryKeys.navigation, [{ id: 1 }])
    queryClient.setQueryData(queryKeys.widgetData, { favorites: [{ id: 1 }] })
    queryClient.setQueryData(queryKeys.siteBranding, { name: 'Site' })
    await invalidateNavigation()
    assert.equal(queryClient.getQueryState(queryKeys.navigation)?.isInvalidated, true)
    assert.equal(queryClient.getQueryState(queryKeys.widgetData)?.isInvalidated, true)
    assert.equal(queryClient.getQueryState(queryKeys.siteBranding)?.isInvalidated, false)
  } finally {
    queryClient.clear()
  }
})
