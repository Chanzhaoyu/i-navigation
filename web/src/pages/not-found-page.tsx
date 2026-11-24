
import { SiteHeader } from '@/components/site-header'
import { ButtonLink } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <div class="interior min-h-svh">
      <SiteHeader />
      <main class="workspace-frame interior-main mx-auto">
        <div class="interior-panel mx-auto grid max-w-lg justify-items-center gap-4 px-4 py-12 text-center">
          <h1 class="workspace-title">找不到这个页面</h1>
          <ButtonLink href="/">回首页</ButtonLink>
        </div>
      </main>
    </div>
  )
}
