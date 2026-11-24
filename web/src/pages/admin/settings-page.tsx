import { Show, createSignal, createMemo, For } from 'solid-js'
import { useMutation } from '@tanstack/solid-query'

import { toast } from '@/components/ui/toast'

import { AppearanceFields } from '@/components/appearance-fields'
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
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { defaultAppearance, normalizeAppearance, type Appearance } from '@/lib/appearance'
import { api } from '@/lib/api'
import { useAppQuery, queryClient, queryKeys } from '@/lib/query'
import { passwordError } from '@/lib/password'
import type { User } from '@/lib/types'

export function SettingsPage() {
  const registration = useAppQuery(() => ({ queryKey: queryKeys.registration, queryFn: api.registration }))
  const users = useAppQuery(() => ({ queryKey: queryKeys.users, queryFn: api.users }))
  const me = useAppQuery(() => ({ queryKey: queryKeys.me, queryFn: api.me }))
  const [username, setUsername] = createSignal('')
  const [password, setPassword] = createSignal('')
  const [resetting, setResetting] = createSignal<{ id: number; username: string } | null>(null)
  const [deleting, setDeleting] = createSignal<User | null>(null)
  const save = useMutation(() => ({
    mutationFn: (enabled: boolean) => api.setRegistration(enabled),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.registration })
      toast.success('已更新注册开关')
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  const create = useMutation(() => ({
    mutationFn: () => {
      const error = passwordError(password())
      if (error) throw new Error(error)
      return api.createUser({ username: username(), password: password(), role: 'user' })
    },
    onSuccess: async () => {
      setUsername('')
      setPassword('')
      await queryClient.invalidateQueries({ queryKey: queryKeys.users })
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  return (
    <div class="max-w-3xl space-y-6">
      <SiteBrandingSection />
      <SiteThemeSection />
      <section class="flex items-center justify-between rounded-2xl border bg-card p-4">
        <div>
          <h2 class="font-medium">允许自行注册</h2>
          <p class="text-sm text-muted-foreground">关掉之后，只有超级管理员能创建账号。</p>
        </div>
        <Switch
          checked={registration.data?.enabled ?? false}
          disabled={!registration.isSuccess || save.isPending}
          onCheckedChange={(checked) => save.mutate(checked)}
          aria-label="允许自行注册"
        />
      </section>
      <section class="space-y-3 rounded-2xl border bg-card p-4">
        <h2 class="font-medium">用户</h2>
        {users.isLoading && <p class="text-sm text-muted-foreground" role="status">正在加载用户…</p>}
        {users.isError && (
          <div class="flex flex-wrap items-center gap-2 text-sm" role="alert">
            <p>暂时无法读取用户。</p>
            <Button size="sm" variant="outline" onClick={() => void users.refetch()}>重试</Button>
          </div>
        )}
        <form
          class="grid gap-2 md:grid-cols-[1fr_1fr_auto]"
          onSubmit={(event) => {
            event.preventDefault()
            create.mutate()
          }}
        >
          <Input
            value={username()}
            autocomplete="off"
            onValueChange={setUsername}
            placeholder="用户名"
            aria-label="新用户名"
          />
          <Input
            type="password"
            value={password()}
            autocomplete="new-password"
            onValueChange={setPassword}
            placeholder="6–72 字节"
            aria-label="新用户密码"
          />
          <Button type="submit" disabled={!username().trim() || !password() || create.isPending}>创建用户</Button>
        </form>
        <ul class="text-sm">
          <For each={(users.data ?? [])} keyed={(user) => user.id}>{(user) => (
            <li class="flex flex-wrap items-center gap-2 border-b py-2">
              <span class="min-w-0">
                <span class="block truncate text-sm font-medium">{user().displayName || user().username}</span>
                <span class="block truncate text-xs text-muted-foreground">
                  @{user().username} · {user().role === 'admin' ? '超级管理员' : '普通用户'}
                </span>
              </span>
              <div class="ml-auto flex items-center gap-3 text-sm">
                {user().id !== me.data?.id && (
                  <button type="button" class="text-primary" onClick={() => setResetting(user())}>
                    重置密码
                  </button>
                )}
                {user().id === me.data?.id && <span class="text-xs text-muted-foreground">当前账号</span>}
                {user().role !== 'admin' && (
                  <button type="button" class="text-destructive" onClick={() => setDeleting(user())}>
                    删除
                  </button>
                )}
              </div>
            </li>
          )}</For>
        </ul>
      </section>
      <AlertDialog open={deleting() != null} onOpenChange={(next) => !next && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除用户「{deleting()?.username}」？</AlertDialogTitle>
            <AlertDialogDescription>
              他的私人分类、链接、标签、日程、收藏和备注会一起删除，不能恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting() == null}
              onClick={() => {
                const record = deleting()
                if (!record) return
                void api
                  .deleteUser(record.id)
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
      <Show when={resetting()} keyed>{(user) => (
        <ResetPasswordDialog
          user={user}
          onOpenChange={(open) => !open && setResetting(null)}
        />
        )}</Show>
      <section class="rounded-2xl border bg-card p-4">
        <h2 class="mb-1 font-medium">管理员密码</h2>
        <p class="mb-4 text-sm text-muted-foreground">修改自己的密码需要验证当前密码。</p>
        <PasswordForm username={me.data?.username} compact />
      </section>
    </div>
  )
}

function ResetPasswordDialog(props: {
  user: { id: number; username: string }
  onOpenChange: (open: boolean) => void
}) {
  const [password, setPassword] = createSignal('')
  const reset = useMutation(() => ({
    mutationFn: () => {
      const error = passwordError(password())
      if (error) throw new Error(error)
      return api.resetUserPassword(props.user.id, password())
    },
    onSuccess: () => {
      toast.success(`已重置 ${props.user.username} 的密码`)
      props.onOpenChange(false)
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  return (
    <Dialog open onOpenChange={props.onOpenChange}>
      <DialogContent class="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>重置密码</DialogTitle>
        </DialogHeader>
        <form
          class="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            reset.mutate()
          }}
        >
          <p class="text-sm text-muted-foreground">
            为 <strong>{props.user.username}</strong> 设置一个新密码，对方无需知道旧密码。
          </p>
          <Input
            type="password"
            autocomplete="new-password"
            value={password()}
            onValueChange={setPassword}
            placeholder="新密码，6–72 字节"
            aria-label="用户新密码"
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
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
  const site = useAppQuery(() => ({ queryKey: queryKeys.siteTheme, queryFn: api.siteTheme }))
  const [draft, setDraft] = createSignal<Appearance | null>(null)
  const look = createMemo(() => (normalizeAppearance(draft() ?? site.data)))
  const save = useMutation(() => ({
    mutationFn: api.saveSiteTheme,
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKeys.siteTheme, saved)
      setDraft(null)
      toast.success('已保存站点默认外观')
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  return (
    <section class="interior-panel p-4">
      <h2 class="font-semibold">站点默认外观</h2>
      {site.isLoading ? (
        <p class="mt-2 text-sm text-muted-foreground" role="status">正在加载默认外观…</p>
      ) : site.isError ? (
        <div class="mt-2 flex flex-wrap items-center gap-2 text-sm" role="alert">
          <p>暂时无法读取默认外观。</p>
          <Button variant="outline" size="sm" onClick={() => void site.refetch()}>重试</Button>
        </div>
      ) : (
        <>
          <p class="mt-1 mb-4 text-sm text-muted-foreground">保存后，未设置个人外观的访客会使用这套设置。</p>
          <fieldset disabled={save.isPending}>
            <legend class="sr-only">默认外观设置</legend>
            <AppearanceFields
              value={look()}
              onChange={(patch) => setDraft((current) => ({ ...(current ?? look()), ...patch }))}
            />
          </fieldset>
          <div class="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => save.mutate(look())} disabled={!draft() || save.isPending}>保存为全站默认</Button>
            <Button variant="outline" onClick={() => setDraft(defaultAppearance)} disabled={save.isPending}>载入初始样式</Button>
            {draft() && <Button variant="ghost" onClick={() => setDraft(null)} disabled={save.isPending}>撤销未保存的更改</Button>}
          </div>
        </>
      )}
    </section>
  )
}
