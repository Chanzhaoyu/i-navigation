import { useMutation, useQuery } from '@tanstack/react-query'
import { ChevronDown, KeyRound, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { AppearanceFields } from '@/components/appearance-fields'
import { ManagementRowActions } from '@/components/management-row-actions'
import { SiteBrandingSection } from '@/components/branding-settings'
import { PasswordForm } from '@/components/password-form'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { defaultAppearance, normalizeAppearance, type Appearance } from '@/lib/appearance'
import { api } from '@/lib/api'
import { queryClient, queryKeys } from '@/lib/query'
import { passwordError } from '@/lib/password'
import type { User } from '@/lib/types'

export function SettingsPage() {
  const registration = useQuery({ queryKey: queryKeys.registration, queryFn: api.registration })
  const users = useQuery({ queryKey: queryKeys.users, queryFn: api.users })
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me })
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [resetting, setResetting] = useState<{ id: number; username: string } | null>(null)
  const [deleting, setDeleting] = useState<User | null>(null)
  const save = useMutation({
    mutationFn: (enabled: boolean) => api.setRegistration(enabled),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.registration })
      toast.success('已更新注册开关')
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const create = useMutation({
    mutationFn: () => {
      const error = passwordError(password)
      if (error) throw new Error(error)
      return api.createUser({ username, password, role: 'user' })
    },
    onSuccess: async () => {
      toast.success('用户已创建')
      setUsername('')
      setPassword('')
      await queryClient.invalidateQueries({ queryKey: queryKeys.users })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div className="flex flex-col gap-6">
      <SiteBrandingSection />
      <SiteThemeSection />
      <section className="interior-panel flex items-center justify-between p-4">
        <div>
          <h2 className="font-medium">允许自行注册</h2>
          <p className="text-sm text-muted-foreground">关掉之后，只有超级管理员能创建账号。</p>
          {registration.isError && (
            <p role="alert" className="mt-1 text-xs text-destructive">暂时无法读取注册开关。</p>
          )}
        </div>
        <Switch
          checked={registration.data?.enabled ?? false}
          disabled={!registration.isSuccess || save.isPending}
          onCheckedChange={(checked) => save.mutate(checked)}
          aria-label="允许自行注册"
        />
      </section>
      <section className="interior-panel flex flex-col gap-3 p-4">
        <h2 className="font-medium">用户</h2>
        {users.isLoading && <p className="text-sm text-muted-foreground" role="status">正在加载用户…</p>}
        {users.isError && (
          <div className="flex flex-wrap items-center gap-2 text-sm" role="alert">
            <p>暂时无法读取用户。</p>
            <Button size="sm" variant="outline" onClick={() => void users.refetch()}>重试</Button>
          </div>
        )}
        <form
          className="grid gap-2 md:grid-cols-[1fr_1fr_auto]"
          onSubmit={(event) => {
            event.preventDefault()
            create.mutate()
          }}
        >
          <Input
            value={username}
            autoComplete="off"
            onChange={(event) => setUsername(event.target.value)}
            placeholder="用户名"
            aria-label="新用户名"
          />
          <Input
            type="password"
            value={password}
            autoComplete="new-password"
            onChange={(event) => setPassword(event.target.value)}
            placeholder="6–72 字节"
            aria-label="新用户密码"
          />
          <Button type="submit" disabled={!username.trim() || !password || create.isPending}>创建用户</Button>
        </form>
        <ul className="management-list">
          {(users.data ?? []).map((user) => (
            <li key={user.id} className="management-list-row">
              <Avatar className="size-9 shrink-0">
                <AvatarFallback className="bg-secondary text-xs font-semibold">
                  {(user.displayName || user.username).slice(0, 1).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{user.displayName || user.username}</p>
                <p className="truncate text-xs text-muted-foreground">@{user.username}</p>
              </div>
              <Badge variant={user.role === 'admin' ? 'default' : 'secondary'} className="shrink-0">
                {user.role === 'admin' ? '超级管理员' : '普通用户'}
              </Badge>
              {user.id === me.data?.id ? (
                <span className="shrink-0 text-xs text-muted-foreground">当前账号</span>
              ) : (
                <ManagementRowActions
                  label={user.username}
                  actions={[
                    { label: '重置密码', icon: KeyRound, onSelect: () => setResetting(user) },
                    ...(user.role !== 'admin'
                      ? [{ label: '删除用户', icon: Trash2, onSelect: () => setDeleting(user), destructive: true }]
                      : []),
                  ]}
                />
              )}
            </li>
          ))}
        </ul>
      </section>
      <AlertDialog open={deleting != null} onOpenChange={(next) => !next && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除用户「{deleting?.username}」？</AlertDialogTitle>
            <AlertDialogDescription>
              他的私人分类、链接、标签、日程、收藏和备注会一起删除，不能恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting == null}
              onClick={() => {
                if (!deleting) return
                void api
                  .deleteUser(deleting.id)
                  .then(async () => {
                    toast.success('用户已删除')
                    setDeleting(null)
                    await queryClient.invalidateQueries({ queryKey: queryKeys.users })
                  })
                  .catch((error: Error) => toast.error(error.message))
              }}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {resetting && (
        <ResetPasswordDialog
          key={resetting.id}
          user={resetting}
          onOpenChange={(open) => !open && setResetting(null)}
        />
      )}
      <section className="interior-panel p-4">
        <h2 className="mb-1 font-medium">管理员密码</h2>
        <p className="mb-4 text-sm text-muted-foreground">修改自己的密码需要验证当前密码。</p>
        <PasswordForm username={me.data?.username} compact />
      </section>
    </div>
  )
}

function ResetPasswordDialog({
  user,
  onOpenChange,
}: {
  user: { id: number; username: string }
  onOpenChange: (open: boolean) => void
}) {
  const [password, setPassword] = useState('')
  const reset = useMutation({
    mutationFn: () => {
      const error = passwordError(password)
      if (error) throw new Error(error)
      return api.resetUserPassword(user.id, password)
    },
    onSuccess: () => {
      toast.success(`已重置 ${user.username} 的密码`)
      onOpenChange(false)
    },
    onError: (error: Error) => toast.error(error.message),
  })
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>重置密码</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            reset.mutate()
          }}
        >
          <p className="text-sm text-muted-foreground">
            为 <strong>{user.username}</strong> 设置一个新密码，对方无需知道旧密码。
          </p>
          <Input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="新密码，6–72 字节"
            aria-label="用户新密码"
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" disabled={reset.isPending}>
              确认重置
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function SiteThemeSection() {
  const [opened, setOpened] = useState(false)
  return (
    <section className="interior-panel p-4 sm:p-5">
      <details
        className="group appearance-details"
        onToggle={(event) => {
          if (event.currentTarget.open) setOpened(true)
        }}
      >
        <summary className="management-panel-heading cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">站点默认外观</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              未设置个人外观的访客会使用这套皮肤、明暗与横幅。展开后修改，点保存才生效。
            </p>
          </div>
          <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <span className="group-open:hidden">展开</span>
            <span className="hidden group-open:inline">收起</span>
            <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
          </span>
        </summary>
        {opened ? <SiteThemeFields /> : null}
      </details>
    </section>
  )
}

function SiteThemeFields() {
  const site = useQuery({ queryKey: queryKeys.siteTheme, queryFn: api.siteTheme })
  const [draft, setDraft] = useState<Appearance | null>(null)
  const look = normalizeAppearance(draft ?? site.data)
  const save = useMutation({
    mutationFn: api.saveSiteTheme,
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKeys.siteTheme, saved)
      setDraft(null)
      toast.success('已保存站点默认外观')
    },
    onError: (error: Error) => toast.error(error.message),
  })

  if (site.isLoading) {
    return <Skeleton className="mt-4 h-56 rounded-xl" />
  }
  if (site.isError) {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm" role="alert">
        <p>暂时无法读取默认外观。</p>
        <Button variant="outline" size="sm" onClick={() => void site.refetch()}>重试</Button>
      </div>
    )
  }
  return (
    <div className="mt-4 border-t border-border/70 pt-4">
      <fieldset disabled={save.isPending} className="min-w-0">
        <legend className="sr-only">默认外观设置</legend>
        <AppearanceFields
          value={look}
          onChange={(patch) => setDraft((current) => ({ ...(current ?? look), ...patch }))}
        />
      </fieldset>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => save.mutate(look)} disabled={!draft || save.isPending}>
          {save.isPending ? '保存中…' : '保存为全站默认'}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setDraft(defaultAppearance)} disabled={save.isPending}>
          载入初始样式
        </Button>
        {draft && (
          <Button size="sm" variant="ghost" onClick={() => setDraft(null)} disabled={save.isPending}>
            撤销未保存的更改
          </Button>
        )}
      </div>
    </div>
  )
}
