import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { AppearanceFields } from '@/components/appearance-fields'
import { SiteBrandingSection } from '@/components/branding-settings'
import { PasswordForm } from '@/components/password-form'
import { useTheme } from '@/components/theme-provider'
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
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { applyAppearance, defaultAppearance, type Appearance } from '@/lib/appearance'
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
      setUsername('')
      setPassword('')
      await queryClient.invalidateQueries({ queryKey: queryKeys.users })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SiteBrandingSection />
      <SiteThemeSection />
      <section className="flex items-center justify-between rounded-2xl border bg-card p-4">
        <div>
          <h2 className="font-medium">允许自行注册</h2>
          <p className="text-sm text-muted-foreground">关掉之后，只有超级管理员能创建账号。</p>
        </div>
        <Switch
          checked={registration.data?.enabled ?? false}
          disabled={registration.isLoading || save.isPending}
          onCheckedChange={(checked) => save.mutate(checked)}
          aria-label="允许自行注册"
        />
      </section>
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="font-medium">用户</h2>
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
          <Button type="submit" disabled={create.isPending}>创建用户</Button>
        </form>
        <ul className="text-sm">
          {(users.data ?? []).map((user) => (
            <li key={user.id} className="flex flex-wrap items-center gap-2 border-b py-2">
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{user.displayName || user.username}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  @{user.username} · {user.role === 'admin' ? '超级管理员' : '普通用户'}
                </span>
              </span>
              <div className="ml-auto flex items-center gap-3 text-sm">
                {user.id !== me.data?.id && (
                  <button type="button" className="text-primary" onClick={() => setResetting(user)}>
                    重置密码
                  </button>
                )}
                {user.id === me.data?.id && <span className="text-xs text-muted-foreground">当前账号</span>}
                {user.role !== 'admin' && (
                  <button type="button" className="text-destructive" onClick={() => setDeleting(user)}>
                    删除
                  </button>
                )}
              </div>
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
      <section className="rounded-2xl border bg-card p-4">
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
  const personal = useTheme()
  const site = useQuery({ queryKey: queryKeys.siteTheme, queryFn: api.siteTheme })
  const [draft, setDraft] = useState<Appearance | null>(null)
  const look = draft ?? site.data
  useEffect(() => {
    if (!look) return
    applyAppearance(look)
    return () => applyAppearance(personal.appearance)
  }, [look, personal.appearance])
  const save = useMutation({
    mutationFn: () => api.saveSiteTheme(look as Appearance),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.siteTheme })
      toast.success('已保存站点默认外观')
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const reset = useMutation({
    mutationFn: () => api.saveSiteTheme(defaultAppearance),
    onSuccess: async () => {
      setDraft(defaultAppearance)
      await queryClient.invalidateQueries({ queryKey: queryKeys.siteTheme })
      toast.success('已恢复默认外观')
    },
    onError: (error: Error) => toast.error(error.message),
  })
  if (!look) return null
  return (
    <section className="rounded-2xl border bg-card p-4">
      <h2 className="font-medium">站点默认外观</h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        没有自己保存过外观的访客会看到这份。下面的改动会先出现在当前页面上。
      </p>
      <AppearanceFields
        value={look}
        onChange={(patch) => setDraft((current) => ({ ...(current ?? look), ...patch }))}
      />
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          保存为全站默认
        </Button>
        <Button variant="outline" onClick={() => reset.mutate()} disabled={reset.isPending}>
          恢复默认外观
        </Button>
      </div>
    </section>
  )
}
