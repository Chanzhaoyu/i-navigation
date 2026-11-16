import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { TagDialog } from '@/pages/me-page'
import { AppIcon } from '@/components/site-icon'
import { AppearanceFields } from '@/components/appearance-fields'
import { useTheme } from '@/components/theme-provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { applyAppearance, type Appearance } from '@/lib/appearance'
import { api } from '@/lib/api'
import type { Tag } from '@/lib/types'
import { queryClient } from '@/lib/query'

export function SettingsPage() {
  const registration = useQuery({ queryKey: ['registration'], queryFn: api.registration })
  const users = useQuery({ queryKey: ['users'], queryFn: api.users })
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const save = useMutation({
    mutationFn: (enabled: boolean) => api.setRegistration(enabled),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['registration'] })
      toast.success('已更新注册开关')
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const create = useMutation({
    mutationFn: () => api.createUser({ username, password, role: 'user' }),
    onSuccess: async () => {
      setUsername('')
      setPassword('')
      await queryClient.invalidateQueries({ queryKey: ['users'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SiteThemeSection />
      <section className="flex items-center justify-between rounded-2xl border bg-card p-4">
        <div>
          <h2 className="font-medium">允许自行注册</h2>
          <p className="text-sm text-muted-foreground">关掉之后，只有超级管理员能创建账号。</p>
        </div>
        <Switch
          checked={registration.data?.enabled ?? false}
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
          <Input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="用户名" />
          <Input value={password} onChange={(event) => setPassword(event.target.value)} placeholder="至少 6 位" />
          <Button type="submit">创建用户</Button>
        </form>
        <ul className="text-sm">
          {(users.data ?? []).map((user) => (
            <li key={user.id} className="flex items-center justify-between border-b py-2">
              <span>
                {user.username} · {user.role === 'admin' ? '超级管理员' : '普通用户'}
              </span>
              {user.role !== 'admin' && (
                <button
                  type="button"
                  className="text-destructive"
                  onClick={() => api.deleteUser(user.id).then(() => queryClient.invalidateQueries({ queryKey: ['users'] }))}
                >
                  删除
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function SiteThemeSection() {
  const personal = useTheme()
  const site = useQuery({ queryKey: ['site-theme'], queryFn: api.siteTheme })
  const [draft, setDraft] = useState<Appearance | null>(null)
  useEffect(() => {
    if (site.data && !draft) setDraft(site.data)
  }, [site.data, draft])
  useEffect(() => {
    if (!draft) return
    applyAppearance(draft)
    return () => applyAppearance(personal.appearance)
  }, [draft, personal.appearance])
  const save = useMutation({
    mutationFn: () => api.saveSiteTheme(draft as Appearance),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['site-theme'] })
      toast.success('已保存站点默认外观')
    },
    onError: (error: Error) => toast.error(error.message),
  })
  if (!draft) return null
  return (
    <section className="rounded-2xl border bg-card p-4">
      <h2 className="font-medium">站点默认外观</h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        没有自己保存过外观的访客会看到这份。下面的改动会先出现在当前页面上。
      </p>
      <AppearanceFields
        value={draft}
        onChange={(patch) => setDraft((current) => (current ? { ...current, ...patch } : current))}
      />
      <Button className="mt-4" onClick={() => save.mutate()} disabled={save.isPending}>
        保存为全站默认
      </Button>
    </section>
  )
}

export function TagsAdminPage() {
  const tags = useQuery({ queryKey: ['admin', 'tags'], queryFn: api.adminTags })
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Tag | null>(null)
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="flex justify-end">
        <Button
          onClick={() => {
            setEditing(null)
            setOpen(true)
          }}
        >
          新建公开标签
        </Button>
      </div>
      <ul className="rounded-2xl border bg-card text-sm">
        {(tags.data ?? []).map((tag) => (
          <li key={tag.id} className="flex items-center gap-2 border-b px-4 py-2 last:border-0">
            <AppIcon name={tag.name} icon={tag.icon || 'favicon'} url={tag.url} className="size-7 rounded-lg text-sm" />
            <span>{tag.name}</span>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{tag.url}</span>
            <button
              type="button"
              className="text-sm"
              onClick={() => {
                setEditing(tag)
                setOpen(true)
              }}
            >
              编辑
            </button>
            <button
              type="button"
              className="text-destructive"
              onClick={() => api.deleteAdminTag(tag.id).then(() => queryClient.invalidateQueries({ queryKey: ['admin', 'tags'] }))}
            >
              删除
            </button>
          </li>
        ))}
      </ul>
      <TagDialog open={open} tag={editing} onOpenChange={setOpen} mine={false} />
    </div>
  )
}

export function CalendarAdminPage() {
  const events = useQuery({ queryKey: ['admin', 'events'], queryFn: api.adminEvents })
  const feeds = useQuery({ queryKey: ['feeds'], queryFn: api.feeds })
  const [title, setTitle] = useState('团队例会')
  const [date, setDate] = useState('2026-11-20')
  const [feedName, setFeedName] = useState('一份 ICS')
  const [feedUrl, setFeedUrl] = useState('https://')
  const createEvent = useMutation({
    mutationFn: () =>
      api.createAdminEvent({
        title,
        kind: 'event',
        eventDate: date,
        allDay: true,
        calendar: 'gregorian',
        month: Number(date.slice(5, 7)),
        day: Number(date.slice(8, 10)),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'events'] })
      await queryClient.invalidateQueries({ queryKey: ['calendar'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const createFeed = useMutation({
    mutationFn: () => api.createFeed({ name: feedName, url: feedUrl, kind: 'ics' }),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ['feeds'] }),
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="font-medium">公开日程</h2>
        <form
          className="grid gap-2 md:grid-cols-[1fr_auto_auto]"
          onSubmit={(event) => {
            event.preventDefault()
            createEvent.mutate()
          }}
        >
          <Input value={title} onChange={(event) => setTitle(event.target.value)} />
          <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          <Button type="submit">添加</Button>
        </form>
        <ul className="text-sm">
          {(events.data ?? []).map((event) => (
            <li key={event.id} className="flex justify-between border-b py-2">
              <span>
                {event.title} · {event.eventDate || `${event.calendar} ${event.month}/${event.day}`}
              </span>
              <button type="button" className="text-destructive" onClick={() => api.deleteAdminEvent(event.id)}>
                删除
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="font-medium">订阅</h2>
        <p className="text-sm text-muted-foreground">
          中国节假日默认用 NateScarlet/holiday-cn。也可以再加 ICS 地址。
        </p>
        <form
          className="grid gap-2 md:grid-cols-[1fr_1fr_auto]"
          onSubmit={(event) => {
            event.preventDefault()
            createFeed.mutate()
          }}
        >
          <Input value={feedName} onChange={(event) => setFeedName(event.target.value)} />
          <Input value={feedUrl} onChange={(event) => setFeedUrl(event.target.value)} />
          <Button type="submit">添加 ICS</Button>
        </form>
        <ul className="text-sm">
          {(feeds.data ?? []).map((feed) => (
            <li key={feed.id} className="flex items-center justify-between gap-2 border-b py-2">
              <span className="min-w-0 truncate">
                {feed.name} · {feed.kind}
                {feed.lastError ? ` · ${feed.lastError}` : ''}
              </span>
              <Button size="sm" variant="outline" onClick={() => api.syncFeed(feed.id).then(() => toast.success('已同步'))}>
                同步
              </Button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
