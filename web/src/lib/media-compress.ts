export type GifQualityParams = {
  colors: number
  lossy: number
}

export type VideoAudioOption = 'compressed' | 'high' | 'mute'

export type VideoEstimateInput = {
  sourceWidth: number
  sourceHeight: number
  sourceDuration: number
  sourceSize: number
  trimDuration: number
  quality: number
  maxWidth: number
  maxHeight: number
  fps: number
  audio: VideoAudioOption
}

export type VideoEstimate = {
  bytes: number
  savingPercent: number
}

const gifQualityPoints: ReadonlyArray<{ quality: number } & GifQualityParams> = [
  { quality: 0, colors: 32, lossy: 200 },
  { quality: 40, colors: 64, lossy: 150 },
  { quality: 80, colors: 128, lossy: 80 },
  { quality: 100, colors: 256, lossy: 0 },
]

export const defaultImageQuality = 80
export const lowSavingsThresholdPercent = 15

function interpolate(from: number, to: number, ratio: number) {
  return Math.round(from + (to - from) * ratio)
}

/**
 * 把统一的「质量」换算为 GIF 压缩参数。
 * 分段线性插值：0→(32,200)、40→(64,150)、80→(128,80)、100→(256,0)。
 */
export function qualityToGifParams(quality: number): GifQualityParams {
  const normalized = Number.isFinite(quality)
    ? Math.min(100, Math.max(0, quality))
    : defaultImageQuality
  const first = gifQualityPoints[0]
  const last = gifQualityPoints[gifQualityPoints.length - 1]
  if (!first || !last) return { colors: 128, lossy: 80 }
  if (normalized <= first.quality) return { colors: first.colors, lossy: first.lossy }
  if (normalized >= last.quality) return { colors: last.colors, lossy: last.lossy }

  for (let index = 0; index < gifQualityPoints.length - 1; index += 1) {
    const from = gifQualityPoints[index]
    const to = gifQualityPoints[index + 1]
    if (!from || !to || normalized > to.quality) continue
    const ratio = (normalized - from.quality) / (to.quality - from.quality)
    return {
      colors: interpolate(from.colors, to.colors, ratio),
      lossy: interpolate(from.lossy, to.lossy, ratio),
    }
  }
  return { colors: last.colors, lossy: last.lossy }
}

/** 把秒数格式化为 mm:ss（超过一小时显示 h:mm:ss）。 */
export function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
  const total = Math.floor(safe)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const remaining = total % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`
  }
  return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`
}

/**
 * 解析时间输入：支持 mm:ss、h:mm:ss，也兼容直接输入秒数。
 * 空字符串或格式不合法返回 null。
 */
export function parseTimeInput(value: string): number | null {
  const text = value.trim()
  if (!text) return null
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    const seconds = Number(text)
    return Number.isFinite(seconds) ? seconds : null
  }
  const parts = text.split(':')
  if (parts.length < 2 || parts.length > 3) return null
  if (parts.some((part) => !/^\d+$/.test(part))) return null
  const numbers = parts.map(Number)
  if (numbers.some((part) => !Number.isFinite(part))) return null
  if (numbers.length === 2) {
    const [minutes, seconds] = numbers
    if (seconds == null || minutes == null || seconds >= 60) return null
    return minutes * 60 + seconds
  }
  const [hours, minutes, seconds] = numbers
  if (hours == null || minutes == null || seconds == null) return null
  if (minutes >= 60 || seconds >= 60) return null
  return hours * 3600 + minutes * 60 + seconds
}

/** 中文时长，例如「2 分 14 秒」。 */
export function formatDurationChinese(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '未知时长'
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const remaining = total % 60
  if (hours > 0) return `${hours} 小时 ${minutes} 分 ${remaining} 秒`
  if (minutes > 0) return `${minutes} 分 ${remaining} 秒`
  return `${remaining} 秒`
}

