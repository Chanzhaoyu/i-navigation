import { createMemo } from 'solid-js'

import { useNavigate } from '@solidjs/router'
import { LogOut } from '@lucide/solid'

import { useBranding } from '@/components/branding-provider'
import { AppIcon } from '@/components/site-icon'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { ButtonLink } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { api, clearToken, getToken } from '@/lib/api'
import { useAppQuery, queryClient, queryKeys } from '@/lib/query'

export function UserMenu(props: { prominent?: boolean }) {
  const navigate = useNavigate()
  const branding = useBranding()
  const loggedIn = !!getToken()
  const me = useAppQuery(() => ({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn }))

  if (!loggedIn) {
    return (
      <ButtonLink
        variant={(props.prominent ?? false) ? 'default' : 'outline'}
        size="sm"
        class={
          (props.prominent ?? false)
            ? 'ms-1 rounded-full bg-foreground px-3.5 text-background hover:bg-foreground/85'
            : undefined
        }
        href="/admin/login"
      >
        登录
      </ButtonLink>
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
      navigate('/admin/login')
    }
  }

  const name = createMemo(() => me.data?.username ?? '…')
  const label = createMemo(() => branding.profile.displayName || name())
  return (
    <DropdownMenu>
      <DropdownMenuTrigger type="button" class="rounded-full outline-none" aria-label="账号菜单">
        <Avatar>
          <AvatarFallback>
            {branding.profile.icon ? (
              <AppIcon
                name={label()}
                icon={branding.profile.icon}
                class="size-full rounded-full bg-transparent p-0 text-sm"
              />
            ) : (
              label().slice(0, 1).toUpperCase()
            )}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" class="w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel class="grid">
            <span class="truncate">{label()}</span>
            {label() !== name() && (
              <span class="truncate text-[11px] font-normal text-muted-foreground">@{name()}</span>
            )}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem value="profile" render={(attributes) => <a {...attributes} href="/me" />}>
            我的
          </DropdownMenuItem>
          {me.data?.role === 'admin' && (
            <DropdownMenuItem value="admin" render={(attributes) => <a {...attributes} href="/admin/links" />}>
              管理后台
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem value="logout" onSelect={() => void logout()}>
          <LogOut />
          退出登录
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
