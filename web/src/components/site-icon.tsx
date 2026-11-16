import { useState } from 'react'

import { cn } from '@/lib/utils'
import { letterTone } from '@/lib/format'

type SiteIconProps = {
  name: string
  icon?: string
  url?: string
  className?: string
}

function isImage(icon: string) {
  return icon.startsWith('http://') || icon.startsWith('https://') || icon.startsWith('/')
}

export function SiteIcon({ name, icon = '', url, className }: SiteIconProps) {
  const [failed, setFailed] = useState(false)
  const trimmed = icon.trim()
  const image = trimmed && isImage(trimmed) ? trimmed : ''
  const mark = trimmed && !image ? trimmed : ''
  const favicon =
    !mark && !image && url
      ? `https://www.google.com/s2/favicons?sz=64&domain_url=${encodeURIComponent(url)}`
      : ''
  const src = image || favicon

  if (mark) {
    return (
      <span
        className={cn(
          'grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-lg',
          className,
        )}
      >
        {mark}
      </span>
    )
  }

  if (!src || failed) {
    return (
      <span
        className={cn(
          'grid size-11 shrink-0 place-items-center rounded-xl text-sm font-semibold',
          letterTone(name),
          className,
        )}
      >
        {name.slice(0, 1).toUpperCase()}
      </span>
    )
  }

  return (
    <img
      src={src}
      alt=""
      className={cn('size-11 shrink-0 rounded-xl bg-secondary object-contain p-2', className)}
      onError={() => setFailed(true)}
    />
  )
}
