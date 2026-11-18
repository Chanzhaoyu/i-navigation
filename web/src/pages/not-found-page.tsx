import { Link } from '@tanstack/react-router'

import { SiteHeader } from '@/components/site-header'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <div className="interior min-h-svh">
      <SiteHeader />
      <main className="workspace-frame interior-main mx-auto">
        <div className="interior-panel mx-auto grid max-w-lg justify-items-center gap-4 px-4 py-12 text-center">
          <h1 className="workspace-title">找不到这个页面</h1>
          <Button asChild><Link to="/">回首页</Link></Button>
        </div>
      </main>
    </div>
  )
}
