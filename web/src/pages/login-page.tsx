import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { CalendarDays, Compass, Eye, EyeOff, LayoutGrid, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { ThemeToggle } from '@/components/theme-toggle'
import { BrandLogo, useBranding } from '@/components/branding-provider'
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
  const branding = useBranding()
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
    <div className="grid min-h-svh lg:grid-cols-[1.08fr_0.92fr]">
      <div className="relative hidden overflow-hidden bg-zinc-950 p-10 text-zinc-50 lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              'radial-gradient(60rem 35rem at 8% 8%, rgb(37 99 235 / 38%), transparent 55%), radial-gradient(38rem 30rem at 88% 86%, rgb(124 58 237 / 30%), transparent 58%)',
          }}
          aria-hidden
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{
            backgroundImage:
              'linear-gradient(rgb(255 255 255 / 34%) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / 34%) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'linear-gradient(to bottom, black, transparent 80%)',
          }}
          aria-hidden
        />
        <div className="pointer-events-none absolute -right-20 top-1/4 size-72 rounded-full border border-white/10" aria-hidden />
        <div className="pointer-events-none absolute -right-10 top-[30%] size-48 rounded-full border border-white/10" aria-hidden />
        <Link to="/" className="relative z-10 inline-flex w-fit" aria-label="返回首页">
          <BrandLogo
            iconClassName="size-10 rounded-xl bg-white/10 text-lg text-white ring-1 ring-white/15"
            textClassName="truncate font-heading text-2xl tracking-tight text-white"
          />
        </Link>
        <div className="relative z-10 max-w-lg">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/6 px-3 py-1 text-xs text-zinc-300 backdrop-blur">
            <Sparkles className="size-3.5" />
            安静、顺手的个人空间
          </div>
          <p className="max-w-md font-heading text-4xl leading-[1.15] tracking-tight text-balance">
            把常去的地方，
            <br />
            放在顺手的位置。
          </p>
          <p className="mt-5 max-w-md text-sm leading-6 text-zinc-400">
            {branding.name} 把导航、日程和工具收在同一页。登录后，私人链接、外观和待办会跟着账号走。
          </p>
          <div className="mt-8 grid max-w-md grid-cols-3 gap-2">
            {[
              { icon: Compass, title: '导航', detail: '一页直达' },
              { icon: CalendarDays, title: '日程', detail: '不再错过' },
              { icon: LayoutGrid, title: '工具', detail: '随手可用' },
            ].map((feature) => (
              <div key={feature.title} className="rounded-2xl border border-white/10 bg-white/5.5 p-3 backdrop-blur">
                <feature.icon className="mb-3 size-4 text-zinc-300" />
                <p className="text-sm font-medium">{feature.title}</p>
                <p className="mt-0.5 text-[11px] text-zinc-500">{feature.detail}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="relative z-10 text-xs text-zinc-500">你的数据只属于你 · 登录后同步</p>
      </div>
      <div className="relative flex items-center justify-center px-5 py-12 sm:px-8">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <form
          className="grid w-full max-w-sm gap-4 rounded-3xl border bg-card/90 p-6 shadow-[0_24px_80px_-32px_rgb(0_0_0/0.35)] backdrop-blur-xl sm:p-8"
          onSubmit={form.handleSubmit(onSubmit)}
        >
          <div>
            <Link to="/" className="mb-7 inline-flex lg:hidden" aria-label="返回首页">
              <BrandLogo textClassName="truncate font-heading text-xl tracking-tight" />
            </Link>
            <h1 className="font-heading text-3xl tracking-tight">{mode === 'login' ? '欢迎回来' : '建立你的导航'}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {mode === 'login' ? '继续使用你的书签、日程和私人设置。' : '创建一个只属于你的安静角落。'}
            </p>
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
          <p className="text-center text-[11px] text-muted-foreground">私有内容仅对当前账号可见</p>
        </form>
      </div>
    </div>
  )
}
