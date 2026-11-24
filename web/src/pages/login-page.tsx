import { createSignal } from 'solid-js'

import { useNavigate, useSearchParams } from '@solidjs/router'
import { Eye, EyeOff } from '@lucide/solid'

import { createForm } from '@/lib/form'
import { z } from 'zod'

import { SiteHeader } from '@/components/site-header'
import { BrandLogo } from '@/components/branding-provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError, api, setToken } from '@/lib/api'
import { useAppQuery, queryClient, queryKeys } from '@/lib/query'
import { passwordError } from '@/lib/password'
import { safeRedirect } from '@/lib/redirect'

const loginSchema = z.object({
  username: z.string().trim().min(1, '请填写用户名').max(64, '用户名太长'),
  password: z.string().min(1, '请填写密码').max(128, '密码太长'),
})

const registrationSchema = z.object({
  username: z.string().trim().min(2, '用户名至少 2 个字').max(32, '用户名太长'),
  password: z.string().refine((value) => !passwordError(value), { message: '密码长度需为 6–72 字节（中文通常占 3 字节）' }),
})

type FormValues = z.infer<typeof loginSchema>

export function LoginPage() {
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const [mode, setMode] = createSignal<'login' | 'register'>('login')
  const [showPassword, setShowPassword] = createSignal(false)
  const [formError, setFormError] = createSignal('')
  const registration = useAppQuery(() => ({ queryKey: queryKeys.registration, queryFn: api.registration }))
  const form = createForm<FormValues>({
    schema: () => mode() === 'register' ? registrationSchema : loginSchema,
    initial: () => ({ username: '', password: '' }),
  })

  async function onSubmit(values: FormValues) {
    setFormError('')
    try {
      const result =
        mode() === 'register' ? await api.register(values.username, values.password) : await api.login(values.username, values.password)
      setToken(result.token)
      await queryClient.invalidateQueries()
      const redirectTo = safeRedirect(search.redirect, window.location.origin)
      if (redirectTo) {
        window.location.assign(redirectTo)
        return
      }
      navigate(result.user.role === 'admin' ? '/admin/links' : '/')
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : '登录失败')
    }
  }

  return (
    <div class="interior min-h-svh">
      <SiteHeader />
      <main class="workspace-frame mx-auto">
        <div class="login-layout interior-panel">
          <div class="login-image hidden lg:block" aria-hidden="true" />
          <form
            class="grid w-full max-w-sm gap-4 justify-self-center p-5 sm:p-9"
            onSubmit={form.submit(onSubmit)}
          >
            <div>
              <BrandLogo compassFallback class="mb-5 flex items-center gap-2" textClassName="text-sm font-semibold" />
              <h1 class="workspace-title">{mode() === 'login' ? '登录' : '创建账号'}</h1>
            </div>
            <div class="grid gap-1.5">
              <Label for="username">用户名</Label>
              <Input id="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck={false} aria-invalid={form.errors().username ? 'true' : 'false'} aria-describedby={form.errors().username ? 'username-error' : undefined} {...form.field('username')} />
              {form.errors().username && <p id="username-error" class="text-xs text-destructive" role="alert">{form.errors().username}</p>}
            </div>
            <div class="grid gap-1.5">
              <Label for="password">密码</Label>
              <div class="relative">
                <Input
                  id="password"
                  type={showPassword() ? 'text' : 'password'}
                  autocomplete={mode() === 'login' ? 'current-password' : 'new-password'}
                  aria-invalid={form.errors().password ? 'true' : 'false'}
                  aria-describedby={form.errors().password ? 'password-error' : undefined}
                  class="pr-10"
                  {...form.field('password')}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  class="absolute top-1/2 right-1 -translate-y-1/2"
                  aria-label={showPassword() ? '隐藏密码' : '显示密码'}
                  aria-pressed={(showPassword()) ? 'true' : 'false'}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword() ? <EyeOff /> : <Eye />}
                </Button>
              </div>
              {form.errors().password && <p id="password-error" class="text-xs text-destructive" role="alert">{form.errors().password}</p>}
            </div>
            {formError() && (
              <p class="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                {formError()}
              </p>
            )}
            <Button type="submit" size="lg" disabled={form.submitting()}>
              {form.submitting() ? '请稍候…' : mode() === 'register' ? '注册并进入' : '进入导航'}
            </Button>
            {registration.data?.enabled && (
              <button
                type="button"
                class="mx-auto text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                onClick={() => {
                  setMode(mode() === 'login' ? 'register' : 'login')
                  form.clearErrors()
                  setFormError('')
                }}
              >
                {mode() === 'login' ? '没有账号？注册' : '已有账号？登录'}
              </button>
            )}
          </form>
        </div>
      </main>
    </div>
  )
}
