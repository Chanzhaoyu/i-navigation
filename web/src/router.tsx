import {
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
} from '@tanstack/react-router'

import { getToken } from '@/lib/api'
import { NotFoundPage } from '@/pages/not-found-page'

const AdminLayout = lazyRouteComponent(() => import('@/pages/admin/admin-layout'), 'AdminLayout')
const CalendarAdminPage = lazyRouteComponent(() => import('@/pages/admin/calendar-admin-page'), 'CalendarAdminPage')
const SettingsPage = lazyRouteComponent(() => import('@/pages/admin/settings-page'), 'SettingsPage')
const TagsAdminPage = lazyRouteComponent(() => import('@/pages/admin/tags-admin-page'), 'TagsAdminPage')
const CategoriesPage = lazyRouteComponent(() => import('@/pages/admin/categories-page'), 'CategoriesPage')
const LinksPage = lazyRouteComponent(() => import('@/pages/admin/links-page'), 'LinksPage')
const TransferPage = lazyRouteComponent(() => import('@/pages/admin/transfer-page'), 'TransferPage')
const AppsPage = lazyRouteComponent(() => import('@/pages/apps-page'), 'AppsPage')
const CalendarPage = lazyRouteComponent(() => import('@/pages/calendar-page'), 'CalendarPage')
const HomePage = lazyRouteComponent(() => import('@/pages/home-page'), 'HomePage')
const LoginPage = lazyRouteComponent(() => import('@/pages/login-page'), 'LoginPage')
const MePage = lazyRouteComponent(() => import('@/pages/me-page'), 'MePage')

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
  validateSearch: (search: Record<string, unknown>): { new?: boolean } => ({
    new: search.new === true || search.new === '1' || search.new === 'true' ? true : undefined,
  }),
  component: LinksPage,
})

const transferRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'transfer',
  component: TransferPage,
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
    transferRoute,
    tagsAdminRoute,
    settingsRoute,
    calendarAdminRoute,
  ]),
])

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  defaultNotFoundComponent: NotFoundPage,
  defaultPendingComponent: () => (
    <div className="grid min-h-svh place-items-center text-sm text-muted-foreground">正在打开…</div>
  ),
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
