import { Link } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="font-heading text-5xl">404</p>
      <p className="text-muted-foreground">这个地址不在拾光里。</p>
      <Button asChild>
        <Link to="/">回首页</Link>
      </Button>
    </div>
  )
}
