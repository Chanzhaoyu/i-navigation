import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { useBranding } from '@/components/branding-provider'
import { ConfirmDelete } from '@/components/confirm-delete'
import { IconPicker } from '@/components/icon-picker'
import { AppIcon } from '@/components/site-icon'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { queryClient, queryKeys } from '@/lib/query'
import type { Branding, User } from '@/lib/types'

const defaultSiteName = '拾贰'

export function SiteBrandingSection() {
  const site = useQuery({ queryKey: queryKeys.siteBranding, queryFn: api.branding })
  if (site.isError) {
    return (
      <div className="rounded-2xl border bg-card p-4" role="alert">
        <p className="text-sm text-muted-foreground">暂时无法读取站点品牌。</p>
        <Button variant="outline" className="mt-3" onClick={() => void site.refetch()}>重试</Button>
      </div>
    )
  }
  if (!site.data) return <Skeleton className="h-48 rounded-2xl" />
  return <SiteBrandingForm key={`${site.data.name}-${site.data.icon}`} initial={site.data} />
}

function SiteBrandingForm({ initial }: { initial: Branding }) {
  const [name, setName] = useState(initial.name)
  const [icon, setIcon] = useState(initial.icon)
  const [confirmReset, setConfirmReset] = useState(false)
  const save = useMutation({
    mutationFn: () => api.saveBranding({ name: name.trim(), icon }),
    onSuccess: async (brand) => {
      setName(brand.name)
      setIcon(brand.icon)
      await queryClient.invalidateQueries({ queryKey: queryKeys.siteBranding })
      toast.success('站点名称和图标已更新')
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const reset = useMutation({
    mutationFn: api.resetBranding,
    onSuccess: async (brand) => {
      setName(brand.name)
      setIcon(brand.icon)
      await queryClient.invalidateQueries({ queryKey: queryKeys.siteBranding })
      toast.success('已恢复默认品牌')
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <section className="rounded-2xl border bg-card p-4">
      <h2 className="font-medium">站点名称与图标</h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        站点名称也用于浏览器标签。用户可在「我的 → 账号设置」里自定义页面内的名称和图标。
      </p>
      <div className="mb-4 flex items-center gap-3 rounded-xl bg-muted/45 p-3">
        <BrandPreview name={name.trim() || defaultSiteName} icon={icon} large />
        <span className="ml-auto text-xs text-muted-foreground">实时预览</span>
      </div>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate()
        }}
      >
        <label className="grid gap-1.5 text-sm">
          站点名称
          <Input
            value={name}
            maxLength={32}
            placeholder={`留空则使用「${defaultSiteName}」`}
            onChange={(event) => setName(event.target.value)}
            aria-label="站点名称"
          />
          <span className="text-xs text-muted-foreground">留空保存会恢复默认名称「{defaultSiteName}」。</span>
        </label>
        <div className="grid gap-1.5 text-sm">
          <span>站点图标</span>
          <IconPicker value={icon} onChange={setIcon} />
          <p className="text-xs text-muted-foreground">可留空，只显示名称。支持图标、表情或上传图片。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={save.isPending || (name.trim() === initial.name && icon === initial.icon)}>
            保存站点品牌
          </Button>
          <Button type="button" variant="outline" disabled={reset.isPending} onClick={() => setConfirmReset(true)}>
            恢复默认品牌
          </Button>
        </div>
      </form>
      <ConfirmDelete
        open={confirmReset}
        title="恢复默认品牌？"
        description="站点名称会恢复为「拾贰」，图标会恢复默认。所有访客都会立即看到变化，不能撤销。"
        confirmLabel="恢复默认"
        onOpenChange={setConfirmReset}
        onConfirm={() => {
          setConfirmReset(false)
          reset.mutate()
        }}
      />
    </section>
  )
}

export function ProfileBrandingSection() {
  const branding = useBranding()
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me })
  if (me.isError) {
    return (
      <div className="rounded-2xl border bg-card p-4" role="alert">
        <p className="text-sm text-muted-foreground">暂时无法读取个人品牌。</p>
        <Button variant="outline" className="mt-3" onClick={() => void me.refetch()}>重试</Button>
      </div>
    )
  }
  if (!me.data) return <Skeleton className="h-48 rounded-2xl" />
  return <ProfileBrandingForm key={me.data.id} initial={me.data} site={branding.site} />
}

function ProfileBrandingForm({ initial, site }: { initial: User; site: Branding }) {
  const [displayName, setDisplayName] = useState(initial.displayName)
  const [icon, setIcon] = useState(initial.icon)
  const save = useMutation({
    mutationFn: () => api.updateProfile({ displayName: displayName.trim(), icon }),
    onSuccess: async (user) => {
      await applyProfile(user)
      toast.success('个人品牌已保存')
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const reset = useMutation({
    mutationFn: () => api.updateProfile({ displayName: '', icon: '' }),
    onSuccess: async (user) => {
      await applyProfile(user)
      toast.success('已清空个人品牌，恢复站点默认')
    },
    onError: (error: Error) => toast.error(error.message),
  })

  async function applyProfile(user: Awaited<ReturnType<typeof api.updateProfile>>) {
    setDisplayName(user.displayName)
    setIcon(user.icon)
    queryClient.setQueryData(queryKeys.me, user)
    await queryClient.invalidateQueries({ queryKey: queryKeys.me })
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="rounded-2xl border bg-card p-4">
        <h2 className="font-medium">我的名称与图标</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          留空就沿用站点默认；填写后只覆盖你自己的页面和登录后的顶栏。
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Preview label="站点默认" name={site.name} icon={site.icon} />
          <Preview
            label="我的显示"
            name={displayName.trim() || site.name}
            icon={icon || site.icon}
          />
        </div>
      </div>
      <form
        className="grid gap-3 rounded-2xl border bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate()
        }}
      >
        <label className="grid gap-1.5 text-sm">
          显示名称
          <Input
            value={displayName}
            maxLength={32}
            placeholder={`留空则使用「${site.name}」`}
            onChange={(event) => setDisplayName(event.target.value)}
            aria-label="个人显示名称"
          />
        </label>
        <div className="grid gap-1.5 text-sm">
          <span>个人图标</span>
          <IconPicker value={icon} onChange={setIcon} />
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={save.isPending || (displayName === initial.displayName && icon === initial.icon)}>
            保存个人品牌
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={reset.isPending || (!displayName && !icon)}
            onClick={() => reset.mutate()}
          >
            清空并恢复默认
          </Button>
        </div>
      </form>
    </section>
  )
}

function Preview({ label, name, icon }: { label: string; name: string; icon: string }) {
  return (
    <div className="min-w-44 flex-1 rounded-xl border bg-background/70 p-3">
      <p className="mb-2 text-[12.5px] text-muted-foreground">{label}</p>
      <BrandPreview name={name} icon={icon} />
    </div>
  )
}

function BrandPreview({ name, icon, large = false }: { name: string; icon: string; large?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      {icon && <AppIcon name={name} icon={icon} className={large ? 'size-10 rounded-xl text-lg' : 'size-8 rounded-lg text-base'} />}
      <span className={large ? 'truncate font-heading text-2xl tracking-tight' : 'truncate font-heading text-xl tracking-tight'}>
        {name}
      </span>
    </div>
  )
}
