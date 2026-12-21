import { useState } from 'react'
import { toast } from 'sonner'

import { LinkLabel } from '@/components/link-label'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { api, getToken } from '@/lib/api'
import { invalidateNavigation } from '@/lib/query'
import { renderNote } from '@/lib/note'
import type { PublicLink } from '@/lib/types'

export function LinkDrawer({
  link,
  open,
  onOpenChange,
  owned,
  onEdit,
}: {
  link: PublicLink
  open: boolean
  onOpenChange: (open: boolean) => void
  owned: boolean
  onEdit: () => void
}) {
  const [note, setNote] = useState(link.privateNote || '')
  const loggedIn = !!getToken()

  async function saveNote() {
    try {
      await api.savePrivateNote(link.id, note)
      toast.success('备注已保存')
      await invalidateNavigation()
    } catch (error) {
      toast.error((error as Error).message)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="wrap-anywhere">{link.name}</SheetTitle>
          <SheetDescription className="sr-only">链接详情和私人备注</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-6 text-sm">
          <div className="flex gap-2">
            <Badge variant={link.ownerId ? 'secondary' : 'outline'}>{link.ownerId ? '我的' : '公共'}</Badge>
            <LinkLabel label={link.label} color={link.labelColor} />
          </div>
          <p className="text-muted-foreground">{link.description || '没有描述'}</p>
          <section>
            <h3 className="mb-1 font-medium">链接</h3>
            <p className="break-all text-xs text-muted-foreground">{link.url}</p>
          </section>
          {(link.params ?? []).length > 0 && (
            <section>
              <h3 className="mb-1 font-medium">参数</h3>
              <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
                {link.params.map((param) => (
                  <li key={param.key}>
                    {param.label || param.key} · {param.type}
                    {param.required ? ' · 必填' : ''}
                    {param.defaultValue ? ` · 默认 ${param.defaultValue}` : ''}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h3 className="mb-1 font-medium">公开备注</h3>
            {link.publicNote ? (
              <div className="prose-note text-sm" dangerouslySetInnerHTML={{ __html: renderNote(link.publicNote) }} />
            ) : (
              <p className="text-xs text-muted-foreground">没有公开备注。</p>
            )}
          </section>
          <section>
            <h3 className="mb-1 font-medium">我的备注</h3>
            {loggedIn ? (
              <>
                <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={4} placeholder="只有你看得到。支持 **加粗** 和换行。" />
                <Button className="mt-2" size="sm" onClick={() => void saveNote()}>
                  保存备注
                </Button>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">登录后可以写一条只有自己看见的备注。</p>
            )}
          </section>
          {owned && (
            <Button variant="outline" onClick={() => {
              onOpenChange(false)
              onEdit()
            }}>
              编辑这条链接
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
