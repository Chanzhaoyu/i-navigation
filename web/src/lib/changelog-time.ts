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
  // Check the round trip so a skipped local time cannot silently move by an hour.
  return !Number.isNaN(date.getTime()) && localMinutes(date) === value ? date.toISOString() : null
}

export function formatChangelogTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date)
}
