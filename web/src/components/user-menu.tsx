import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { LogOut } from 'lucide-react'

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

export function UserMenu({ prominent = false }: { prominent?: boolean }) {
  const navigate = useNavigate()
  const branding = useBranding()
  const loggedIn = !!getToken()
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn })

  if (!loggedIn) {
    return (
      <Button variant={prominent ? 'default' : 'outline'} size="sm" className={prominent ? 'ms-1 h-9 rounded-full bg-foreground px-3.5 text-background hover:bg-foreground/85' : undefined} asChild>
        <Link to="/admin/login">登录</Link>
      </Button>
    )
  }

  async function logout() {
    try {
      await api.logout()
    } catch {
    } finally {
      clearToken()
      queryClient.clear()
      await navigate({ to: '/admin/login' })
    }
  }

  const name = me.data?.username ?? '…'
  const label = branding.profile.displayName || name
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="rounded-full outline-none ring-offset-2 ring-offset-background transition focus-visible:ring-2 focus-visible:ring-ring" aria-label="账号菜单">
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
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel className="grid">
          <span className="truncate">{label}</span>
          {label !== name && <span className="truncate text-[12.5px] font-normal text-muted-foreground">@{name}</span>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/me">我的</Link>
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
