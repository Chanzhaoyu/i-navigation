import { createSignal } from 'solid-js'
import { useMutation } from '@tanstack/solid-query'

import { toast } from '@/components/ui/toast'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, setToken } from '@/lib/api'
import { passwordError } from '@/lib/password'

export function PasswordForm(props: { username?: string; compact?: boolean }) {
  const [current, setCurrent] = createSignal('')
  const [next, setNext] = createSignal('')
  const [again, setAgain] = createSignal('')
  const save = useMutation(() => ({
    mutationFn: () => {
      const error = passwordError(next())
      if (error) throw new Error(error)
      if (next() !== again()) throw new Error('两次输入的新密码不一致')
      return api.changePassword(current(), next())
    },
    onSuccess: (result) => {
      setToken(result.token)
      setCurrent('')
      setNext('')
      setAgain('')
      toast.success('密码已更新，下次登录请使用新密码')
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  return (
    <form
      class={(props.compact ?? false) ? 'grid gap-3' : 'mx-auto grid max-w-md gap-3'}
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate()
      }}
    >
      {props.username && <p class="text-sm text-muted-foreground">当前账号 {props.username}</p>}
      <Input type="password" autocomplete="current-password" value={current()} onValueChange={setCurrent} placeholder="当前密码" aria-label="当前密码" />
      <Input type="password" autocomplete="new-password" value={next()} onValueChange={setNext} placeholder="新密码，6–72 字节" aria-label="新密码" />
      <Input type="password" autocomplete="new-password" value={again()} onValueChange={setAgain} placeholder="再输入一次" aria-label="确认新密码" />
      <div>
        <Button type="submit" disabled={save.isPending}>更新密码</Button>
      </div>
    </form>
  )
}
