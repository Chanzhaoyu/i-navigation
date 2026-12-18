export type GifQualityParams = {
  colors: number
  lossy: number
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
