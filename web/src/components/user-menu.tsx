import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { LogOut, Sparkles } from 'lucide-react'

import { useBranding } from '@/components/branding-provider'
import { AppIcon } from '@/components/site-icon'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { api, clearToken, getToken } from '@/lib/api'
import { queryClient, queryKeys } from '@/lib/query'
import { requestWidgetSettings } from '@/lib/widget-settings'

export function UserMenu() {
  const navigate = useNavigate()
  const branding = useBranding()
  const loggedIn = !!getToken()
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn })

  if (!loggedIn) {
    return (
      <Button variant="outline" size="sm" asChild>
        <Link to="/admin/login">登录</Link>
      </Button>
    )
  }

  async function logout() {
    try {
      await api.logout()
    } catch {
      /* 服务端不可达时仍然清掉本地 token，不能把用户困在已失效的页面里。 */
    } finally {
      clearToken()
      queryClient.clear()
      await navigate({ to: '/admin/login' })
    }
  }

  async function openWidgets() {
    await navigate({ to: '/' })
    requestWidgetSettings()
  }

  const name = me.data?.username ?? '…'
  const label = branding.profile.displayName || name
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="rounded-full outline-none" aria-label="账号菜单">
          <Avatar>
            <AvatarFallback>
              {branding.profile.icon ? (
                <AppIcon name={label} icon={branding.profile.icon} className="size-full rounded-full bg-transparent p-0 text-sm" />
              ) : (
                label.slice(0, 1).toUpperCase()
              )}
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel className="grid">
          <span className="truncate">{label}</span>
          {label !== name && <span className="truncate text-[11px] font-normal text-muted-foreground">@{name}</span>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/me">我的</Link>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void openWidgets()}>
          <Sparkles />
          首页组件
        </DropdownMenuItem>
        {me.data?.role === 'admin' && (
          <DropdownMenuItem asChild>
            <Link to="/admin/links">管理后台</Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void logout()}>
          <LogOut />
          退出登录
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
