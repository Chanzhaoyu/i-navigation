import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, getToken } from '@/lib/api'
import { fillTemplate, mergedValues, missingRequired } from '@/lib/link-template'
import { writeLocalValues } from '@/lib/link-template'
import { invalidateNavigation } from '@/lib/query'
import type { LinkEnv, PublicLink } from '@/lib/types'
import { recordVisit } from '@/lib/visits'

export function ParamDialog({
  link,
  env,
  open,
  onOpenChange,
}: {
  link: PublicLink
  env: LinkEnv | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [values, setValues] = useState<Record<string, string>>(() => mergedValues(link))
  const preview = useMemo(() => (env ? fillTemplate(env.url, values) : ''), [env, values])

  function openNow() {
    if (!env) return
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {link.name}
            {env ? ` · ${env.name}` : ''}
          </DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void openNow()
          }}
        >
          {(link.params ?? []).map((param) => (
            <label key={param.key} className="grid gap-1 text-sm">
              <span>
                {param.label || param.key}
                {param.required ? ' *' : ''}
              </span>
              {param.type === 'select' ? (
                <Select value={values[param.key] ?? ''} onValueChange={(value) => setValues((current) => ({ ...current, [param.key]: value }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="选择" />
                  </SelectTrigger>
                  <SelectContent>
                    {param.options.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  type={param.type === 'number' ? 'number' : 'text'}
                  value={values[param.key] ?? ''}
                  onChange={(event) => setValues((current) => ({ ...current, [param.key]: event.target.value }))}
                />
              )}
            </label>
          ))}
          <p className="break-all rounded-md bg-muted px-2 py-1.5 text-xs text-muted-foreground">{preview}</p>
          <DialogFooter>
            <Button type="submit">打开</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