/** 裁剪保留时长，始终显示「X 分 X 秒」。 */
export function formatKeepDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0 分 0 秒'
  const total = Math.round(seconds)
  const minutes = Math.floor(total / 60)
  const remaining = total % 60
  return `${minutes} 分 ${remaining} 秒`
}

const videoBppPoints: ReadonlyArray<{ crf: number; bpp: number }> = [
  { crf: 18, bpp: 0.1 },
  { crf: 23, bpp: 0.045 },
  { crf: 28, bpp: 0.022 },
  { crf: 33, bpp: 0.011 },
  { crf: 40, bpp: 0.005 },
]

function videoBitsPerPixel(quality: number) {
  const normalized = Number.isFinite(quality) ? Math.min(100, Math.max(1, quality)) : 70
  const crf = 18 + (100 - normalized) * 0.22
  const first = videoBppPoints[0]
  const last = videoBppPoints[videoBppPoints.length - 1]
  if (!first || !last) return 0.037
  if (crf <= first.crf) return first.bpp
  if (crf >= last.crf) return last.bpp
  for (let index = 0; index < videoBppPoints.length - 1; index += 1) {
    const from = videoBppPoints[index]
    const to = videoBppPoints[index + 1]
    if (!from || !to || crf > to.crf) continue
    const ratio = (crf - from.crf) / (to.crf - from.crf)
    return from.bpp + (to.bpp - from.bpp) * ratio
  }
  return last.bpp
}

/**
 * 按原文件平均码率、目标分辨率、质量（CRF）、帧率与音频码率粗略估算输出体积。
 * 元数据不完整、目标码率并不低于原码率或估算节省不足 5% 时返回 null，避免给出误导数字。
 */
export function estimateVideoOutput(input: VideoEstimateInput): VideoEstimate | null {
  const {
    sourceWidth,
    sourceHeight,
    sourceDuration,
    sourceSize,
    trimDuration,
    quality,
    maxWidth,
    maxHeight,
    fps,
    audio,
  } = input
  if (![sourceWidth, sourceHeight, sourceDuration, sourceSize, trimDuration, quality, maxWidth, maxHeight, fps]
    .every(Number.isFinite)) {
    return null
  }
  if (sourceWidth <= 0 || sourceHeight <= 0 || sourceDuration <= 0 || sourceSize <= 0 || trimDuration <= 0) {
    return null
  }
  const duration = Math.min(trimDuration, sourceDuration)
  if (duration <= 0) return null

  const scale = Math.min(
    1,
    maxWidth > 0 ? maxWidth / sourceWidth : 1,
    maxHeight > 0 ? maxHeight / sourceHeight : 1,
  )
  const outputWidth = Math.max(1, Math.min(sourceWidth, Math.round((sourceWidth * scale) / 2) * 2))
  const outputHeight = Math.max(1, Math.min(sourceHeight, Math.round((sourceHeight * scale) / 2) * 2))
  const effectiveFps = fps > 0 ? Math.min(60, Math.max(1, fps)) : 30
  const videoBitsPerSecond = outputWidth * outputHeight * effectiveFps * videoBitsPerPixel(quality)
  const audioBitsPerSecond = audio === 'mute' ? 0 : audio === 'high' ? 192_000 : 128_000
  const targetBitsPerSecond = videoBitsPerSecond + audioBitsPerSecond
  const sourceBitsPerSecond = (sourceSize * 8) / sourceDuration
  if (targetBitsPerSecond >= sourceBitsPerSecond * 0.95) return null

  const bytes = Math.round((targetBitsPerSecond * duration) / 8)
  const sourceSegmentBytes = sourceSize * (duration / sourceDuration)
  if (bytes <= 0 || sourceSegmentBytes <= 0) return null
  const saving = (1 - bytes / sourceSegmentBytes) * 100
  if (saving < 5) return null
  return { bytes, savingPercent: Math.round(saving) }
}
