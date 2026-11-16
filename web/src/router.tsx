import {
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
} from '@tanstack/react-router'

import { getToken } from '@/lib/api'
import { AdminLayout } from '@/pages/admin/admin-layout'
import { CalendarAdminPage, SettingsPage, TagsAdminPage } from '@/pages/admin/extra-pages'
import { CategoriesPage } from '@/pages/admin/categories-page'
import { LinksPage } from '@/pages/admin/links-page'
import { AppsPage } from '@/pages/apps-page'
import { CalendarPage } from '@/pages/calendar-page'
import { HomePage } from '@/pages/home-page'
import { LoginPage } from '@/pages/login-page'
import { MePage } from '@/pages/me-page'
import { NotFoundPage } from '@/pages/not-found-page'

const rootRoute = createRootRoute({
  component: () => <Outlet />,
  notFoundComponent: NotFoundPage,
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: HomePage,
})

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin/login',
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const target = typeof search.redirect === 'string' ? search.redirect : ''
    if (target.startsWith('/') && !target.startsWith('//')) return { redirect: target }
    return {}
  },
  beforeLoad: ({ search }) => {
    if (getToken()) throw redirect({ to: search.redirect || '/' })
  },
  component: LoginPage,
})

const appsIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/apps',
  component: AppsPage,
})

const appsToolRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/apps/$toolId',
  component: AppsPage,
})

const calendarRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/calendar',
  component: CalendarPage,
})

const meRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/me',
  beforeLoad: () => {
    if (!getToken()) throw redirect({ to: '/admin/login' })
  },
  component: MePage,
})

const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  beforeLoad: () => {
    if (!getToken()) throw redirect({ to: '/admin/login' })
  },
  component: AdminLayout,
})

const adminIndexRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/admin/links' })
  },
})

const categoriesRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'categories',
  component: CategoriesPage,
})

const linksRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'links',
  component: LinksPage,
})

const tagsAdminRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'tags',
  component: TagsAdminPage,
})

const settingsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'settings',
  component: SettingsPage,
})

const calendarAdminRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'calendar',
  component: CalendarAdminPage,
})

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  appsIndexRoute,
  appsToolRoute,
  calendarRoute,
  meRoute,
  adminRoute.addChildren([
    adminIndexRoute,
    categoriesRoute,
    linksRoute,
    tagsAdminRoute,
    settingsRoute,
    calendarAdminRoute,
  ]),
])

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  defaultNotFoundComponent: NotFoundPage,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
