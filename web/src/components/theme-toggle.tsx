import { createMemo } from 'solid-js'
import { Moon, Sun } from '@lucide/solid'
import { useTheme } from '@/components/theme-provider'

import { Button } from '@/components/ui/button'

export function ThemeToggle() {
  const theme = useTheme()
  const dark = createMemo(() => (theme.resolvedTheme === 'dark'))
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={dark() ? '切换到浅色' : '切换到深色'}
      onClick={() => theme.setTheme(dark() ? 'light' : 'dark')}
    >
      {dark() ? <Sun /> : <Moon />}
    </Button>
  )
}
