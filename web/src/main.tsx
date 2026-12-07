import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { BrandingProvider } from '@/components/branding-provider'
import { ThemeProvider } from '@/components/theme-provider'

import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { queryClient } from '@/lib/query'
import { router } from '@/router'
import './index.css'

const root = document.getElementById('root')!

createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <BrandingProvider>
          <TooltipProvider>
            <RouterProvider router={router} />
            <Toaster position="top-center" />
          </TooltipProvider>
        </BrandingProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
)

requestAnimationFrame(() => {
  requestAnimationFrame(() => document.body.classList.add('app-ready'))
})
