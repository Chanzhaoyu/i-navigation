import type { ReactNode } from 'react'
import { LoaderCircle, RefreshCw } from 'lucide-react'

import { Button } from '@/components/ui/button'

type PanelActionsProps = {
  primaryLabel: string
  busyLabel?: string
  busy?: boolean
  dirty?: boolean
  primaryDisabled?: boolean
  onPrimary: () => void
  primaryIcon?: ReactNode
  busyIcon?: ReactNode
  onBusyClick?: () => void
  busyVariant?: 'default' | 'outline'
  clearDisabled?: boolean
  onClear: () => void
  clearLabel?: string
}

export function PanelActions({
  primaryLabel,
  busyLabel = '处理中…',
  busy,
  dirty,
  primaryDisabled,
  onPrimary,
  primaryIcon,
  busyIcon,
  onBusyClick,
  busyVariant = 'outline',
  clearDisabled,
  onClear,
  clearLabel = '清空',
}: PanelActionsProps) {
  const cancellable = Boolean(busy && onBusyClick)
  return (
    <>
      <Button
        type="button"
        variant={cancellable ? busyVariant : 'default'}
        className="h-10 flex-1 gap-2 text-sm font-medium"
        disabled={cancellable ? false : primaryDisabled || busy}
        onClick={cancellable ? onBusyClick : onPrimary}
      >
        {busy
          ? (busyIcon ?? <LoaderCircle className="animate-spin" />)
          : (primaryIcon ?? <RefreshCw />)}
        <span>{busy ? busyLabel : primaryLabel}</span>
        {dirty && !busy && (
          <span className="ms-0.5 inline-flex size-1.5 rounded-full bg-warning" title="参数已更改">
            <span className="sr-only">参数已更改</span>
          </span>
        )}
      </Button>
      <Button
        type="button"
        variant="outline"
        className="h-10 px-4"
        disabled={clearDisabled}
        onClick={onClear}
      >
        {clearLabel}
      </Button>
    </>
  )
}
