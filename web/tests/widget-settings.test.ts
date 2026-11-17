import assert from 'node:assert/strict'
import { test } from 'node:test'

import { onWidgetSettingsRequested, requestWidgetSettings } from '../src/lib/widget-settings.ts'

test('an explicit widget settings request opens once across navigation', () => {
  let opened = 0
  const subscribe = () => onWidgetSettingsRequested(() => { opened++ })
  function visitHome() {
    const leave = subscribe()
    leave()
  }

  const leaveHome = subscribe()
  assert.equal(opened, 0)
  requestWidgetSettings()
  assert.equal(opened, 1)
  leaveHome()
  visitHome()
  assert.equal(opened, 1)

  requestWidgetSettings()
  visitHome()
  visitHome()
  assert.equal(opened, 2)
})
