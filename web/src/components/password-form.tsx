import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, setToken } from '@/lib/api'
import { passwordError } from '@/lib/password'

export function PasswordForm({ username, compact = false }: { username?: string; compact?: boolean }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const save = useMutation({
    mutationFn: () => {
      const error = passwordError(next)
      if (error) throw new Error(error)
      if (next !== again) throw new Error('两次输入的新密码不一致')
      return api.changePassword(current, next)
    },
    onSuccess: (result) => {
      setToken(result.token)
      setCurrent('')
      setNext('')
      setAgain('')
      toast.success('密码已更新，下次登录请使用新密码')
    },
    onError: (error: Error) => toast.error(error.message),
  })
  return (
    <form
      className={compact ? 'grid gap-3' : 'mx-auto grid max-w-md gap-3'}
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate()
      }}
    >
      {username && <p className="text-sm text-muted-foreground">当前账号 {username}</p>}
      <Input type="password" autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} placeholder="当前密码" aria-label="当前密码" />
      <Input type="password" autoComplete="new-password" value={next} onChange={(event) => setNext(event.target.value)} placeholder="新密码，6–72 字节" aria-label="新密码" />
      <Input type="password" autoComplete="new-password" value={again} onChange={(event) => setAgain(event.target.value)} placeholder="再输入一次" aria-label="确认新密码" />
      <div>
        <Button type="submit" disabled={save.isPending}>更新密码</Button>
      </div>
    </form>
  )
}
