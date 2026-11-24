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

export function ThemePanel(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent class="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>外观</SheetTitle>
          <SheetDescription>改动会立刻出现在页面上。登录后记在账号里，否则只留在这台浏览器。</SheetDescription>
        </SheetHeader>
        <div class="space-y-4 px-4 pb-6">
          <AppearanceFields />
          <ResetButton />
        </div>
      </SheetContent>
    </Sheet>
  )
}

function ResetButton() {
  const theme = useTheme()
  return (
    <Button type="button" variant="outline" class="w-full" onClick={() => theme.setAppearance(defaultAppearance)}>
      重置为默认
    </Button>
  )
}
