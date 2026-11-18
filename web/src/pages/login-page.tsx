import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { SiteHeader } from '@/components/site-header'
import { BrandLogo } from '@/components/branding-provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError, api, setToken } from '@/lib/api'
import { queryClient, queryKeys } from '@/lib/query'
import { passwordError } from '@/lib/password'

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
  const search = useSearch({ from: '/admin/login' })
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState('')
  const registration = useQuery({ queryKey: queryKeys.registration, queryFn: api.registration })
  const form = useForm<FormValues>({
    resolver: zodResolver(mode === 'register' ? registrationSchema : loginSchema),
    defaultValues: { username: '', password: '' },
  })

  async function onSubmit(values: FormValues) {
    setFormError('')
    try {
      const result =
        mode === 'register' ? await api.register(values.username, values.password) : await api.login(values.username, values.password)
      setToken(result.token)
      await queryClient.invalidateQueries()
      if (search.redirect) {
        window.location.assign(search.redirect)
        return
      }
      await navigate({ to: result.user.role === 'admin' ? '/admin/links' : '/' })
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : '登录失败')
    }
  }

  return (
    <div className="interior min-h-svh">
      <SiteHeader />
      <main className="workspace-frame mx-auto">
        <div className="login-layout interior-panel">
          <div className="login-image hidden lg:block" aria-hidden="true" />
          <form
            className="grid w-full max-w-sm gap-4 justify-self-center p-5 sm:p-9"
            onSubmit={form.handleSubmit(onSubmit)}
          >
            <div>
              <BrandLogo compassFallback className="mb-5 flex items-center gap-2" textClassName="text-sm font-semibold" />
              <h1 className="workspace-title">{mode === 'login' ? '登录' : '创建账号'}</h1>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="username">用户名</Label>
              <Input id="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!!form.formState.errors.username} aria-describedby={form.formState.errors.username ? 'username-error' : undefined} {...form.register('username')} />
              {form.formState.errors.username && <p id="username-error" className="text-xs text-destructive" role="alert">{form.formState.errors.username.message}</p>}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="password">密码</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  aria-invalid={!!form.formState.errors.password}
                  aria-describedby={form.formState.errors.password ? 'password-error' : undefined}
                  className="pr-10"
                  {...form.register('password')}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="absolute top-1/2 right-1 -translate-y-1/2"
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </Button>
              </div>
              {form.formState.errors.password && <p id="password-error" className="text-xs text-destructive" role="alert">{form.formState.errors.password.message}</p>}
            </div>
            {formError && (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                {formError}
              </p>
            )}
            <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? '请稍候…' : mode === 'register' ? '注册并进入' : '进入导航'}
            </Button>
            {registration.data?.enabled && (
              <button
                type="button"
                className="mx-auto text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login')
                  form.clearErrors()
                  setFormError('')
                }}
              >
                {mode === 'login' ? '没有账号？注册' : '已有账号？登录'}
              </button>
            )}
          </form>
        </div>
      </main>
    </div>
  )
}
