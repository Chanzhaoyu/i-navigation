function localMinutes(date: Date) {
  const pad = (value: number, length = 2) => String(value).padStart(length, '0')
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function toLocalChangelogTime(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : localMinutes(date)
}

export function fromLocalChangelogTime(value: string) {
  const date = new Date(value)
  // 往返比对：夏令时跳过的那一小时不能被静默挪到别处。
  return !Number.isNaN(date.getTime()) && localMinutes(date) === value ? date.toISOString() : null
}

export function formatChangelogTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' }
  // 00:00 只是“只有日期”的占位，不必展示成真实时间。
  if (date.getHours() !== 0 || date.getMinutes() !== 0) {
    options.hour = '2-digit'
    options.minute = '2-digit'
    options.hourCycle = 'h23'
  }
  return new Intl.DateTimeFormat('zh-CN', options).format(date)
}
