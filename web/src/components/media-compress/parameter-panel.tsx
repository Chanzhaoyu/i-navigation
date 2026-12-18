import type { ReactNode } from 'react'
import { cn } from 'cn'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldSet } from '@/components/ui/field'

type ParameterPanelProps = {
  title?: string
  onReset: () => void
  resetDisabled?: boolean
  disabled?: boolean
  footer: ReactNode
  children: ReactNode
  className?: string
}

export function ParameterPanel({
  title = '压缩参数',
  onReset,
  resetDisabled,
  disabled,
  footer,
  children,
  className,
}: ParameterPanelProps) {
  return (
    <Card className={cn('media-compress-panel min-w-0 gap-0 py-0', className)}>
      <CardHeader className="flex flex-row items-center justify-between gap-2 px-4 pt-3.5 pb-0">
        <CardTitle className="text-base font-semibold">{title}</CardTitle>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-auto px-1.5 py-0.5 text-xs font-normal text-muted-foreground hover:bg-transparent hover:text-foreground"
          disabled={resetDisabled}
          onClick={onReset}
        >
          恢复默认
        </Button>
      </CardHeader>
      <CardContent className="px-4 py-3.5">
        <FieldSet disabled={disabled} className="min-w-0">
          {children}
        </FieldSet>
      </CardContent>
      <CardFooter className="media-compress-panel-footer mt-auto flex gap-2 rounded-b-xl border-t bg-card px-4 py-3">
        {footer}
      </CardFooter>
    </Card>
  )
}
