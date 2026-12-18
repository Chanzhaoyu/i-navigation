import assert from 'node:assert/strict'
import { test } from 'node:test'

import { qualityToGifParams } from '../src/lib/media-compress.ts'

test('quality maps to GIF colors and lossy at anchor points', () => {
  assert.deepEqual(qualityToGifParams(0), { colors: 32, lossy: 200 })
  assert.deepEqual(qualityToGifParams(40), { colors: 64, lossy: 150 })
  assert.deepEqual(qualityToGifParams(80), { colors: 128, lossy: 80 })
  assert.deepEqual(qualityToGifParams(100), { colors: 256, lossy: 0 })
})

test('quality maps to GIF params with piecewise linear interpolation', () => {
  assert.deepEqual(qualityToGifParams(20), { colors: 48, lossy: 175 })
  assert.deepEqual(qualityToGifParams(60), { colors: 96, lossy: 115 })
  assert.deepEqual(qualityToGifParams(90), { colors: 192, lossy: 40 })
  assert.deepEqual(qualityToGifParams(80.4), { colors: 131, lossy: 78 })
})

test('quality mapping clamps and falls back for invalid input', () => {
  assert.deepEqual(qualityToGifParams(-10), { colors: 32, lossy: 200 })
  assert.deepEqual(qualityToGifParams(150), { colors: 256, lossy: 0 })
  assert.deepEqual(qualityToGifParams(Number.NaN), { colors: 128, lossy: 80 })
  assert.deepEqual(qualityToGifParams(Number.POSITIVE_INFINITY), { colors: 128, lossy: 80 })
})
