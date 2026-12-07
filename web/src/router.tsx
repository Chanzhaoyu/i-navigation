import {
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
} from '@tanstack/react-router'

import { getToken } from '@/lib/api'
import { safeRedirect } from '@/lib/redirect'
import type { MeSection } from '@/pages/me-page'
import { NotFoundPage } from '@/pages/not-found-page'

const AdminLayout = lazyRouteComponent(() => import('@/pages/admin/admin-layout'), 'AdminLayout')
const CalendarAdminPage = lazyRouteComponent(() => import('@/pages/admin/calendar-admin-page'), 'CalendarAdminPage')
const ChangelogAdminPage = lazyRouteComponent(() => import('@/pages/admin/changelog-admin-page'), 'ChangelogAdminPage')
const SettingsPage = lazyRouteComponent(() => import('@/pages/admin/settings-page'), 'SettingsPage')
const TagsAdminPage = lazyRouteComponent(() => import('@/pages/admin/tags-admin-page'), 'TagsAdminPage')
const CategoriesPage = lazyRouteComponent(() => import('@/pages/admin/categories-page'), 'CategoriesPage')
const LinksPage = lazyRouteComponent(() => import('@/pages/admin/links-page'), 'LinksPage')
const TransferPage = lazyRouteComponent(() => import('@/pages/admin/transfer-page'), 'TransferPage')
const AppsPage = lazyRouteComponent(() => import('@/pages/apps-page'), 'AppsPage')
const CalendarPage = lazyRouteComponent(() => import('@/pages/calendar-page'), 'CalendarPage')
const ChangelogPage = lazyRouteComponent(() => import('@/pages/changelog-page'), 'ChangelogPage')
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
    return { redirect: safeRedirect(search.redirect, window.location.origin) }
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

const changelogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/changelog',
  component: ChangelogPage,
})

const meRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/me',
  validateSearch: (search: Record<string, unknown>): { section?: MeSection } => {
    const allowed = ['overview', 'library', 'tags', 'events', 'hidden', 'appearance', 'sessions', 'account']
    return { section: typeof search.section === 'string' && allowed.includes(search.section) ? search.section as MeSection : undefined }
  },
  beforeLoad: ({ location }) => {
    if (!getToken()) throw redirect({ to: '/admin/login', search: { redirect: location.href } })
  },
  component: MePage,
})

const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  beforeLoad: ({ location }) => {
    if (!getToken()) throw redirect({ to: '/admin/login', search: { redirect: location.href } })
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
  validateSearch: (search: Record<string, unknown>): { new?: boolean; category?: number } => {
    const category = Number(search.category)
    return {
      new: search.new === true || search.new === '1' || search.new === 'true' ? true : undefined,
      category: Number.isSafeInteger(category) && category > 0 ? category : undefined,
    }
  },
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

const changelogAdminRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'changelog',
  component: ChangelogAdminPage,
})

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  appsIndexRoute,
  appsToolRoute,
  calendarRoute,
  changelogRoute,
  meRoute,
  adminRoute.addChildren([
    adminIndexRoute,
    categoriesRoute,
    linksRoute,
    transferRoute,
    tagsAdminRoute,
    settingsRoute,
    calendarAdminRoute,
    changelogAdminRoute,
  ]),
])

export const router = createRouter({
  routeTree,
  scrollRestoration: true,
  defaultPreload: 'intent',
  defaultPreloadDelay: 20,
  defaultViewTransition: false,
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
