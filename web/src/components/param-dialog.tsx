import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { LinkLabel } from '@/components/link-label'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, getToken } from '@/lib/api'
import { fillTemplate, mergedValues, missingRequired } from '@/lib/link-template'
import { writeLocalValues } from '@/lib/link-template'
import { invalidateNavigation } from '@/lib/query'
import type { PublicLink } from '@/lib/types'
import { recordVisit } from '@/lib/visits'

export function ParamDialog({
  link,
  open,
  onOpenChange,
  restoreFocus,
}: {
  link: PublicLink
  open: boolean
  onOpenChange: (open: boolean) => void
  restoreFocus?: () => void
}) {
  const [values, setValues] = useState<Record<string, string>>(() => mergedValues(link))
  const preview = useMemo(() => fillTemplate(link.url, values), [link.url, values])

  function openNow() {
    const missing = missingRequired(link, values)
    if (missing.length) {
      toast.error(`请填写${missing.map((item) => item.label || item.key).join('、')}`)
      return
    }
    // 在用户提交的同一事件中打开，网络等待会使浏览器丢失用户激活状态。
    window.open(preview, '_blank', 'noopener,noreferrer')
    recordVisit(link.id)
    if (getToken()) {
      void api.saveParamValues(link.id, values)
        .then(invalidateNavigation)
        .catch(() => { /* 记忆失败不影响已经打开的链接。 */ })
    } else {
      writeLocalValues(link.id, values)
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={restoreFocus ? (event) => {
        event.preventDefault()
        restoreFocus()
      } : undefined}>
        <DialogHeader>
          <DialogTitle>{link.name}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-2">
            <LinkLabel label={link.label} color={link.labelColor} />
            填写参数后打开链接。
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void openNow()
          }}
        >
          {(link.params ?? []).map((param) => {
            const current = values[param.key] ?? ''
            const options = current && !param.options.includes(current)
              ? [current, ...param.options]
              : param.options
            return (
              <label key={param.key} className="grid gap-1 text-sm">
                <span>
                  {param.label || param.key}
                  {param.required ? ' *' : ''}
                </span>
                {param.type === 'select' ? (
                  <Select value={current} onValueChange={(value) => setValues((existing) => ({ ...existing, [param.key]: value }))}>
                    <SelectTrigger>
                      <SelectValue placeholder="选择" />
                    </SelectTrigger>
                    <SelectContent>
                      {options.map((option) => (
                        <SelectItem key={option} value={option}>
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    type={param.type === 'number' ? 'number' : 'text'}
                    value={current}
                    onChange={(event) => setValues((existing) => ({ ...existing, [param.key]: event.target.value }))}
                  />
                )}
              </label>
            )
          })}
          <p className="break-all rounded-md bg-muted px-2 py-1.5 text-xs text-muted-foreground">{preview}</p>
          <DialogFooter>
            <Button type="submit">打开</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
