import { X } from 'lucide-react'

import { AppearanceFields } from '@/components/appearance-fields'
import { useTheme } from '@/components/theme-provider'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { defaultAppearance } from '@/lib/appearance'

export function ThemePanel({ open, onOpenChange, restoreFocus }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  restoreFocus: () => void
}) {
  const { setAppearance } = useTheme()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[min(45rem,calc(100dvh-1.5rem))] w-[calc(100%-1.5rem)] max-w-[52rem] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-2xl p-0 sm:w-[calc(100%-3rem)] sm:max-w-[52rem]"
        overlayClassName="bg-black/20 supports-backdrop-filter:backdrop-blur-[2px]"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          restoreFocus()
        }}
      >
        <DialogHeader className="flex-row items-start justify-between gap-3 border-b border-border/70 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 flex-col gap-1">
            <DialogTitle className="text-lg leading-tight font-semibold tracking-tight">外观与配色</DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed">改动即时生效。登录后同步到账号，访客设置保存在当前浏览器。</DialogDescription>
          </div>
          <DialogClose asChild>
            <Button type="button" variant="ghost" size="icon-lg" aria-label="关闭外观"><X aria-hidden /></Button>
          </DialogClose>
        </DialogHeader>
        <div data-slot="appearance-modal-body" className="min-h-0 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
          <AppearanceFields layout="modal" />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border/70 bg-muted/30 px-4 py-3 sm:px-6">
          <Button type="button" variant="outline" onClick={() => setAppearance(defaultAppearance)}>重置为默认</Button>
          <DialogClose asChild><Button type="button">完成</Button></DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  )
}
