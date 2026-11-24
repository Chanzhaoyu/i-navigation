import { untrack, createSignal, For } from 'solid-js'
import { toast } from '@/components/ui/toast'

import { LinkLabel } from '@/components/link-label'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { api, getToken } from '@/lib/api'
import { invalidateNavigation } from '@/lib/query'
import { renderNote } from '@/lib/note'
import type { PublicLink } from '@/lib/types'

export function LinkDrawer(props: {
  link: PublicLink
  open: boolean
  onOpenChange: (open: boolean) => void
  owned: boolean
  onEdit: () => void
}) {
  const [note, setNote] = createSignal(untrack(() => props.link.privateNote || ''))
  const loggedIn = !!getToken()

  async function saveNote() {
    try {
      await api.savePrivateNote(props.link.id, note())
      toast.success('备注已保存')
      await invalidateNavigation()
    } catch (error) {
      toast.error((error as Error).message)
    }
  }

  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent class="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{props.link.name}</SheetTitle>
        </SheetHeader>
        <div class="space-y-4 px-4 pb-6 text-sm">
          <div class="flex gap-2">
            <Badge variant={props.link.ownerId ? 'secondary' : 'outline'}>{props.link.ownerId ? '我的' : '公共'}</Badge>
            <LinkLabel label={props.link.label} color={props.link.labelColor} />
          </div>
          <p class="text-muted-foreground">{props.link.description || '没有描述'}</p>
          <section>
            <h3 class="mb-1 font-medium">链接</h3>
            <p class="break-all text-xs text-muted-foreground">{props.link.url}</p>
          </section>
          {(props.link.params ?? []).length > 0 && (
            <section>
              <h3 class="mb-1 font-medium">参数</h3>
              <ul class="space-y-1 text-xs text-muted-foreground">
                <For each={props.link.params} keyed={(param) => param.key}>{(param) => (
                  <li>
                    {param().label || param().key} · {param().type}
                    {param().required ? ' · 必填' : ''}
                    {param().defaultValue ? ` · 默认 ${param().defaultValue}` : ''}
                  </li>
                )}</For>
              </ul>
            </section>
          )}
          <section>
            <h3 class="mb-1 font-medium">公开备注</h3>
            {props.link.publicNote ? (
              <div class="text-sm" innerHTML={renderNote(props.link.publicNote)} />
            ) : (
              <p class="text-xs text-muted-foreground">没有公开备注。</p>
            )}
          </section>
          <section>
            <h3 class="mb-1 font-medium">我的备注</h3>
            {loggedIn ? (
              <>
                <Textarea value={note()} onValueChange={setNote} rows={4} placeholder="只有你看得到。支持 **加粗** 和换行。" />
                <Button class="mt-2" size="sm" onClick={() => void saveNote()}>
                  保存备注
                </Button>
              </>
            ) : (
              <p class="text-xs text-muted-foreground">登录后可以写一条只有自己看见的备注。</p>
            )}
          </section>
          {props.owned && (
            <Button variant="outline" onClick={props.onEdit}>
              编辑这条链接
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
