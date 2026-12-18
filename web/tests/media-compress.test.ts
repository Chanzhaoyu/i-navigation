import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  estimateVideoOutput,
  formatClock,
  formatDurationChinese,
  formatKeepDuration,
  parseTimeInput,
  qualityToGifParams,
} from '../src/lib/media-compress.ts'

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

test('time helpers format and parse clock values', () => {
  assert.equal(formatClock(0), '00:00')
  assert.equal(formatClock(18.9), '00:18')
  assert.equal(formatClock(92), '01:32')
  assert.equal(formatClock(3661), '1:01:01')
  assert.equal(formatClock(Number.NaN), '00:00')

  assert.equal(parseTimeInput(''), null)
  assert.equal(parseTimeInput('00:18'), 18)
  assert.equal(parseTimeInput('01:32'), 92)
  assert.equal(parseTimeInput('1:01:01'), 3661)
  assert.equal(parseTimeInput('92'), 92)
  assert.equal(parseTimeInput('12.5'), 12.5)
  assert.equal(parseTimeInput('1:60'), null)
  assert.equal(parseTimeInput('abc'), null)
  assert.equal(parseTimeInput('-3'), null)

  assert.equal(formatDurationChinese(134), '2 分 14 秒')
  assert.equal(formatDurationChinese(42), '42 秒')
  assert.equal(formatDurationChinese(0), '未知时长')
  assert.equal(formatKeepDuration(74), '1 分 14 秒')
  assert.equal(formatKeepDuration(0), '0 分 0 秒')
})

test('video estimate uses real parameters and shrinks with lower quality or resolution', () => {
  const base = {
    sourceWidth: 1920,
    sourceHeight: 1080,
    sourceDuration: 134,
    sourceSize: 186 * 1024 * 1024,
    trimDuration: 134,
    quality: 70,
    maxWidth: 0,
    maxHeight: 0,
    fps: 0,
    audio: 'compressed' as const,
  }
  const full = estimateVideoOutput(base)
  assert.ok(full)
  assert.ok(full.savingPercent > 50)
  assert.ok(full.savingPercent < 95)

  const smaller = estimateVideoOutput({ ...base, maxWidth: 1280, maxHeight: 720 })
  assert.ok(smaller)
  assert.ok(smaller.bytes < full.bytes)

  const lowerQuality = estimateVideoOutput({ ...base, quality: 40 })
  assert.ok(lowerQuality)
  assert.ok(lowerQuality.bytes < full.bytes)

  const muted = estimateVideoOutput({ ...base, audio: 'mute' })
  assert.ok(muted)
  assert.ok(muted.bytes < full.bytes)

  const trimmed = estimateVideoOutput({ ...base, trimDuration: 67 })
  assert.ok(trimmed)
  assert.equal(trimmed.bytes, Math.round(full.bytes / 2))
})

test('video estimate returns null when it cannot estimate confidently', () => {
  const base = {
    sourceWidth: 1920,
    sourceHeight: 1080,
    sourceDuration: 134,
    sourceSize: 186 * 1024 * 1024,
    trimDuration: 134,
    quality: 70,
    maxWidth: 0,
    maxHeight: 0,
    fps: 0,
    audio: 'compressed' as const,
  }
  assert.equal(estimateVideoOutput({ ...base, sourceDuration: 0 }), null)
  assert.equal(estimateVideoOutput({ ...base, sourceSize: 0 }), null)
  assert.equal(estimateVideoOutput({ ...base, sourceWidth: 0 }), null)
  assert.equal(estimateVideoOutput({ ...base, trimDuration: 0 }), null)
  // 原视频码率很低时，无法保证压缩后更小
  assert.equal(estimateVideoOutput({ ...base, sourceSize: 1024 * 1024 }), null)
})
