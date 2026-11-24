import { createRouter, intentPreload, useLocation, useNavigate, type RouteSectionProps } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { createEffect, lazy, onSettled } from 'solid-js'

import { getToken } from '@/lib/api'
import { safeRedirect } from '@/lib/redirect'
import { NotFoundPage } from '@/pages/not-found-page'

const AdminLayout = lazy(() => import('@/pages/admin/admin-layout').then((module) => ({ default: module.AdminLayout })))
const LoginPage = lazy(() => import('@/pages/login-page').then((module) => ({ default: module.LoginPage })))
const MePage = lazy(() => import('@/pages/me-page').then((module) => ({ default: module.MePage })))

function RequireSession(props: { children: JSX.Element }) {
  const navigate = useNavigate()
  const location = useLocation()
  if (getToken()) return props.children
  createEffect(
    () => location.pathname + location.search + location.hash,
    (requested) => navigate('/admin/login?' + new URLSearchParams({ redirect: requested }), { replace: true }),
  )
  return null
}

function LoginRoute() {
  const navigate = useNavigate()
  const location = useLocation()
  if (!getToken()) return <LoginPage />
  createEffect(
    () => location.search,
    (search) => {
      const target = new URLSearchParams(search).get('redirect')
      const destination = safeRedirect(target, window.location.origin)
      navigate(destination?.startsWith('/admin/login') ? '/' : destination || '/', { replace: true })
    },
  )
  return null
}

function AdminIndex() {
  const navigate = useNavigate()
  onSettled(() => {
    navigate('/admin/links', { replace: true })
  })
  return null
}

export const Router = createRouter({
  preloadLinks: intentPreload(),
  routes: [
    { path: '/', component: lazy(() => import('@/pages/home-page').then((module) => ({ default: module.HomePage }))) },
    {
      path: '/apps/:toolId?',
      component: lazy(() => import('@/pages/apps-page').then((module) => ({ default: module.AppsPage }))),
    },
    {
      path: '/calendar',
      component: lazy(() => import('@/pages/calendar-page').then((module) => ({ default: module.CalendarPage }))),
    },
    {
      path: '/changelog',
      component: lazy(() => import('@/pages/changelog-page').then((module) => ({ default: module.ChangelogPage }))),
    },
    { path: '/admin/login', component: LoginRoute },
    {
      path: '/me',
      component: () => (
        <RequireSession>
          <MePage />
        </RequireSession>
      ),
    },
    {
      path: '/admin',
      component: (props: RouteSectionProps) => (
        <RequireSession>
          <AdminLayout {...props} />
        </RequireSession>
      ),
      children: [
        { path: '/', component: AdminIndex },
        {
          path: 'links',
          component: lazy(() => import('@/pages/admin/links-page').then((module) => ({ default: module.LinksPage }))),
        },
        {
          path: 'categories',
          component: lazy(() =>
            import('@/pages/admin/categories-page').then((module) => ({ default: module.CategoriesPage })),
          ),
        },
        {
          path: 'tags',
          component: lazy(() =>
            import('@/pages/admin/tags-admin-page').then((module) => ({ default: module.TagsAdminPage })),
          ),
        },
        {
          path: 'calendar',
          component: lazy(() =>
            import('@/pages/admin/calendar-admin-page').then((module) => ({ default: module.CalendarAdminPage })),
          ),
        },
        {
          path: 'changelog',
          component: lazy(() =>
            import('@/pages/admin/changelog-admin-page').then((module) => ({ default: module.ChangelogAdminPage })),
          ),
        },
        {
          path: 'transfer',
          component: lazy(() =>
            import('@/pages/admin/transfer-page').then((module) => ({ default: module.TransferPage })),
          ),
        },
        {
          path: 'settings',
          component: lazy(() =>
            import('@/pages/admin/settings-page').then((module) => ({ default: module.SettingsPage })),
          ),
        },
      ],
    },
    { path: '*404', component: NotFoundPage },
  ],
})
