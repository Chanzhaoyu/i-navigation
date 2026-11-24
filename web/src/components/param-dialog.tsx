import { createSignal, untrack, createMemo, For } from 'solid-js'
import { toast } from '@/components/ui/toast'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, getToken } from '@/lib/api'
import { fillTemplate, mergedValues, missingRequired } from '@/lib/link-template'
import { writeLocalValues } from '@/lib/link-template'
import { invalidateNavigation } from '@/lib/query'
import type { PublicLink } from '@/lib/types'
import { recordVisit } from '@/lib/visits'

export function ParamDialog(props: {
  link: PublicLink
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [values, setValues] = createSignal<Record<string, string>>(untrack(() => mergedValues(props.link)))
  const preview = createMemo(() => fillTemplate(props.link.url, values()))

  function openNow() {
    const missing = missingRequired(props.link, values())
    if (missing.length) {
      toast.error(`请填写${missing.map((item) => item.label || item.key).join('、')}`)
      return
    }
    // 在用户提交的同一事件中打开，网络等待会使浏览器丢失用户激活状态。
    window.open(preview(), '_blank', 'noopener,noreferrer')
    recordVisit(props.link.id)
    if (getToken()) {
      void api.saveParamValues(props.link.id, values())
        .then(invalidateNavigation)
        .catch(() => { /* 记忆失败不影响已经打开的链接。 */ })
    } else {
      writeLocalValues(props.link.id, values())
    }
    props.onOpenChange(false)
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{props.link.name}</DialogTitle>
        </DialogHeader>
        <form
          class="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void openNow()
          }}
        >
          <For each={(props.link.params ?? [])} keyed={(param) => param.key}>{(param) => (
            <label class="grid gap-1 text-sm">
              <span>
                {param().label || param().key}
                {param().required ? ' *' : ''}
              </span>
              {param().type === 'select' ? (
                <Select value={values()[param().key] ?? ''} onValueChange={(value) => setValues((current) => ({ ...current, [param().key]: value ?? '' }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="选择" />
                  </SelectTrigger>
                  <SelectContent>
                    <For each={param().options} keyed={(option) => option}>{(option) => (
                      <SelectItem value={option()}>
                        {option()}
                      </SelectItem>
                    )}</For>
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  type={param().type === 'number' ? 'number' : 'text'}
                  value={values()[param().key] ?? ''}
                  onValueChange={(inputValue) => setValues((current) => ({ ...current, [param().key]: inputValue }))}
                />
              )}
            </label>
          )}</For>
          <p class="break-all rounded-md bg-muted px-2 py-1.5 text-xs text-muted-foreground">{preview()}</p>
          <DialogFooter>
            <Button type="submit">打开</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
