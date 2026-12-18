import { useQuery } from '@tanstack/react-query'
import { zip } from 'fflate'
import {
  CircleAlert,
  CircleHelp,
  Download,
  Image as ImageIcon,
  LoaderCircle,
  Pause,
  Play,
  RefreshCw,
  Scissors,
  ShieldCheck,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react'
import { nanoid } from 'nanoid'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import Cropper, { type Area } from 'react-easy-crop'
import { cn } from 'cn'
import { toast } from 'sonner'

import { AdvancedSettings } from '@/components/media-compress/advanced-settings'
import { PanelActions } from '@/components/media-compress/panel-actions'
import { ParameterPanel } from '@/components/media-compress/parameter-panel'
import { PresetPicker } from '@/components/media-compress/preset-picker'
import { QualityControl } from '@/components/media-compress/quality-control'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import {
  Field,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { api, getToken } from '@/lib/api'
import {
  defaultImageQuality,
  estimateVideoOutput,
  formatClock,
  formatDurationChinese,
  formatKeepDuration,
  lowSavingsThresholdPercent,
  parseTimeInput,
  qualityToGifParams,
} from '@/lib/media-compress'
import { queryKeys } from '@/lib/query'

type Mode = 'image' | 'video'
type ImageFormat = 'auto' | 'webp' | 'jpeg' | 'png'
type ResolvedImageFormat = 'webp' | 'jpeg' | 'png'
type ImageSizeMode = 'original' | '1920' | '1280' | '800' | '512' | 'custom'
type VideoFormat = 'mp4' | 'webm'
type VideoAudio = 'compressed' | 'high' | 'mute'
type ImageStatus = 'ready' | 'compressing' | 'done' | 'error'
type VideoStage = 'idle' | 'uploading' | 'processing'

type ImageOptions = {
  quality: number
  maxWidth: number
  maxHeight: number
  format: ImageFormat
}

type CompressedImage = {
  blob: Blob
  url: string
  width: number
  height: number
  sourceWidth: number
  sourceHeight: number
  size: number
  filename: string
  kind: 'image' | 'gif'
  skipped?: boolean
}

type ImageEntry = {
  id: string
  file: File
  sourceUrl: string
  status: ImageStatus
  crop?: CropArea
  result?: CompressedImage
  error?: string
  paramsSignature?: string
}

type CropArea = {
  x: number
  y: number
  width: number
  height: number
}

type VideoMeta = {
  width: number
  height: number
  duration: number
}

type VideoResult = {
  blob: Blob
  url: string
  size: number
  filename: string
  width: number
  height: number
  duration: number
  format: VideoFormat
  audio: VideoAudio
  paramsSignature?: string
}

const maxImages = 20
const maxImageSize = 30 << 20
const maxVideoSize = 500 << 20

const imagePresets = [
  { id: 'wechat', label: '微信图', description: '长边 1280，质量 75', quality: 75, maxWidth: 1280, maxHeight: 1280, format: 'webp' as const },
  { id: 'web', label: '网页图片', description: '长边 1920，质量 82', quality: 82, maxWidth: 1920, maxHeight: 1920, format: 'webp' as const },
  { id: 'avatar', label: '头像', description: '长边 512，质量 88', quality: 88, maxWidth: 512, maxHeight: 512, format: 'webp' as const },
  { id: 'quality', label: '高质量', description: '保持原尺寸，质量 94', quality: 94, maxWidth: 0, maxHeight: 0, format: 'webp' as const },
] as const

const imageQualityTiers = [
  { id: 'small', label: '体积优先', value: 40 },
  { id: 'balanced', label: '均衡', value: 80 },
  { id: 'high', label: '质量优先', value: 100 },
] as const

const videoPresets = [
  { id: 'wechat', label: '微信传输', description: '长边 1280，30 fps，适合微信发送', quality: 62, width: 1280, height: 1280, fps: 30, format: 'mp4' as const, audio: 'compressed' as const },
  { id: 'web', label: '网页播放', description: '1080p，30 fps，网页播放', quality: 78, width: 1920, height: 1080, fps: 30, format: 'mp4' as const, audio: 'compressed' as const },
  { id: 'space', label: '体积优先', description: '720p，24 fps，更小体积', quality: 42, width: 1280, height: 720, fps: 24, format: 'mp4' as const, audio: 'compressed' as const },
  { id: 'quality', label: '高质量', description: '保持原尺寸，原始帧率，高音质', quality: 90, width: 0, height: 0, fps: 0, format: 'mp4' as const, audio: 'high' as const },
] as const

const imageSizePresets = [1920, 1280, 800, 512] as const
const videoSizePresets = [
  { id: '1080p', label: '1080p', width: 1920, height: 1080 },
  { id: '720p', label: '720p', width: 1280, height: 720 },
  { id: '480p', label: '480p', width: 854, height: 480 },
] as const
const videoFpsOptions = [60, 30, 24, 15] as const
const cropAspects = [
  { label: '1:1', value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:2', value: 3 / 2 },
  { label: '16:9', value: 16 / 9 },
] as const

const imageFormatInfo: Record<ResolvedImageFormat, { mime: string; extension: string }> = {
  webp: { mime: 'image/webp', extension: 'webp' },
  jpeg: { mime: 'image/jpeg', extension: 'jpg' },
  png: { mime: 'image/png', extension: 'png' },
}

function imageSizeModeFor(maxWidth: number, maxHeight: number): ImageSizeMode {
  if (maxWidth === 0 && maxHeight === 0) return 'original'
  if (maxWidth === maxHeight && imageSizePresets.some((size) => size === maxWidth)) {
    return String(maxWidth) as ImageSizeMode
  }
  return 'custom'
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  const formatValue = (value: number) => String(Number(value.toFixed(1)))
  if (bytes < 1024 * 1024) return `${formatValue(bytes / 1024)} KB`
  return `${formatValue(bytes / (1024 * 1024))} MB`
}

function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '未知'
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const remaining = total % 60
  if (hours) return `${hours}:${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`
  return `${minutes}:${String(remaining).padStart(2, '0')}`
}

function savingPercent(original: number, compressed: number) {
  if (original <= 0) return 0
  return Math.round((1 - compressed / original) * 100)
}

type SavingsHint = {
  text: string
  tone: 'warning' | 'muted'
}

function savingsHint(entry: ImageEntry): SavingsHint | null {
  if (entry.status !== 'done' || !entry.result) return null
  const original = entry.file.size
  const compressed = entry.result.size
  if (entry.result.skipped || compressed >= original) {
    return { text: '已接近最小，无需再压缩', tone: 'muted' }
  }
  const saving = original > 0 ? (1 - compressed / original) * 100 : 0
  if (saving <= 0) return { text: '已接近最小，无需再压缩', tone: 'muted' }
  if (saving < lowSavingsThresholdPercent) {
    return { text: '节省较少，可降低质量后重新压缩', tone: 'warning' }
  }
  return null
}

function savingBadgeClass(original: number, compressed: number) {
  const percent = savingPercent(original, compressed)
  if (percent < 0) return 'border-destructive/30 bg-destructive/10 text-destructive'
  if (percent < lowSavingsThresholdPercent) return 'border-warning/35 bg-warning/12 text-warning'
  return 'border-success/25 bg-success/12 text-success'
}

function sizeChangeLabel(original: number, compressed: number) {
  const percent = savingPercent(original, compressed)
  return percent >= 0 ? `节省 ${percent}%` : `增加 ${Math.abs(percent)}%`
}

function outputBase(name: string) {
  return name.replace(/\.[^.]+$/, '') || 'media'
}

function triggerDownload(url: string, filename: string) {
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
}

function outputDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxWidth: number,
  maxHeight: number,
) {
  if (sourceWidth <= 0 || sourceHeight <= 0) return { width: 0, height: 0 }
  const scale = Math.min(
    1,
    maxWidth > 0 ? maxWidth / sourceWidth : 1,
    maxHeight > 0 ? maxHeight / sourceHeight : 1,
  )
  return {
    width: Math.max(1, Math.min(sourceWidth, Math.round((sourceWidth * scale) / 2) * 2)),
    height: Math.max(1, Math.min(sourceHeight, Math.round((sourceHeight * scale) / 2) * 2)),
  }
}

function dimensionFromInput(value: string) {
  const number = Math.round(Number(value))
  if (!Number.isFinite(number) || number <= 0) return 0
  return Math.min(7680, number)
}

function clampDimension(value: number, minimum: number) {
  if (value <= 0) return 0
  return Math.min(7680, Math.max(minimum, value))
}

function fileKey(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`
}

function isGifFile(file: File) {
  if (file.type) return file.type.toLowerCase() === 'image/gif'
  return /\.gif$/i.test(file.name)
}

function isImageFile(file: File) {
  return file.type.startsWith('image/') || isGifFile(file) || /\.(jpe?g|png|webp|avif)$/i.test(file.name)
}

function isVideoFile(file: File) {
  return file.type.startsWith('video/') || /\.(mp4|m4v|mov|webm|mkv|avi)$/i.test(file.name)
}

function encodeCanvas(canvas: HTMLCanvasElement, format: ResolvedImageFormat, quality: number) {
  const info = imageFormatInfo[format]
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('图片编码失败'))
      },
      info.mime,
      format === 'png' ? undefined : Math.min(1, Math.max(0.01, quality / 100)),
    )
  })
}

function canvasHasTransparency(context: CanvasRenderingContext2D, width: number, height: number) {
  try {
    const data = context.getImageData(0, 0, width, height).data
    for (let index = 3; index < data.length; index += 4) {
      if (data[index] !== 255) return true
    }
    return false
  } catch {
    return true
  }
}

async function compressImage(file: File, options: ImageOptions, crop?: CropArea): Promise<CompressedImage> {
  const originalBitmap = await createImageBitmap(file)
  let bitmap = originalBitmap
  if (crop) {
    try {
      const x = Math.max(0, Math.min(originalBitmap.width - 1, Math.round(crop.x)))
      const y = Math.max(0, Math.min(originalBitmap.height - 1, Math.round(crop.y)))
      const width = Math.max(1, Math.min(originalBitmap.width - x, Math.round(crop.width)))
      const height = Math.max(1, Math.min(originalBitmap.height - y, Math.round(crop.height)))
      bitmap = await createImageBitmap(originalBitmap, x, y, width, height)
    } finally {
      originalBitmap.close()
    }
  }
  const sourceWidth = bitmap.width
  const sourceHeight = bitmap.height
  const dimensions = outputDimensions(sourceWidth, sourceHeight, options.maxWidth, options.maxHeight)
  const canvas = document.createElement('canvas')
  canvas.width = dimensions.width
  canvas.height = dimensions.height
  const context = canvas.getContext('2d')
  if (!context) {
    bitmap.close()
    throw new Error('浏览器不支持 Canvas 压缩')
  }
  const requestedFormat: ResolvedImageFormat = options.format === 'auto' ? 'webp' : options.format
  if (requestedFormat === 'jpeg') {
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, dimensions.width, dimensions.height)
  }
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.drawImage(bitmap, 0, 0, dimensions.width, dimensions.height)
  bitmap.close()

  let actualFormat = requestedFormat
  let blob = await encodeCanvas(canvas, requestedFormat, options.quality)
  // 部分 Safari 不支持 WebP 编码时会悄悄回退成 PNG，这里显式兜底：
  // 有透明通道用 PNG，否则用 JPEG。
  if (requestedFormat === 'webp' && blob.type !== 'image/webp') {
    if (canvasHasTransparency(context, dimensions.width, dimensions.height)) {
      actualFormat = 'png'
      blob = await encodeCanvas(canvas, 'png', options.quality)
    } else {
      actualFormat = 'jpeg'
      context.save()
      context.globalCompositeOperation = 'destination-over'
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, dimensions.width, dimensions.height)
      context.restore()
      blob = await encodeCanvas(canvas, 'jpeg', options.quality)
    }
  }
  const format = imageFormatInfo[actualFormat]
  return {
    blob,
    url: URL.createObjectURL(blob),
    width: dimensions.width,
    height: dimensions.height,
    sourceWidth,
    sourceHeight,
    size: blob.size,
    filename: `${outputBase(file.name)}.${format.extension}`,
    kind: 'image',
  }
}

function uniqueArchiveName(files: Record<string, Uint8Array>, filename: string) {
  if (!files[filename]) return filename
  const dot = filename.lastIndexOf('.')
  const base = dot > 0 ? filename.slice(0, dot) : filename
  const extension = dot > 0 ? filename.slice(dot) : ''
  let index = 1
  while (files[`${base} (${index})${extension}`]) index += 1
  return `${base} (${index})${extension}`
}

async function downloadImageArchive(entries: ImageEntry[]) {
  const files: Record<string, Uint8Array> = {}
  for (const entry of entries) {
    if (!entry.result) continue
    const filename = uniqueArchiveName(files, entry.result.filename)
    files[filename] = new Uint8Array(await entry.result.blob.arrayBuffer())
  }
  if (Object.keys(files).length === 0) throw new Error('没有可下载的图片')
  const archive = await new Promise<Uint8Array>((resolve, reject) => {
    zip(files, { level: 0 }, (error, data) => error ? reject(error) : resolve(data))
  })
  const buffer = archive.buffer.slice(archive.byteOffset, archive.byteOffset + archive.byteLength) as ArrayBuffer
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/zip' }))
  triggerDownload(url, 'images.zip')
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

function readVideoMeta(url: string) {
  return new Promise<VideoMeta>((resolve, reject) => {
    const element = document.createElement('video')
    element.preload = 'metadata'
    element.muted = true
    const cleanup = () => {
      element.onloadedmetadata = null
      element.onerror = null
      element.removeAttribute('src')
      element.load()
    }
    element.onloadedmetadata = () => {
      const meta = {
        width: element.videoWidth,
        height: element.videoHeight,
        duration: Number.isFinite(element.duration) ? element.duration : 0,
      }
      cleanup()
      resolve(meta)
    }
    element.onerror = () => {
      cleanup()
      reject(new Error('无法读取视频信息'))
    }
    element.src = url
  })
}

export function MediaCompressTool() {
  const [mode, setMode] = useState<Mode>('image')
  const [dragging, setDragging] = useState(false)

  const [imageQuality, setImageQuality] = useState(defaultImageQuality)
  const [imageSizeMode, setImageSizeMode] = useState<ImageSizeMode>('original')
  const [imageMaxWidth, setImageMaxWidth] = useState(0)
  const [imageMaxHeight, setImageMaxHeight] = useState(0)
  const [imageFormat, setImageFormat] = useState<ImageFormat>('auto')
  const [gifCustom, setGifCustom] = useState(false)
  const [gifColors, setGifColors] = useState(qualityToGifParams(defaultImageQuality).colors)
  const [gifLossy, setGifLossy] = useState(qualityToGifParams(defaultImageQuality).lossy)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [images, setImages] = useState<ImageEntry[]>([])
  const [imageBusy, setImageBusy] = useState(false)
  const [imageZipBusy, setImageZipBusy] = useState(false)
  const [previewImageId, setPreviewImageId] = useState<string | null>(null)
  const [previewOriginalSize, setPreviewOriginalSize] = useState<{ width: number; height: number } | null>(null)
  const [previewResultSize, setPreviewResultSize] = useState<{ width: number; height: number } | null>(null)
  const [cropImageId, setCropImageId] = useState<string | null>(null)
  const [cropPosition, setCropPosition] = useState({ x: 0, y: 0 })
  const [cropZoom, setCropZoom] = useState(1)
  const [cropAspect, setCropAspect] = useState(1)
  const [cropPixels, setCropPixels] = useState<Area | null>(null)

  const [videoFile, setVideoFile] = useState<File | null>(null)
  const [videoSourceUrl, setVideoSourceUrl] = useState('')
  const [videoMeta, setVideoMeta] = useState<VideoMeta | null>(null)
  const [videoQuality, setVideoQuality] = useState(70)
  const [videoWidth, setVideoWidth] = useState(0)
  const [videoHeight, setVideoHeight] = useState(0)
  const [videoFps, setVideoFps] = useState(0)
  const [videoFormat, setVideoFormat] = useState<VideoFormat>('mp4')
  const [videoAudio, setVideoAudio] = useState<VideoAudio>('compressed')
  const [videoSizeCustom, setVideoSizeCustom] = useState(false)
  const [videoAdvancedOpen, setVideoAdvancedOpen] = useState(false)
  const [videoPlaying, setVideoPlaying] = useState(false)
  const [videoCurrentTime, setVideoCurrentTime] = useState(0)
  const [trimStart, setTrimStart] = useState('')
  const [trimEnd, setTrimEnd] = useState('')
  const [videoBusy, setVideoBusy] = useState(false)
  const [videoStage, setVideoStage] = useState<VideoStage>('idle')
  const [videoUploadProgress, setVideoUploadProgress] = useState(0)
  const [videoResult, setVideoResult] = useState<VideoResult | null>(null)
  const [videoError, setVideoError] = useState('')

  const imageInputRef = useRef<HTMLInputElement>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const videoElementRef = useRef<HTMLVideoElement>(null)
  const imagesRef = useRef<ImageEntry[]>([])
  const addImagesRef = useRef<(files: File[]) => void>(() => {})
  const videoResultRef = useRef<VideoResult | null>(null)
  const videoSourceUrlRef = useRef('')
  const videoAbortRef = useRef<AbortController | null>(null)
  const videoSelectionRef = useRef(0)

  const loggedIn = Boolean(getToken())
  const status = useQuery({
    queryKey: queryKeys.compressStatus,
    queryFn: api.compressStatus,
    enabled: loggedIn,
    staleTime: 60_000,
  })
  const videoFormatAvailable = videoFormat === 'mp4'
    ? status.data?.encoders?.h264 !== false
    : status.data?.encoders?.vp9 !== false
  const videoUnavailable = !loggedIn || status.data?.video !== true || !videoFormatAvailable
  const maxVideoBytes = status.data?.maxUploadBytes || maxVideoSize
  const maxGifBytes = status.data?.maxGifUploadBytes || maxImageSize
  const imageLimitText = maxGifBytes === maxImageSize
    ? `最多 ${maxImages} 张 · 单张 ${formatBytes(maxImageSize)}`
    : `最多 ${maxImages} 张 · 单张 ${formatBytes(maxImageSize)} · GIF ${formatBytes(maxGifBytes)}`
  const imageFormatList = 'JPEG · PNG · WebP · AVIF · GIF'
  const hasGif = images.some((entry) => isGifFile(entry.file))
  const gifCount = images.filter((entry) => isGifFile(entry.file)).length
  const derivedGifParams = qualityToGifParams(imageQuality)
  const effectiveGifParams = gifCustom
    ? { colors: gifColors, lossy: gifLossy }
    : derivedGifParams

  useEffect(() => {
    imagesRef.current = images
  }, [images])

  useEffect(() => {
    videoResultRef.current = videoResult
  }, [videoResult])

  useEffect(() => {
    videoSourceUrlRef.current = videoSourceUrl
  }, [videoSourceUrl])

  useEffect(() => {
    setVideoPlaying(false)
    setVideoCurrentTime(0)
  }, [videoSourceUrl])

  useEffect(() => {
    if (mode !== 'video') {
      setVideoPlaying(false)
      setVideoCurrentTime(0)
    }
  }, [mode])

  useEffect(() => {
    if (mode !== 'image') return
    function onPaste(event: globalThis.ClipboardEvent) {
      const files = Array.from(event.clipboardData?.items ?? [])
        .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
        .map((item) => item.getAsFile())
        .filter((file): file is File => file != null)
      if (!files.length) return
      event.preventDefault()
      addImagesRef.current(files)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [mode])

  useEffect(() => () => {
    for (const entry of imagesRef.current) {
      URL.revokeObjectURL(entry.sourceUrl)
      if (entry.result) URL.revokeObjectURL(entry.result.url)
    }
    if (videoResultRef.current) URL.revokeObjectURL(videoResultRef.current.url)
    if (videoSourceUrlRef.current) URL.revokeObjectURL(videoSourceUrlRef.current)
    videoAbortRef.current?.abort()
  }, [])

  function imageOptions(): ImageOptions {
    return {
      quality: imageQuality,
      maxWidth: imageMaxWidth,
      maxHeight: imageMaxHeight,
      format: imageFormat,
    }
  }

  function imageParamsSignature(options: ImageOptions) {
    return JSON.stringify({
      quality: options.quality,
      maxWidth: options.maxWidth,
      maxHeight: options.maxHeight,
      format: options.format,
      sizeMode: imageSizeMode,
      gifColors: effectiveGifParams.colors,
      gifLossy: effectiveGifParams.lossy,
    })
  }

  function resetImageDefaults() {
    setImageQuality(defaultImageQuality)
    setImageSizeMode('original')
    setImageMaxWidth(0)
    setImageMaxHeight(0)
    setImageFormat('auto')
    setGifCustom(false)
    setGifColors(qualityToGifParams(defaultImageQuality).colors)
    setGifLossy(qualityToGifParams(defaultImageQuality).lossy)
  }

  function resetGifCustom() {
    setGifCustom(false)
    setGifColors(derivedGifParams.colors)
    setGifLossy(derivedGifParams.lossy)
  }

  function applyImagePreset(preset: (typeof imagePresets)[number]) {
    const gifParams = qualityToGifParams(preset.quality)
    setImageQuality(preset.quality)
    setImageSizeMode(imageSizeModeFor(preset.maxWidth, preset.maxHeight))
    setImageMaxWidth(preset.maxWidth)
    setImageMaxHeight(preset.maxHeight)
    setImageFormat(preset.format)
    setGifCustom(false)
    setGifColors(gifParams.colors)
    setGifLossy(gifParams.lossy)
  }

  function videoParamsSignature(start: number, duration: number) {
    return JSON.stringify({
      quality: videoQuality,
      width: videoWidth,
      height: videoHeight,
      fps: videoFps,
      format: videoFormat,
      audio: videoAudio,
      start,
      duration,
    })
  }

  function resetVideoDefaults() {
    setVideoQuality(70)
    setVideoWidth(0)
    setVideoHeight(0)
    setVideoFps(0)
    setVideoFormat('mp4')
    setVideoAudio('compressed')
    setVideoSizeCustom(false)
    if (videoMeta && videoMeta.duration > 0) {
      setTrimStart(formatClock(0))
      setTrimEnd(formatClock(videoMeta.duration))
    } else {
      setTrimStart('')
      setTrimEnd('')
    }
  }

  function applyVideoPreset(preset: (typeof videoPresets)[number]) {
    setVideoQuality(preset.quality)
    setVideoWidth(preset.width)
    setVideoHeight(preset.height)
    setVideoFps(preset.fps)
    setVideoFormat(preset.format)
    setVideoAudio(preset.audio)
    setVideoSizeCustom(false)
  }

  function handleVideoSizeChange(value: string) {
    if (value === 'original') {
      setVideoSizeCustom(false)
      setVideoWidth(0)
      setVideoHeight(0)
      return
    }
    if (value === 'custom') {
      setVideoSizeCustom(true)
      setVideoAdvancedOpen(true)
      return
    }
    const preset = videoSizePresets.find((item) => item.id === value)
    if (!preset) return
    setVideoSizeCustom(false)
    setVideoWidth(preset.width)
    setVideoHeight(preset.height)
  }

  function resetTrimRange() {
    if (!videoMeta || videoMeta.duration <= 0) return
    setTrimStart(formatClock(0))
    setTrimEnd(formatClock(videoMeta.duration))
  }

  function toggleVideoPlayback() {
    const element = videoElementRef.current
    if (!element) return
    if (element.paused) {
      void element.play().catch(() => toast.error('浏览器无法播放该视频'))
    } else {
      element.pause()
    }
  }

  async function compressEntries(entries: ImageEntry[], options = imageOptions()) {
    if (!entries.length || imageBusy) return
    const signature = imageParamsSignature(options)
    setImageBusy(true)
    setImages((current) => current.map((entry) => (
      entries.some((item) => item.id === entry.id)
        ? { ...entry, status: 'compressing', error: undefined }
        : entry
    )))
    try {
      for (const entry of entries) {
        try {
          let result: CompressedImage
          if (isGifFile(entry.file)) {
            if (!loggedIn) throw new Error('GIF 压缩需要登录后使用')
            if (status.data?.gif === false) {
              throw new Error(status.data.gifMessage || '服务器未安装 gifsicle，无法压缩 GIF')
            }
            const response = await api.compressGif({
              file: entry.file,
              colors: effectiveGifParams.colors,
              lossy: effectiveGifParams.lossy,
              width: options.maxWidth,
              height: options.maxHeight,
            })
            const size = response.compressedSize || response.blob.size
            const filename = response.filename || `${outputBase(entry.file.name)}.gif`
            result = {
              blob: response.blob,
              url: URL.createObjectURL(response.blob),
              width: 0,
              height: 0,
              sourceWidth: 0,
              sourceHeight: 0,
              size,
              filename: filename.toLowerCase().endsWith('.gif') ? filename : `${filename}.gif`,
              kind: 'gif',
              skipped: response.skipped,
            }
          } else {
            result = await compressImage(entry.file, options, entry.crop)
          }
          setImages((current) => current.map((item) => {
            if (item.id !== entry.id) return item
            if (item.result) URL.revokeObjectURL(item.result.url)
            return { ...item, status: 'done', result, error: undefined, paramsSignature: signature }
          }))
        } catch (error) {
          setImages((current) => current.map((item) => (
            item.id === entry.id
              ? { ...item, status: 'error', error: error instanceof Error ? error.message : '压缩失败' }
              : item
          )))
        }
      }
    } finally {
      setImageBusy(false)
    }
  }

  function addImages(files: File[]) {
    if (imageBusy) {
      toast.info('请等待当前图片处理完成')
      return
    }
    const supported = files.filter(isImageFile)
    if (supported.length < files.length) toast.warning('已忽略不是图片的文件')

    const validSize = supported.filter((file) => {
      const limit = isGifFile(file) ? maxGifBytes : maxImageSize
      if (file.size <= limit) return true
      toast.error(`${file.name} 超过 ${formatBytes(limit)}`)
      return false
    })
    const existing = new Set(images.map((entry) => fileKey(entry.file)))
    const unique = validSize.filter((file) => {
      if (!existing.has(fileKey(file))) return true
      toast.info(`${file.name} 已在列表中`)
      return false
    })
    const capacity = Math.max(0, maxImages - images.length)
    if (capacity === 0) {
      toast.warning(`一次最多处理 ${maxImages} 张图片`)
      return
    }
    const accepted = unique.slice(0, capacity)
    if (!accepted.length) return
    if (unique.length > accepted.length) toast.warning(`一次最多处理 ${maxImages} 张图片`)

    const entries: ImageEntry[] = accepted.map((file) => ({
      id: nanoid(),
      file,
      sourceUrl: URL.createObjectURL(file),
      status: 'ready',
    }))
    setImages((current) => [...current, ...entries])
    void compressEntries(entries)
  }

  useEffect(() => {
    addImagesRef.current = addImages
  })

  function clearImages() {
    for (const entry of images) {
      URL.revokeObjectURL(entry.sourceUrl)
      if (entry.result) URL.revokeObjectURL(entry.result.url)
    }
    setImages([])
    setPreviewImageId(null)
    setCropImageId(null)
  }

  function removeImage(id: string) {
    const entry = images.find((item) => item.id === id)
    if (entry) {
      URL.revokeObjectURL(entry.sourceUrl)
      if (entry.result) URL.revokeObjectURL(entry.result.url)
    }
    setImages((current) => current.filter((item) => item.id !== id))
    if (previewImageId === id) setPreviewImageId(null)
    if (cropImageId === id) setCropImageId(null)
  }

  function handleImageDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault()
    setDragging(false)
    addImages(Array.from(event.dataTransfer.files))
  }

  async function downloadAllImages() {
    setImageZipBusy(true)
    try {
      await downloadImageArchive(images)
      toast.success('图片压缩包已生成')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '打包失败')
    } finally {
      setImageZipBusy(false)
    }
  }

  function openImagePreview(id: string) {
    setPreviewOriginalSize(null)
    setPreviewResultSize(null)
    setPreviewImageId(id)
  }

  function openImageCrop(id: string) {
    const entry = images.find((item) => item.id === id)
    if (entry && isGifFile(entry.file)) return
    setPreviewImageId(null)
    setPreviewOriginalSize(null)
    setPreviewResultSize(null)
    setCropPosition({ x: 0, y: 0 })
    setCropZoom(1)
    setCropAspect(1)
    setCropPixels(null)
    setCropImageId(id)
  }

  function applyImageCrop(crop?: CropArea) {
    if (!cropImageId || imageBusy) return
    const entry = images.find((item) => item.id === cropImageId)
    if (!entry) return
    const updated = { ...entry, crop }
    setImages((current) => current.map((item) => item.id === entry.id ? updated : item))
    setCropImageId(null)
    void compressEntries([updated])
  }

  function chooseVideo(file: File | null) {
    if (!file) return
    if (videoBusy) {
      toast.info('请先取消当前视频压缩')
      return
    }
    if (!isVideoFile(file)) {
      toast.error('请选择视频文件')
      return
    }
    if (file.size > maxVideoBytes) {
      toast.error(`视频不能超过 ${formatBytes(maxVideoBytes)}`)
      return
    }

    const selection = ++videoSelectionRef.current
    if (videoResult) URL.revokeObjectURL(videoResult.url)
    if (videoSourceUrl) URL.revokeObjectURL(videoSourceUrl)
    const url = URL.createObjectURL(file)
    videoSourceUrlRef.current = url
    setVideoResult(null)
    setVideoSourceUrl(url)
    setVideoFile(file)
    setVideoMeta(null)
    setVideoError('')
    setTrimStart('')
    setTrimEnd('')
    void readVideoMeta(url)
      .then((meta) => {
        if (videoSelectionRef.current !== selection) return
        setVideoMeta(meta)
        if (meta.duration > 0) {
          setTrimStart(formatClock(0))
          setTrimEnd(formatClock(meta.duration))
        }
      })
      .catch(() => {
        if (videoSelectionRef.current === selection) toast.warning('无法读取视频信息，裁剪暂不可用')
      })
  }

  function clearVideo() {
    videoSelectionRef.current += 1
    videoAbortRef.current?.abort()
    if (videoResult) URL.revokeObjectURL(videoResult.url)
    if (videoSourceUrl) URL.revokeObjectURL(videoSourceUrl)
    setVideoFile(null)
    setVideoSourceUrl('')
    setVideoMeta(null)
    setVideoResult(null)
    setVideoError('')
    setVideoBusy(false)
    setVideoStage('idle')
    setVideoUploadProgress(0)
    setVideoPlaying(false)
    setVideoCurrentTime(0)
    setTrimStart('')
    setTrimEnd('')
  }

  function cancelVideo() {
    videoAbortRef.current?.abort()
    toast.info('已取消视频压缩')
  }

  async function compressVideo() {
    if (!videoFile || videoUnavailable || videoBusy) return
    const sourceDuration = videoMeta?.duration ?? 0
    const parsedStart = parseTimeInput(trimStart)
    const parsedEnd = parseTimeInput(trimEnd)
    if ((trimStart.trim() && parsedStart === null) || (trimEnd.trim() && parsedEnd === null)) {
      setVideoError('时间格式不正确，请使用 分:秒，例如 00:18')
      return
    }
    const start = parsedStart ?? 0
    const end = parsedEnd ?? sourceDuration
    if (sourceDuration > 0 && end <= start) {
      setVideoError('结束时间必须晚于开始时间')
      return
    }
    if (sourceDuration > 0 && start >= sourceDuration) {
      setVideoError('开始时间不能超过视频时长')
      return
    }
    if (sourceDuration > 0 && end > sourceDuration + 0.05) {
      setVideoError('结束时间不能超过视频时长')
      return
    }
    if (videoDimensionInvalid) {
      setVideoError('宽度和高度需要留空，或填写 64–7680 之间的值')
      return
    }
    const duration = end > start ? end - start : 0
    const signature = videoParamsSignature(start, duration)
    const controller = new AbortController()
    videoAbortRef.current = controller
    setVideoBusy(true)
    setVideoStage('uploading')
    setVideoUploadProgress(0)
    setVideoError('')

    try {
      const response = await api.compressVideo({
        file: videoFile,
        quality: videoQuality,
        width: videoWidth,
        height: videoHeight,
        fps: videoFps,
        format: videoFormat,
        audio: videoAudio,
        start,
        duration,
      }, controller.signal, (percent) => {
        setVideoUploadProgress(percent)
        if (percent >= 100) setVideoStage('processing')
      })
      if (videoResult) URL.revokeObjectURL(videoResult.url)
      const dimensions = outputDimensions(
        videoMeta?.width ?? 0,
        videoMeta?.height ?? 0,
        videoWidth,
        videoHeight,
      )
      const extension = videoFormat === 'webm' ? 'webm' : 'mp4'
      setVideoResult({
        blob: response.blob,
        url: URL.createObjectURL(response.blob),
        size: response.compressedSize || response.blob.size,
        filename: response.filename || `${outputBase(videoFile.name)}.${extension}`,
        width: dimensions.width,
        height: dimensions.height,
        duration: duration > 0 ? duration : sourceDuration,
        format: videoFormat,
        audio: videoAudio,
        paramsSignature: signature,
      })
      toast.success('视频压缩完成')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        toast.info('已取消视频压缩')
      } else {
        setVideoError(error instanceof Error ? error.message : '视频压缩失败')
      }
    } finally {
      if (videoAbortRef.current === controller) videoAbortRef.current = null
      setVideoBusy(false)
      setVideoStage('idle')
      setVideoUploadProgress(0)
    }
  }

  const settledImages = images.filter((entry) => entry.status === 'done' || entry.status === 'error').length
  const completedImages = images.filter((entry) => entry.status === 'done' && entry.result)
  const totalOriginal = completedImages.reduce((total, entry) => total + entry.file.size, 0)
  const totalCompressed = completedImages.reduce((total, entry) => total + (entry.result?.size ?? 0), 0)
  const imageProgress = images.length ? Math.round((settledImages / images.length) * 100) : 0
  const previewImage = previewImageId ? images.find((entry) => entry.id === previewImageId) : undefined
  const cropImage = cropImageId ? images.find((entry) => entry.id === cropImageId) : undefined
  const previewOriginalDimensions = previewOriginalSize
    ?? (previewImage?.result && previewImage.result.sourceWidth > 0
      ? { width: previewImage.result.sourceWidth, height: previewImage.result.sourceHeight }
      : null)
  const previewOutputDimensions = previewResultSize
    ?? (previewImage?.result && previewImage.result.width > 0
      ? { width: previewImage.result.width, height: previewImage.result.height }
      : null)
  const currentImageSignature = imageParamsSignature(imageOptions())
  const imageDirty = completedImages.length > 0
    && completedImages.some((entry) => entry.paramsSignature !== currentImageSignature)

  const activeImagePresetId = imagePresets.find((preset) => (
    preset.quality === imageQuality
    && preset.maxWidth === imageMaxWidth
    && preset.maxHeight === imageMaxHeight
    && preset.format === imageFormat
    && !gifCustom
  ))?.id
  const activeVideoPresetId = videoPresets.find((preset) => (
    preset.quality === videoQuality
    && preset.width === videoWidth
    && preset.height === videoHeight
    && preset.fps === videoFps
    && preset.format === videoFormat
    && preset.audio === videoAudio
    && !videoSizeCustom
  ))?.id
  const activeCropAspect = cropAspects.find((item) => Math.abs(item.value - cropAspect) < 0.001)?.label ?? ''

  const trimAvailable = Boolean(videoMeta && videoMeta.duration > 0)
  const parsedTrimStart = parseTimeInput(trimStart)
  const parsedTrimEnd = parseTimeInput(trimEnd)
  const trimStartFormatInvalid = Boolean(trimStart.trim() && parsedTrimStart === null)
  const trimEndFormatInvalid = Boolean(trimEnd.trim() && parsedTrimEnd === null)
  const trimStartValue = parsedTrimStart ?? 0
  const trimEndValue = parsedTrimEnd ?? videoMeta?.duration ?? 0
  const trimInvalid = Boolean(
    trimAvailable
    && !trimStartFormatInvalid
    && !trimEndFormatInvalid
    && trimEndValue <= trimStartValue,
  )
  const trimStartInvalid = Boolean(
    trimAvailable
    && !trimStartFormatInvalid
    && trimStartValue >= (videoMeta?.duration ?? 0),
  )
  const trimEndInvalid = Boolean(
    trimAvailable
    && !trimEndFormatInvalid
    && trimEnd.trim() !== ''
    && trimEndValue > (videoMeta?.duration ?? 0) + 0.05,
  )
  const trimError = !trimAvailable
    ? ''
    : trimStartFormatInvalid || trimEndFormatInvalid
      ? '时间格式不正确，请使用 分:秒，例如 00:18'
      : trimInvalid
        ? '结束时间必须晚于开始时间'
        : trimStartInvalid
          ? '开始时间不能超过视频时长'
          : trimEndInvalid
            ? '结束时间不能超过视频时长'
            : ''
  const trimValid = trimAvailable && !trimError
  const trimDuration = trimValid ? Math.max(0, trimEndValue - trimStartValue) : 0
  const trimModified = trimValid
    && (trimStartValue > 0.05 || Math.abs(trimEndValue - (videoMeta?.duration ?? 0)) > 0.05)
  const sliderDuration = videoMeta?.duration ?? 0
  const sliderTrimStart = trimAvailable
    ? Math.min(Math.max(trimStartFormatInvalid ? 0 : trimStartValue, 0), sliderDuration)
    : 0
  const sliderTrimEnd = trimAvailable
    ? Math.min(Math.max(trimEndFormatInvalid ? sliderDuration : trimEndValue, sliderTrimStart), sliderDuration)
    : 0
  const videoSizePresetId = videoSizePresets.find((preset) => (
    preset.width === videoWidth && preset.height === videoHeight
  ))?.id ?? (videoWidth === 1280 && videoHeight === 1280 ? '720p' : undefined)
  const videoSizeValue = videoSizeCustom
    ? 'custom'
    : videoSizePresetId ?? (videoWidth === 0 && videoHeight === 0 ? 'original' : 'custom')
  const videoDimensionInvalid = (videoWidth > 0 && videoWidth < 64) || (videoHeight > 0 && videoHeight < 64)
  const videoAdvancedSummary = `${videoFormat === 'mp4' ? 'MP4' : 'WebM'} · ${videoFps === 0 ? '原始帧率' : `${videoFps} fps`} · ${videoAudio === 'mute' ? '移除音轨' : videoAudio === 'high' ? '高音质' : '压缩音轨'}`
  const currentVideoSignature = videoParamsSignature(trimStartValue, trimDuration)
  const videoDirty = Boolean(videoResult) && videoResult?.paramsSignature !== currentVideoSignature
  const videoEstimate = videoFile && videoMeta && trimValid && !videoDimensionInvalid
    ? estimateVideoOutput({
      sourceWidth: videoMeta.width,
      sourceHeight: videoMeta.height,
      sourceDuration: videoMeta.duration,
      sourceSize: videoFile.size,
      trimDuration,
      quality: videoQuality,
      maxWidth: videoWidth,
      maxHeight: videoHeight,
      fps: videoFps,
      audio: videoAudio,
    })
    : null
  const videoProcessingLabel = videoStage === 'processing'
    ? 'FFmpeg 转码中…'
    : `上传 ${videoUploadProgress}%`

  const videoStatusAlerts = (
    <>
      {!loggedIn && (
        <Alert>
          <ShieldCheck />
          <AlertTitle>登录后压缩视频</AlertTitle>
          <AlertDescription>视频体积大且消耗 CPU，需要登录后处理。</AlertDescription>
          <AlertAction>
            <Button asChild size="sm" variant="outline">
              <a href="/admin/login?redirect=/apps/compress">去登录</a>
            </Button>
          </AlertAction>
        </Alert>
      )}
      {loggedIn && status.data?.video === false && (
        <Alert>
          <CircleAlert />
          <AlertTitle>视频压缩不可用</AlertTitle>
          <AlertDescription>
            {status.data.message || '请安装 FFmpeg 4.4+（需要 libx264 或 libvpx-vp9），或使用带内置 FFmpeg 的发布包。'}
          </AlertDescription>
        </Alert>
      )}
      {loggedIn && status.data?.video === true && !videoFormatAvailable && (
        <Alert>
          <CircleAlert />
          <AlertTitle>当前格式不可用</AlertTitle>
          <AlertDescription>
            {videoFormat === 'mp4'
              ? '服务器 FFmpeg 未启用 libx264，请切换到 WebM。'
              : '服务器 FFmpeg 未启用 libvpx-vp9，请切换到 MP4。'}
          </AlertDescription>
        </Alert>
      )}
      {loggedIn && status.isError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>无法读取压缩服务状态</AlertTitle>
          <AlertDescription>请检查网络或服务端日志。</AlertDescription>
          <AlertAction>
            <Button size="sm" variant="outline" onClick={() => void status.refetch()}>重试</Button>
          </AlertAction>
        </Alert>
      )}
    </>
  )

  return (
    <Tabs value={mode} onValueChange={(value) => setMode(value as Mode)} className="media-compress gap-4">
      <div className="flex justify-end">
        <TabsList aria-label="压缩类型">
          <TabsTrigger value="image"><ImageIcon />图片压缩</TabsTrigger>
          <TabsTrigger value="video"><Video />视频压缩</TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="image" className="min-w-0">
        <div className="media-compress-layout min-w-0">
          <ParameterPanel
            onReset={resetImageDefaults}
            resetDisabled={imageBusy}
            disabled={imageBusy}
            footer={(
              <PanelActions
                primaryLabel={completedImages.length > 0 ? '重新压缩' : '开始压缩'}
                busyLabel="处理中…"
                busy={imageBusy}
                dirty={imageDirty}
                primaryDisabled={images.length === 0}
                onPrimary={() => void compressEntries(images)}
                clearDisabled={images.length === 0 || imageBusy}
                onClear={clearImages}
              />
            )}
          >
            <PresetPicker
              options={imagePresets}
              value={activeImagePresetId}
              disabled={imageBusy}
              onValueChange={(value) => {
                const preset = imagePresets.find((item) => item.id === value)
                if (preset) applyImagePreset(preset)
              }}
            />

            <QualityControl
              label="质量"
              value={imageQuality}
              ariaLabel="图片压缩质量"
              badge={imageFormat === 'png' && !hasGif ? '无损' : imageQuality}
              disabled={imageBusy || (imageFormat === 'png' && !hasGif)}
              onValueChange={setImageQuality}
              tiers={imageQualityTiers}
            />

            <div className="grid gap-2">
              <Label className="text-sm font-medium">尺寸</Label>
              <Select
                value={imageSizeMode}
                onValueChange={(value) => {
                  const nextMode = value as ImageSizeMode
                  setImageSizeMode(nextMode)
                  if (nextMode === 'original') {
                    setImageMaxWidth(0)
                    setImageMaxHeight(0)
                    return
                  }
                  if (nextMode === 'custom') return
                  const size = Number(nextMode)
                  if (!Number.isFinite(size)) return
                  setImageMaxWidth(size)
                  setImageMaxHeight(size)
                }}
              >
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="original">不缩放</SelectItem>
                  {imageSizePresets.map((size) => (
                    <SelectItem key={size} value={String(size)}>{size} px</SelectItem>
                  ))}
                  <SelectItem value="custom">自定义</SelectItem>
                </SelectContent>
              </Select>
              {imageSizeMode === 'custom' && (
                <div className="grid gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="grid gap-1">
                      <Label htmlFor="image-max-width" className="text-xs font-normal text-muted-foreground">最大宽度</Label>
                      <Input
                        id="image-max-width"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={7680}
                        placeholder="不限制"
                        value={imageMaxWidth || ''}
                        onChange={(event) => setImageMaxWidth(dimensionFromInput(event.target.value))}
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="image-max-height" className="text-xs font-normal text-muted-foreground">最大高度</Label>
                      <Input
                        id="image-max-height"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={7680}
                        placeholder="不限制"
                        value={imageMaxHeight || ''}
                        onChange={(event) => setImageMaxHeight(dimensionFromInput(event.target.value))}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">留空表示不限制</p>
                </div>
              )}
              <p className="text-xs text-muted-foreground">只缩小，不放大</p>
            </div>

            <AdvancedSettings open={advancedOpen} onOpenChange={setAdvancedOpen} disabled={imageBusy}>
              <div className="grid gap-2">
                <Label className="text-sm font-medium">输出格式</Label>
                <Select
                  value={imageFormat}
                  onValueChange={(value) => setImageFormat(value as ImageFormat)}
                >
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">自动（推荐）</SelectItem>
                    <SelectItem value="webp">WebP</SelectItem>
                    <SelectItem value="jpeg">JPEG · 兼容</SelectItem>
                    <SelectItem value="png">PNG · 无损</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">GIF 保持原格式，其他图片优先输出 WebP</p>
              </div>
            </AdvancedSettings>

            {hasGif && (
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-primary">检测到 {gifCount} 个 GIF</span>
                  {gifCustom && (
                    <div className="flex items-center gap-1.5">
                      <Badge variant="secondary" className="h-5">已自定义</Badge>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-xs"
                        onClick={resetGifCustom}
                      >
                        重置
                      </Button>
                    </div>
                  )}
                </div>
                <div className="mt-3 grid gap-3">
                  <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5">
                    <Label className="text-xs font-medium">颜色数</Label>
                    <Slider
                      aria-label="GIF 颜色数"
                      min={2}
                      max={256}
                      step={1}
                      value={[effectiveGifParams.colors]}
                      disabled={imageBusy}
                      onValueChange={(values) => {
                        const value = values[0]
                        if (value == null) return
                        setGifCustom(true)
                        setGifColors(value)
                        setGifLossy(effectiveGifParams.lossy)
                      }}
                    />
                    <span className="min-w-7 text-right text-xs tabular-nums text-muted-foreground">
                      {effectiveGifParams.colors}
                    </span>
                  </div>
                  <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5">
                    <div className="flex items-center gap-0.5">
                      <Label className="text-xs font-medium">有损强度</Label>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="size-4 p-0 text-muted-foreground hover:bg-transparent"
                            aria-label="GIF 有损强度说明"
                          >
                            <CircleHelp className="size-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          0 表示关闭有损压缩；数值越高体积越小，画质损失越明显。
                          {status.data?.gifLossy === false && ' 当前服务器 gifsicle 不支持该参数，将自动忽略。'}
                        </TooltipContent>
                      </Tooltip>
                    </div>
                    <Slider
                      aria-label="GIF 有损强度"
                      min={0}
                      max={200}
                      step={1}
                      value={[effectiveGifParams.lossy]}
                      disabled={imageBusy || status.data?.gifLossy === false}
                      onValueChange={(values) => {
                        const value = values[0]
                        if (value == null) return
                        setGifCustom(true)
                        setGifColors(effectiveGifParams.colors)
                        setGifLossy(value)
                      }}
                    />
                    <span className="min-w-7 text-right text-xs tabular-nums text-muted-foreground">
                      {effectiveGifParams.lossy === 0 ? '关闭' : effectiveGifParams.lossy}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </ParameterPanel>
          <div className="min-w-0">
            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif,.gif"
              multiple
              className="hidden"
              onChange={(event) => {
                addImages(Array.from(event.target.files ?? []))
                event.target.value = ''
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={imageBusy}
              className={cn(
                'whitespace-normal rounded-xl border-2 border-dashed bg-card hover:bg-muted/30 disabled:opacity-70',
                images.length === 0
                  ? 'grid h-auto min-h-[22rem] w-full place-items-center px-6 py-10 text-center'
                  : 'flex h-auto min-h-0 w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-left',
                dragging && 'border-primary bg-primary/5 hover:bg-primary/5',
              )}
              onClick={() => imageInputRef.current?.click()}
              onDragEnter={(event) => { event.preventDefault(); setDragging(true) }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={() => setDragging(false)}
              onDrop={handleImageDrop}
            >
              {images.length === 0 ? (
                <Empty className="border-0 p-0">
                  <EmptyHeader className="max-w-xl gap-2">
                    <EmptyMedia
                      variant="icon"
                      className="mb-1 size-14 rounded-full bg-primary text-primary-foreground [&_svg:not([class*=size-])]:size-6"
                    >
                      {imageBusy ? <LoaderCircle className="animate-spin" /> : <Upload />}
                    </EmptyMedia>
                    <EmptyTitle className="text-base">
                      {imageBusy ? '正在压缩图片…' : '拖拽、点击或粘贴图片'}
                    </EmptyTitle>
                    <EmptyDescription className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs">
                      <span>{imageFormatList}</span>
                      <span>{imageLimitText}</span>
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <>
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground [&_svg:not([class*=size-])]:size-4">
                      {imageBusy ? <LoaderCircle className="animate-spin" /> : <Upload />}
                    </span>
                    <span className="text-sm font-medium text-foreground">继续添加图片</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-normal text-muted-foreground sm:justify-end">
                    <span>{imageFormatList}</span>
                    <span>{imageLimitText}</span>
                  </span>
                </>
              )}
            </Button>

            {hasGif && !loggedIn && (
              <Alert className="mt-3">
                <ShieldCheck />
                <AlertTitle>登录后压缩 GIF</AlertTitle>
                <AlertDescription>GIF 动图需要服务器压缩，请登录后重新压缩。</AlertDescription>
                <AlertAction>
                  <Button asChild size="sm" variant="outline">
                    <a href="/admin/login?redirect=/apps/compress">去登录</a>
                  </Button>
                </AlertAction>
              </Alert>
            )}
            {hasGif && loggedIn && status.data?.gif === false && (
              <Alert className="mt-3">
                <CircleAlert />
                <AlertTitle>GIF 压缩不可用</AlertTitle>
                <AlertDescription>
                  {status.data.gifMessage || '服务器未安装 gifsicle，无法压缩 GIF。'}
                </AlertDescription>
              </Alert>
            )}

            {images.length > 0 && (
              <Card className="mt-4 gap-0 overflow-hidden py-0" aria-live="polite">
                {images.length >= 2 && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="text-base font-semibold">{images.length} 张图片</span>
                        {imageBusy || settledImages < images.length ? (
                          <span className="text-xs text-muted-foreground tabular-nums">
                            已完成 {settledImages} / {images.length}
                          </span>
                        ) : (
                          <>
                            <span className="text-xs text-muted-foreground">全部完成</span>
                            {completedImages.length > 0 && (
                              <>
                                <span className="text-sm text-muted-foreground tabular-nums">
                                  {formatBytes(totalOriginal)} → {formatBytes(totalCompressed)}
                                </span>
                                <Badge
                                  variant="outline"
                                  className={cn('font-medium', savingBadgeClass(totalOriginal, totalCompressed))}
                                >
                                  {sizeChangeLabel(totalOriginal, totalCompressed)}
                                </Badge>
                              </>
                            )}
                          </>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!completedImages.length || imageZipBusy || imageBusy}
                        onClick={() => void downloadAllImages()}
                      >
                        {imageZipBusy ? <LoaderCircle className="animate-spin" /> : <Download />}
                        打包下载
                      </Button>
                    </div>
                    {imageBusy && <Progress value={imageProgress} className="h-0.5 rounded-none" />}
                  </>
                )}
                <CardContent className="divide-y p-0">
                  {images.map((entry) => {
                    const gif = isGifFile(entry.file)
                    const hint = savingsHint(entry)
                    return (
                      <div
                        key={entry.id}
                        className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-12 shrink-0 overflow-hidden rounded-lg p-0 sm:size-14"
                          aria-label={`预览 ${entry.file.name}`}
                          onClick={() => openImagePreview(entry.id)}
                        >
                          <img
                            src={entry.result?.url ?? entry.sourceUrl}
                            alt=""
                            className="size-full bg-muted object-cover"
                          />
                        </Button>
                        <div className="min-w-0 flex-1 basis-[min(12rem,100%)]">
                          <div className="truncate text-sm font-medium" title={entry.file.name}>{entry.file.name}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {entry.status === 'done' && entry.result && (
                              entry.result.skipped ? (
                                <Badge variant="outline" className="font-normal text-muted-foreground">
                                  未压缩有效
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className={cn('font-medium', savingBadgeClass(entry.file.size, entry.result.size))}
                                >
                                  {sizeChangeLabel(entry.file.size, entry.result.size)}
                                </Badge>
                              )
                            )}
                            <Badge
                              variant="outline"
                              className={cn(
                                'font-normal',
                                gif
                                  ? 'border-primary/20 bg-primary/10 text-primary'
                                  : 'border-border bg-muted/60 text-muted-foreground',
                              )}
                            >
                              {gif ? '服务器处理' : '本地处理'}
                            </Badge>
                            {entry.crop && (
                              <Badge variant="outline" className="font-normal text-muted-foreground">
                                已裁剪
                              </Badge>
                            )}
                            {entry.status === 'compressing' && (
                              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                <LoaderCircle className="size-3.5 animate-spin" />
                                正在压缩
                              </span>
                            )}
                            {entry.status === 'error' && (
                              <span className="text-xs text-destructive">{entry.error}</span>
                            )}
                            {entry.status === 'ready' && (
                              <span className="text-xs text-muted-foreground">等待压缩</span>
                            )}
                          </div>
                        </div>
                        <div className="flex w-full items-center justify-between gap-2 ps-[3.75rem] sm:w-auto sm:justify-end sm:ps-0">
                          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                            <span className="text-xs text-muted-foreground line-through decoration-muted-foreground/60 tabular-nums">
                              {formatBytes(entry.file.size)}
                            </span>
                            <span className="text-sm font-semibold tabular-nums">
                              {entry.result ? formatBytes(entry.result.size) : '—'}
                            </span>
                          </div>
                          <div className="flex items-center gap-0.5">
                            {entry.status !== 'compressing' && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    type="button"
                                    size="icon-sm"
                                    variant="ghost"
                                    aria-label={`重新压缩 ${entry.file.name}`}
                                    disabled={imageBusy}
                                    onClick={() => void compressEntries([entry])}
                                  >
                                    <RefreshCw />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>重新压缩这一张</TooltipContent>
                              </Tooltip>
                            )}
                            {entry.result && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    type="button"
                                    size="icon-sm"
                                    variant="ghost"
                                    aria-label={`下载 ${entry.result.filename}`}
                                    onClick={() => triggerDownload(entry.result!.url, entry.result!.filename)}
                                  >
                                    <Download />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>下载</TooltipContent>
                              </Tooltip>
                            )}
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  size="icon-sm"
                                  variant="ghost"
                                  className="hover:text-destructive"
                                  aria-label={`移除 ${entry.file.name}`}
                                  disabled={imageBusy}
                                  onClick={() => removeImage(entry.id)}
                                >
                                  <Trash2 />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>删除</TooltipContent>
                            </Tooltip>
                          </div>
                        </div>
                        {hint && (
                          <div className="w-full ps-[3.75rem]">
                            {hint.tone === 'warning' ? (
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-warning/35 bg-warning/10 px-2.5 py-1.5 text-xs leading-relaxed text-warning">
                                <span>{hint.text}</span>
                              </div>
                            ) : (
                              <p className="text-xs text-muted-foreground">{hint.text}</p>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </TabsContent>

      <TabsContent value="video" className="min-w-0">
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/x-msvideo"
          className="hidden"
          onChange={(event) => {
            chooseVideo(event.target.files?.[0] ?? null)
            event.target.value = ''
          }}
        />
        {videoFile ? (
          <div className="media-compress-layout min-w-0">
            <ParameterPanel
              onReset={resetVideoDefaults}
              resetDisabled={videoBusy}
              disabled={videoBusy}
              footer={(
                <PanelActions
                  primaryLabel={videoResult ? '重新压缩' : '开始压缩'}
                  busyLabel="取消压缩"
                  busy={videoBusy}
                  busyIcon={<X />}
                  onBusyClick={cancelVideo}
                  dirty={videoDirty}
                  primaryIcon={videoResult ? <RefreshCw /> : <Play />}
                  primaryDisabled={!videoFile || videoUnavailable || trimInvalid || trimStartInvalid || trimEndInvalid || trimStartFormatInvalid || trimEndFormatInvalid || videoDimensionInvalid}
                  onPrimary={() => void compressVideo()}
                  clearDisabled={!videoFile || videoBusy}
                  onClear={clearVideo}
                />
              )}
            >
              <PresetPicker
                options={videoPresets}
                value={activeVideoPresetId}
                disabled={videoBusy}
                onValueChange={(value) => {
                  const preset = videoPresets.find((item) => item.id === value)
                  if (preset) applyVideoPreset(preset)
                }}
              />
              <QualityControl
                label="质量"
                value={videoQuality}
                min={1}
                max={100}
                ariaLabel="视频压缩质量"
                disabled={videoBusy}
                onValueChange={setVideoQuality}
                endLabels={['更小体积', '更高画质']}
              />
              <div className="grid gap-2">
                <Label className="text-sm font-medium">尺寸</Label>
                <Select value={videoSizeValue} onValueChange={handleVideoSizeChange}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="original">原尺寸</SelectItem>
                    {videoSizePresets.map((preset) => (
                      <SelectItem key={preset.id} value={preset.id}>{preset.label}</SelectItem>
                    ))}
                    <SelectItem value="custom">自定义</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">只缩小，不放大</p>
              </div>
              <AdvancedSettings
                open={videoAdvancedOpen}
                onOpenChange={setVideoAdvancedOpen}
                summary={videoAdvancedSummary}
                disabled={videoBusy}
              >
                <div className="grid gap-2">
                  <Label className="text-sm font-medium">输出格式</Label>
                  <Select value={videoFormat} onValueChange={(value) => setVideoFormat(value as VideoFormat)}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mp4" disabled={status.data?.encoders?.h264 === false}>MP4 · H.264</SelectItem>
                      <SelectItem value="webm" disabled={status.data?.encoders?.vp9 === false}>WebM · VP9</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label className="text-sm font-medium">帧率</Label>
                  <Select
                    value={String(videoFps)}
                    onValueChange={(value) => {
                      const fps = Number(value)
                      if (Number.isFinite(fps)) setVideoFps(fps)
                    }}
                  >
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">原始帧率</SelectItem>
                      {videoFpsOptions.map((fps) => (
                        <SelectItem key={fps} value={String(fps)}>{fps} fps</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label className="text-sm font-medium">音频</Label>
                  <Select value={videoAudio} onValueChange={(value) => setVideoAudio(value as VideoAudio)}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="compressed">压缩音轨</SelectItem>
                      <SelectItem value="high">高音质</SelectItem>
                      <SelectItem value="mute">移除音轨</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {videoSizeValue === 'custom' && (
                  <div className="grid gap-2">
                    <Label className="text-sm font-medium">自定义宽高</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="grid gap-1">
                        <Label htmlFor="video-max-width" className="text-xs font-normal text-muted-foreground">最大宽度</Label>
                        <Input
                          id="video-max-width"
                          type="number"
                          inputMode="numeric"
                          min={64}
                          max={7680}
                          placeholder="不限制"
                          value={videoWidth || ''}
                          onChange={(event) => setVideoWidth(dimensionFromInput(event.target.value))}
                          onBlur={() => setVideoWidth((value) => clampDimension(value, 64))}
                        />
                      </div>
                      <div className="grid gap-1">
                        <Label htmlFor="video-max-height" className="text-xs font-normal text-muted-foreground">最大高度</Label>
                        <Input
                          id="video-max-height"
                          type="number"
                          inputMode="numeric"
                          min={64}
                          max={7680}
                          placeholder="不限制"
                          value={videoHeight || ''}
                          onChange={(event) => setVideoHeight(dimensionFromInput(event.target.value))}
                          onBlur={() => setVideoHeight((value) => clampDimension(value, 64))}
                        />
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">留空表示不限制</p>
                  </div>
                )}
              </AdvancedSettings>
            </ParameterPanel>

            <div className="grid min-w-0 gap-4">
              {videoStatusAlerts}
              <Card className="min-w-0 gap-0 overflow-hidden py-0">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4">
                  <div className="grid min-w-0 gap-1.5">
                    <div className="truncate text-base font-semibold sm:text-lg" title={videoFile.name}>{videoFile.name}</div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span className="tabular-nums">
                        {videoMeta
                          ? `${videoMeta.width}×${videoMeta.height} · ${formatDurationChinese(videoMeta.duration)} · ${formatBytes(videoFile.size)}`
                          : `${formatBytes(videoFile.size)} · 读取视频信息…`}
                      </span>
                      <Badge variant="outline" className="border-primary/20 bg-primary/10 font-normal text-primary">
                        服务器处理，完成后自动清理
                      </Badge>
                      {videoBusy && (
                        <Badge variant="secondary" className="font-normal">
                          <LoaderCircle className="animate-spin" />
                          {videoStage === 'processing' ? '转码中' : '上传中'}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={videoBusy}
                    onClick={() => videoInputRef.current?.click()}
                  >
                    更换视频
                  </Button>
                </div>
                <div className="grid gap-4 p-5">
                  {videoSourceUrl && (
                    <div className="group/player relative aspect-video w-full overflow-hidden rounded-xl bg-black">
                      <video
                        ref={videoElementRef}
                        src={videoSourceUrl}
                        playsInline
                        preload="metadata"
                        className="size-full cursor-pointer object-contain"
                        onClick={toggleVideoPlayback}
                        onPlay={() => setVideoPlaying(true)}
                        onPause={() => setVideoPlaying(false)}
                        onEnded={() => setVideoPlaying(false)}
                        onTimeUpdate={(event) => setVideoCurrentTime(event.currentTarget.currentTime)}
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                      <button
                        type="button"
                        aria-label={videoPlaying ? '暂停视频' : '播放视频'}
                        onClick={toggleVideoPlayback}
                        className={cn(
                          'absolute left-1/2 top-1/2 z-10 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-black shadow-lg transition-opacity hover:bg-white/90 focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-white/70 focus-visible:outline-none',
                          videoPlaying ? 'opacity-0 group-hover/player:opacity-100' : 'opacity-100',
                        )}
                      >
                        {videoPlaying
                          ? <Pause className="size-5 fill-current" />
                          : <Play className="size-5 translate-x-0.5 fill-current" />}
                      </button>
                      <span className="pointer-events-none absolute bottom-3 left-4 z-10 text-xs font-medium tabular-nums text-white">
                        {formatClock(videoCurrentTime)} / {formatClock(videoMeta?.duration ?? 0)}
                      </span>
                    </div>
                  )}
                  {videoBusy && (
                    <div className="grid gap-1.5 rounded-lg bg-muted/50 p-3">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <LoaderCircle className="size-3.5 animate-spin" />
                          {videoProcessingLabel}
                        </span>
                        {videoStage === 'uploading' && <span>{videoUploadProgress}%</span>}
                      </div>
                      <Progress value={videoStage === 'processing' ? 100 : videoUploadProgress} />
                    </div>
                  )}
                  {trimAvailable && (
                    <div className="grid gap-3 rounded-xl border border-border p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">裁剪片段</span>
                        <span className="text-xs text-muted-foreground">
                          {trimError ? '保留 —' : `保留 ${formatKeepDuration(trimDuration)}`}
                        </span>
                      </div>
                      <Slider
                        aria-label="裁剪区间"
                        min={0}
                        max={videoMeta?.duration ?? 0}
                        step={1}
                        value={[sliderTrimStart, sliderTrimEnd]}
                        disabled={videoBusy}
                        className="[&_[data-slot=slider-track]]:h-2 [&_[data-slot=slider-thumb]]:size-4"
                        onValueChange={(values) => {
                          const [nextStart, nextEnd] = values
                          if (nextStart != null) setTrimStart(formatClock(Math.round(nextStart)))
                          if (nextEnd != null) setTrimEnd(formatClock(Math.round(nextEnd)))
                        }}
                      />
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <div className="flex items-center gap-2">
                          <Label htmlFor="video-trim-start" className="text-sm font-normal">开始</Label>
                          <Input
                            id="video-trim-start"
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            spellCheck={false}
                            placeholder="00:00"
                            value={trimStart}
                            disabled={videoBusy}
                            onChange={(event) => setTrimStart(event.target.value)}
                            onBlur={() => {
                              const parsed = parseTimeInput(trimStart)
                              if (parsed != null) setTrimStart(formatClock(parsed))
                            }}
                            className="h-9 w-24 tabular-nums"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <Label htmlFor="video-trim-end" className="text-sm font-normal">结束</Label>
                          <Input
                            id="video-trim-end"
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            spellCheck={false}
                            placeholder={formatClock(videoMeta?.duration ?? 0)}
                            value={trimEnd}
                            disabled={videoBusy}
                            onChange={(event) => setTrimEnd(event.target.value)}
                            onBlur={() => {
                              const parsed = parseTimeInput(trimEnd)
                              if (parsed != null) setTrimEnd(formatClock(parsed))
                            }}
                            className="h-9 w-24 tabular-nums"
                          />
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="ms-auto h-auto px-1 text-xs font-normal text-muted-foreground hover:bg-transparent hover:text-foreground"
                          disabled={videoBusy || (!trimModified && !trimError)}
                          onClick={resetTrimRange}
                        >
                          重置
                        </Button>
                      </div>
                      {trimError && <p className="text-xs text-destructive">{trimError}</p>}
                    </div>
                  )}
                  {videoEstimate && (
                    <div className="rounded-xl border border-success/25 bg-success/10 px-4 py-3 text-sm text-success">
                      预计输出约 {formatBytes(videoEstimate.bytes)}，比原视频小约 {videoEstimate.savingPercent}%
                    </div>
                  )}
                  {videoError && (
                    <Alert variant="destructive">
                      <CircleAlert />
                      <AlertTitle>压缩失败</AlertTitle>
                      <AlertDescription>{videoError}</AlertDescription>
                      <AlertAction>
                        <Button size="sm" variant="outline" disabled={videoBusy} onClick={() => void compressVideo()}>
                          重试
                        </Button>
                      </AlertAction>
                    </Alert>
                  )}
                </div>
              </Card>
          {videoResult && (
            <Card size="sm">
              <CardHeader className="border-b">
                <CardTitle className="flex items-center gap-2">
                  <Download className="size-4 text-primary" />
                  压缩完成
                </CardTitle>
                <CardDescription>{videoResult.filename}</CardDescription>
                <CardAction>
                  <Button size="sm" onClick={() => triggerDownload(videoResult.url, videoResult.filename)}>
                    <Download />
                    下载视频
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent className="grid gap-3">
                <video
                  src={videoResult.url}
                  controls
                  className="max-h-80 w-full rounded-lg bg-black object-contain"
                />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-lg bg-muted/50 p-3">
                    <div className="text-xs text-muted-foreground">输出体积</div>
                    <strong className="mt-1 block tabular-nums">{formatBytes(videoResult.size)}</strong>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-3">
                    <div className="text-xs text-muted-foreground">分辨率</div>
                    <strong className="mt-1 block tabular-nums">
                      {videoResult.width > 0 ? `${videoResult.width} × ${videoResult.height}` : '保持原尺寸'}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-3">
                    <div className="text-xs text-muted-foreground">时长</div>
                    <strong className="mt-1 block tabular-nums">{formatDuration(videoResult.duration)}</strong>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-3">
                    <div className="text-xs text-muted-foreground">格式与音轨</div>
                    <strong className="mt-1 block">
                      {videoResult.format === 'webm' ? 'WebM · VP9' : 'MP4 · H.264'}
                      {' · '}
                      {videoResult.audio === 'mute' ? '无音轨' : videoResult.audio === 'high' ? '高音质' : '标准音质'}
                    </strong>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="secondary">{sizeChangeLabel(videoFile!.size, videoResult.size)}</Badge>
                  <span>{formatBytes(videoFile!.size)} → {formatBytes(videoResult.size)}</span>
                </div>
              </CardContent>
            </Card>
          )}
            </div>
          </div>
        ) : (
          <div className="mx-auto grid w-full max-w-3xl gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={videoBusy}
              className={cn(
                'grid h-auto min-h-[22rem] w-full place-items-center whitespace-normal rounded-xl border-2 border-dashed bg-card px-6 py-10 text-center hover:bg-muted/30 disabled:opacity-70',
                dragging && 'border-primary bg-primary/5 hover:bg-primary/5',
              )}
              onClick={() => videoInputRef.current?.click()}
              onDragEnter={(event) => { event.preventDefault(); setDragging(true) }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault()
                setDragging(false)
                chooseVideo(event.dataTransfer.files[0] ?? null)
              }}
            >
              <Empty className="border-0 p-0">
                <EmptyHeader className="max-w-xl gap-2">
                  <EmptyMedia
                    variant="icon"
                    className="mb-1 size-14 rounded-full bg-primary text-primary-foreground [&_svg:not([class*=size-])]:size-6"
                  >
                    <Video />
                  </EmptyMedia>
                  <EmptyTitle className="text-base">拖拽或点击选择视频</EmptyTitle>
                  <EmptyDescription className="text-xs">
                    最大 {formatBytes(maxVideoBytes)}
                    <span className="mt-1 block">
                      {!loggedIn
                        ? '视频压缩需要登录后使用'
                        : status.isError
                          ? '无法确认服务器 FFmpeg 状态'
                          : status.data?.video === false
                            ? status.data.message || '服务器尚未安装可用的 FFmpeg'
                            : '支持裁剪、缩放、帧率、音轨和 MP4 / WebM 输出'}
                    </span>
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent className="mt-1">
                  <div className="flex flex-wrap justify-center gap-1">
                    {['MP4', 'MOV', 'WebM', 'MKV', 'AVI'].map((format) => (
                      <Badge key={format} variant="outline">{format}</Badge>
                    ))}
                  </div>
                </EmptyContent>
              </Empty>
            </Button>
            {videoStatusAlerts}
          </div>
        )}
      </TabsContent>

      <Dialog open={Boolean(previewImage)} onOpenChange={(open) => !open && setPreviewImageId(null)}>
        <DialogContent className="sm:max-w-5xl">
          {previewImage && (
            <>
              <DialogHeader>
                <DialogTitle className="pr-8">{previewImage.file.name}</DialogTitle>
                <DialogDescription>
                  {isGifFile(previewImage.file)
                    ? '对比原始文件与压缩结果；GIF 动图由服务器压缩。'
                    : '对比原始文件与压缩结果；图片只在当前浏览器中处理。'}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">原图</span>
                    <Badge variant="outline">{formatBytes(previewImage.file.size)}</Badge>
                  </div>
                  <div className="grid min-h-56 place-items-center rounded-lg bg-muted/40 p-2">
                    <img
                      src={previewImage.sourceUrl}
                      alt=""
                      className="max-h-[55vh] w-full object-contain"
                      onLoad={(event) => {
                        const { naturalWidth, naturalHeight } = event.currentTarget
                        if (naturalWidth > 0 && naturalHeight > 0) {
                          setPreviewOriginalSize({ width: naturalWidth, height: naturalHeight })
                        }
                      }}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {previewOriginalDimensions
                      ? `原尺寸 ${previewOriginalDimensions.width} × ${previewOriginalDimensions.height}`
                      : '原尺寸读取中…'}
                  </span>
                </div>
                <div className="grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">压缩后</span>
                    {previewImage.result && (
                      <Badge variant="secondary">{formatBytes(previewImage.result.size)}</Badge>
                    )}
                  </div>
                  <div className="grid min-h-56 place-items-center rounded-lg bg-muted/40 p-2">
                    {previewImage.result ? (
                      <img
                        src={previewImage.result.url}
                        alt=""
                        className="max-h-[55vh] w-full object-contain"
                        onLoad={(event) => {
                          const { naturalWidth, naturalHeight } = event.currentTarget
                          if (naturalWidth > 0 && naturalHeight > 0) {
                            setPreviewResultSize({ width: naturalWidth, height: naturalHeight })
                          }
                        }}
                      />
                    ) : (
                      <span className="text-sm text-muted-foreground">
                        {previewImage.status === 'error' ? previewImage.error : '尚未完成压缩'}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {previewImage.result
                      ? previewOutputDimensions
                        ? `输出尺寸 ${previewOutputDimensions.width} × ${previewOutputDimensions.height}`
                        : '输出尺寸读取中…'
                      : previewImage.status === 'error'
                        ? `输出尺寸 —（${previewImage.error}）`
                        : '输出尺寸 —（尚未完成压缩）'}
                  </span>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-2">
                      {previewImage.result && previewImage.result.kind === 'gif' && (
                        <Badge variant="outline">GIF</Badge>
                      )}
                      {previewImage.result?.skipped ? (
                        <Badge variant="outline">未压缩有效</Badge>
                      ) : previewImage.result && (
                        <Badge variant="secondary">
                          {sizeChangeLabel(previewImage.file.size, previewImage.result.size)}
                        </Badge>
                      )}
                      {previewImage.crop && <Badge variant="outline">已裁剪</Badge>}
                    </div>
                    <div className="flex gap-2">
                      {!isGifFile(previewImage.file) && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={imageBusy}
                          onClick={() => openImageCrop(previewImage.id)}
                        >
                          <Scissors />
                          裁剪
                        </Button>
                      )}
                      {previewImage.result && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => triggerDownload(previewImage.result!.url, previewImage.result!.filename)}
                        >
                          <Download />
                          下载
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(cropImage)} onOpenChange={(open) => !open && setCropImageId(null)}>
        <DialogContent className="sm:max-w-3xl">
          {cropImage && (
            <>
              <DialogHeader>
                <DialogTitle className="pr-8">裁剪 {cropImage.file.name}</DialogTitle>
                <DialogDescription>
                  拖动画面并调整缩放，应用后会用当前压缩参数重新处理这张图片。
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3">
                <div className="relative h-[min(58vh,28rem)] w-full overflow-hidden rounded-lg bg-muted">
                  <Cropper
                    image={cropImage.sourceUrl}
                    crop={cropPosition}
                    zoom={cropZoom}
                    aspect={cropAspect}
                    showGrid
                    onCropChange={setCropPosition}
                    onZoomChange={setCropZoom}
                    onCropComplete={(_, area) => setCropPixels(area)}
                  />
                </div>
                <Field>
                  <FieldLabel>裁剪比例</FieldLabel>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    size="sm"
                    spacing={1}
                    value={activeCropAspect}
                    onValueChange={(value) => {
                      const aspect = cropAspects.find((item) => item.label === value)
                      if (aspect) setCropAspect(aspect.value)
                    }}
                    className="flex-wrap"
                  >
                    {cropAspects.map((aspect) => (
                      <ToggleGroupItem key={aspect.label} value={aspect.label}>{aspect.label}</ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </Field>
                <Field>
                  <div className="flex items-center justify-between">
                    <FieldLabel>缩放</FieldLabel>
                    <Badge variant="secondary">{cropZoom.toFixed(1)}×</Badge>
                  </div>
                  <Slider
                    aria-label="裁剪缩放"
                    min={1}
                    max={4}
                    step={0.1}
                    value={[cropZoom]}
                    onValueChange={(values) => {
                      const value = values[0]
                      if (value != null) setCropZoom(value)
                    }}
                  />
                </Field>
              </div>
              <DialogFooter>
                {cropImage.crop && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={imageBusy}
                    onClick={() => applyImageCrop()}
                  >
                    <RefreshCw />
                    恢复原图
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={() => setCropImageId(null)}>
                  取消
                </Button>
                <Button
                  type="button"
                  disabled={!cropPixels || imageBusy}
                  onClick={() => {
                    if (cropPixels) applyImageCrop(cropPixels)
                  }}
                >
                  <Scissors />
                  应用并压缩
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Tabs>
  )
}
