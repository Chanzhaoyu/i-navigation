import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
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
}
