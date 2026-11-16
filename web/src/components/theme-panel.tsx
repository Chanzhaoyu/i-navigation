import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { AppearanceFields } from '@/components/appearance-fields'

export function ThemePanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>外观</SheetTitle>
          <SheetDescription>改动会立刻出现在页面上。登录后记在账号里，否则只留在这台浏览器。</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          <AppearanceFields />
        </div>
      </SheetContent>
    </Sheet>
  )
}
