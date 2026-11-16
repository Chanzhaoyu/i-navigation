import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError, api, setToken } from '@/lib/api'
import { queryClient } from '@/lib/query'

const schema = z.object({
  username: z.string().trim().min(2, '用户名至少 2 个字').max(32, '用户名太长'),
  password: z.string().min(6, '密码至少 6 位').max(128, '密码太长'),
})

type FormValues = z.infer<typeof schema>

export function LoginPage() {
  const navigate = useNavigate()
  const search = useSearch({ from: '/admin/login' })
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState('')
  const registration = useQuery({ queryKey: ['registration'], queryFn: api.registration })
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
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
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between bg-zinc-950 p-10 text-zinc-50 lg:flex">
        <Link to="/" className="text-2xl font-semibold tracking-tight">
          拾贰
        </Link>
        <div>
          <p className="max-w-sm text-2xl leading-snug font-medium">把常去的地方，放在顺手的位置。</p>
          <p className="mt-3 max-w-sm text-sm text-zinc-400">导航、日程和应用，都在这一页。</p>
        </div>
        <p className="text-xs text-zinc-500">个人导航</p>
      </div>
      <div className="relative flex items-center justify-center px-6 py-12">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <form className="grid w-full max-w-sm gap-4" onSubmit={form.handleSubmit(onSubmit)}>
          <div>
            <Link to="/" className="text-lg font-semibold tracking-tight lg:hidden">
              拾贰
            </Link>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">{mode === 'login' ? '登录' : '注册'}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{mode === 'login' ? '继续使用你的导航。' : '创建一个自己的导航。'}</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="username">用户名</Label>
            <Input id="username" autoComplete="username" aria-invalid={!!form.formState.errors.username} {...form.register('username')} />
            {form.formState.errors.username && <p className="text-xs text-destructive">{form.formState.errors.username.message}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="password">密码</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                aria-invalid={!!form.formState.errors.password}
                className="pr-10"
                {...form.register('password')}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="absolute top-1/2 right-1 -translate-y-1/2"
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </Button>
            </div>
            {form.formState.errors.password && <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>}
          </div>
          {formError && <p className="text-sm text-destructive">{formError}</p>}
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? '请稍候…' : mode === 'register' ? '注册并进入' : '登录'}
          </Button>
          {registration.data?.enabled && (
            <button
              type="button"
              className="text-sm text-muted-foreground underline-offset-4 hover:underline"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login')
                setFormError('')
              }}
            >
              {mode === 'login' ? '没有账号？注册' : '已有账号？登录'}
            </button>
          )}
        </form>
      </div>
    </div>
  )
}
