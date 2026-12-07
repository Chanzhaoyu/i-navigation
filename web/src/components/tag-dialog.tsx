import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { IconPicker, keepIconPickerOpen } from '@/components/icon-picker'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field } from '@/components/field'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { isHttpUrl } from '@/lib/format'
import { invalidateNavigation, queryClient, queryKeys } from '@/lib/query'
import type { Tag } from '@/lib/types'

export function TagDialog({
  open,
  tag,
  onOpenChange,
  mine,
}: {
  open: boolean
  tag: Tag | null
  onOpenChange: (open: boolean) => void
  mine: boolean
}) {
  const [name, setName] = useState(tag?.name ?? '')
  const [url, setUrl] = useState(tag?.url ?? 'https://')
  const [icon, setIcon] = useState(tag?.icon || 'favicon')
  const save = useMutation({
    mutationFn: () => {
      if (!isHttpUrl(url)) throw new Error('请填写以 http:// 或 https:// 开头的链接')
      const input = { name, url, icon }
      if (mine) return tag ? api.updateMyTag(tag.id, input) : api.createMyTag(input)
      return tag ? api.updateAdminTag(tag.id, input) : api.createAdminTag(input)
    },
    onSuccess: async () => {
      toast.success('已保存标签')
      onOpenChange(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.adminTags }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tagsAll }),
        queryClient.invalidateQueries({ queryKey: queryKeys.me }),
        invalidateNavigation(),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        onInteractOutside={keepIconPickerOpen}
        onPointerDownOutside={keepIconPickerOpen}
        onFocusOutside={keepIconPickerOpen}
      >
        <DialogHeader>
          <DialogTitle>{tag ? '编辑标签' : '新建标签'}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate()
          }}
        >
          <Field label="标签名" htmlFor="tag-name">
            <Input id="tag-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="例如 禅道" />
          </Field>
          <Field label="链接" htmlFor="tag-url">
            <Input id="tag-url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" inputMode="url" />
          </Field>
          <Field label="图标" htmlFor="tag-icon">
            <IconPicker id="tag-icon" value={icon} onChange={setIcon} url={url} allowFavicon />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? '保存中…' : '保存'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
