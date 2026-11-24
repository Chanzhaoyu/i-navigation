import { render } from '@solidjs/web'
import { QueryClientProvider } from '@tanstack/solid-query'
import { Errored, Loading } from 'solid-js'

import { BrandingProvider } from '@/components/branding-provider'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/toast'
import { queryClient } from '@/lib/query'
import { Router } from '@/router'
import './index.css'

render(
  () => (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <BrandingProvider>
          <Errored
            fallback={() => (
              <main class="mx-auto grid min-h-svh max-w-md content-center gap-3 p-6">
                <h1 class="text-xl font-semibold">页面暂时无法打开</h1>
                <p class="text-sm text-muted-foreground">请刷新重试。</p>
                <button class="ui-button w-fit" type="button" onClick={() => window.location.reload()}>
                  刷新页面
                </button>
              </main>
            )}
          >
            <Loading
              fallback={<div class="grid min-h-svh place-items-center text-sm text-muted-foreground">正在打开…</div>}
            >
              <Router />
            </Loading>
          </Errored>
          <Toaster />
        </BrandingProvider>
      </QueryClientProvider>
    </ThemeProvider>
  ),
  document.getElementById('root')!,
)
