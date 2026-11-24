import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { AppearanceFields } from '@/components/appearance-fields'
import { useTheme } from '@/components/theme-provider'
import { Button } from '@/components/ui/button'
import { defaultAppearance } from '@/lib/appearance'

export function ThemePanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>外观</SheetTitle>
          <SheetDescription>改动会立刻出现在页面上。登录后记在账号里，否则只留在这台浏览器。</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          <AppearanceFields />
          <ResetButton />
        </div>
      </SheetContent>
    </Sheet>
  )
}

function ResetButton() {
  const { setAppearance } = useTheme()
  return (
    <Button type="button" variant="outline" className="w-full" onClick={() => setAppearance(defaultAppearance)}>
      重置为默认
    </Button>
  )
}
