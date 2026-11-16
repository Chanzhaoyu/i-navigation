import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/field'
import { useQuery } from '@tanstack/react-query'

import { ApiError, api, setToken } from '@/lib/api'
import { queryClient } from '@/lib/query'

const schema = z.object({
  username: z.string().trim().min(1, '请填写用户名').max(64, '用户名太长'),
  password: z.string().min(1, '请填写密码').max(128, '密码太长'),
})

type FormValues = z.infer<typeof schema>

export function LoginPage() {
  const navigate = useNavigate()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const registration = useQuery({ queryKey: ['registration'], queryFn: api.registration })
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { username: '', password: '' },
  })

  async function onSubmit(values: FormValues) {
    try {
      const result =
        mode === 'register'
          ? await api.register(values.username, values.password)
          : await api.login(values.username, values.password)
      setToken(result.token)
      await queryClient.invalidateQueries()
      await navigate({ to: result.user.role === 'admin' ? '/admin/links' : '/me' })
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '登录失败')
    }
  }

  return (
    <div className="relative flex min-h-svh items-center justify-center px-4 py-10">
      <div className="bg-dots pointer-events-none fixed inset-0" />
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <Card className="relative w-full max-w-md shadow-lg">
        <CardHeader>
          <Link to="/" className="font-heading text-3xl tracking-tight">
            拾贰
          </Link>
          <CardTitle className="font-heading text-2xl">管理导航</CardTitle>
          <CardDescription>只有管理员可以登录。这里没有公开注册。</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4" onSubmit={form.handleSubmit(onSubmit)}>
            <Field label="用户名" htmlFor="username" error={form.formState.errors.username?.message}>
              <Input
                id="username"
                autoComplete="username"
                aria-invalid={!!form.formState.errors.username}
                {...form.register('username')}
              />
            </Field>
            <Field label="密码" htmlFor="password" error={form.formState.errors.password?.message}>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                aria-invalid={!!form.formState.errors.password}
                {...form.register('password')}
              />
            </Field>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? '请稍候…' : mode === 'register' ? '注册并进入' : '登录'}
            </Button>
            {registration.data?.enabled && (
              <button
                type="button"
                className="text-sm text-muted-foreground underline-offset-4 hover:underline"
                onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
              >
                {mode === 'login' ? '没有账号？注册' : '已有账号？登录'}
              </button>
            )}
            <p className="text-xs text-muted-foreground">
              本地默认账号 admin / admin123，由环境变量 ADMIN_USERNAME 和 ADMIN_PASSWORD 决定。
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
