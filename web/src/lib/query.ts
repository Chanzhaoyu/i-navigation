import { QueryClient } from '@tanstack/react-query'

import { ApiError } from './api.ts'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false
        return failureCount < 1
      },
      staleTime: 10_000,
      refetchOnWindowFocus: false,
    },
  },
})

export const queryKeys = {
  navigation: ['navigation'] as const,
  categories: ['categories'] as const,
  links: ['links'] as const,
  linksByCategory: (id: number) => ['links', id] as const,
  me: ['me'] as const,
  meCategories: ['me', 'categories'] as const,
  meLinks: ['me', 'links'] as const,
  meTags: ['me', 'tags'] as const,
  meEvents: ['me', 'events'] as const,
  meCatalog: ['me', 'catalog'] as const,
  meHidden: ['me', 'hidden'] as const,
  sessions: ['me', 'sessions'] as const,
  siteBranding: ['site-branding'] as const,
  siteTheme: ['site-theme'] as const,
  registration: ['registration'] as const,
  users: ['users'] as const,
  adminTags: ['admin', 'tags'] as const,
  adminEvents: ['admin', 'events'] as const,
  feeds: ['feeds'] as const,
  calendarAll: ['calendar'] as const,
  calendar: (year: number, loggedIn: boolean) => ['calendar', year, loggedIn] as const,
  tagsAll: ['tags'] as const,
  tags: (loggedIn: boolean) => ['tags', loggedIn] as const,
  favorites: ['favorites'] as const,
  widgets: ['widgets'] as const,
  widgetData: ['widgets', 'data'] as const,
  countdowns: ['countdowns'] as const,
  changelog: ['changelog'] as const,
  adminChangelog: ['admin', 'changelog'] as const,
  compressStatus: ['tools', 'compress', 'status'] as const,
  poetry: ['poetry'] as const,
}

// 首页组件包含链接与参数快照，导航变更时必须一起失效。
export function invalidateNavigation() {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.navigation }),
    queryClient.invalidateQueries({ queryKey: queryKeys.widgetData }),
  ])
}
