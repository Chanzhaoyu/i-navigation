import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { LogOut } from 'lucide-react'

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

export function UserMenu() {
  const navigate = useNavigate()
  const loggedIn = !!getToken()
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn })

  if (!loggedIn) {
    return (
      <Button variant="outline" size="sm" asChild>
        <Link to="/admin/login">登录</Link>
      </Button>
    )
  }

  function logout() {
    clearToken()
    queryClient.clear()
    void navigate({ to: '/admin/login' })
  }

  const name = me.data?.username ?? '…'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="rounded-full outline-none" aria-label="账号菜单">
          <Avatar>
            <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>{name}</DropdownMenuLabel>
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
        <DropdownMenuItem onClick={logout}>
          <LogOut />
          退出登录
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
