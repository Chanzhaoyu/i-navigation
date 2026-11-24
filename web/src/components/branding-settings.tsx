import { untrack, Show, createSignal } from 'solid-js'
import { useMutation } from '@tanstack/solid-query'

import { toast } from '@/components/ui/toast'

import { useBranding } from '@/components/branding-provider'
import { IconPicker } from '@/components/icon-picker'
import { AppIcon } from '@/components/site-icon'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { useAppQuery, queryClient, queryKeys } from '@/lib/query'
import type { Branding, User } from '@/lib/types'

const defaultSiteName = '拾贰'

export function SiteBrandingSection() {
  const site = useAppQuery(() => ({ queryKey: queryKeys.siteBranding, queryFn: api.branding }))
  return <Show when={site.data} keyed fallback={<Skeleton class="h-48 rounded-2xl" />}>{(brand) => <SiteBrandingForm initial={brand} />}</Show>
}

function SiteBrandingForm(props: { initial: Branding }) {
  const [name, setName] = createSignal(untrack(() => props.initial.name))
  const [icon, setIcon] = createSignal(untrack(() => props.initial.icon))
  const save = useMutation(() => ({
    mutationFn: () => api.saveBranding({ name: name().trim(), icon: icon() }),
    onSuccess: async (brand) => {
      setName(brand.name)
      setIcon(brand.icon)
      await queryClient.invalidateQueries({ queryKey: queryKeys.siteBranding })
      toast.success('站点名称和图标已更新')
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  const reset = useMutation(() => ({
    mutationFn: api.resetBranding,
    onSuccess: async (brand) => {
      setName(brand.name)
      setIcon(brand.icon)
      await queryClient.invalidateQueries({ queryKey: queryKeys.siteBranding })
      toast.success('已恢复默认品牌')
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  return (
    <section class="rounded-2xl border bg-card p-4">
      <h2 class="font-medium">站点名称与图标</h2>
      <p class="mt-1 mb-4 text-sm text-muted-foreground">
        站点名称也用于浏览器标签。用户可在「我的 → 账号设置」里自定义页面内的名称和图标。
      </p>
      <div class="mb-4 flex items-center gap-3 rounded-xl bg-muted/45 p-3">
        <BrandPreview name={name().trim() || defaultSiteName} icon={icon()} large />
        <span class="ml-auto text-xs text-muted-foreground">实时预览</span>
      </div>
      <form
        class="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate()
        }}
      >
        <label class="grid gap-1.5 text-sm">
          站点名称
          <Input
            value={name()}
            maxlength={32}
            placeholder={`留空则使用「${defaultSiteName}」`}
            onValueChange={setName}
            aria-label="站点名称"
          />
          <span class="text-xs text-muted-foreground">留空保存会恢复默认名称「{defaultSiteName}」。</span>
        </label>
        <div class="grid gap-1.5 text-sm">
          <span>站点图标</span>
          <IconPicker value={icon()} onChange={setIcon} />
          <p class="text-xs text-muted-foreground">可留空，只显示名称。支持图标、表情或上传图片。</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button type="submit" disabled={save.isPending}>
            保存站点品牌
          </Button>
          <Button type="button" variant="outline" disabled={reset.isPending} onClick={() => reset.mutate()}>
            恢复默认品牌
          </Button>
        </div>
      </form>
    </section>
  )
}

export function ProfileBrandingSection() {
  const branding = useBranding()
  const me = useAppQuery(() => ({ queryKey: queryKeys.me, queryFn: api.me }))
  return <Show when={me.data} keyed fallback={<Skeleton class="h-48 rounded-2xl" />}>{(user) => <ProfileBrandingForm initial={user} site={branding.site} />}</Show>
}

function ProfileBrandingForm(props: { initial: User; site: Branding }) {
  const [displayName, setDisplayName] = createSignal(untrack(() => props.initial.displayName))
  const [icon, setIcon] = createSignal(untrack(() => props.initial.icon))
  const save = useMutation(() => ({
    mutationFn: () => api.updateProfile({ displayName: displayName().trim(), icon: icon() }),
    onSuccess: async (user) => {
      await applyProfile(user)
      toast.success('个人品牌已保存')
    },
    onError: (error: Error) => toast.error(error.message),
  }))
  const reset = useMutation(() => ({
    mutationFn: () => api.updateProfile({ displayName: '', icon: '' }),
    onSuccess: async (user) => {
      await applyProfile(user)
      toast.success('已清空个人品牌，恢复站点默认')
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  async function applyProfile(user: Awaited<ReturnType<typeof api.updateProfile>>) {
    setDisplayName(user.displayName)
    setIcon(user.icon)
    queryClient.setQueryData(queryKeys.me, user)
    await queryClient.invalidateQueries({ queryKey: queryKeys.me })
  }

  return (
    <section class="space-y-4">
      <div class="rounded-2xl border bg-card p-4">
        <h2 class="font-medium">我的名称与图标</h2>
        <p class="mt-1 text-sm text-muted-foreground">
          留空就沿用站点默认；填写后只覆盖你自己的页面和登录后的顶栏。
        </p>
        <div class="mt-4 flex flex-wrap gap-3">
          <Preview label="站点默认" name={props.site.name} icon={props.site.icon} />
          <Preview
            label="我的显示"
            name={displayName().trim() || props.site.name}
            icon={icon() || props.site.icon}
          />
        </div>
      </div>
      <form
        class="grid gap-3 rounded-2xl border bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate()
        }}
      >
        <label class="grid gap-1.5 text-sm">
          显示名称
          <Input
            value={displayName()}
            maxlength={32}
            placeholder={`留空则使用「${props.site.name}」`}
            onValueChange={setDisplayName}
            aria-label="个人显示名称"
          />
        </label>
        <div class="grid gap-1.5 text-sm">
          <span>个人图标</span>
          <IconPicker value={icon()} onChange={setIcon} />
        </div>
        <div class="flex items-center gap-2">
          <Button type="submit" disabled={save.isPending}>
            保存个人品牌
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={reset.isPending || (!displayName() && !icon())}
            onClick={() => reset.mutate()}
          >
            清空并恢复默认
          </Button>
        </div>
      </form>
    </section>
  )
}

function Preview(props: { label: string; name: string; icon: string }) {
  return (
    <div class="min-w-44 flex-1 rounded-xl border bg-background/70 p-3">
      <p class="mb-2 text-[11px] text-muted-foreground">{props.label}</p>
      <BrandPreview name={props.name} icon={props.icon} />
    </div>
  )
}

function BrandPreview(props: { name: string; icon: string; large?: boolean }) {
  return (
    <div class="flex items-center gap-2">
      {props.icon && <AppIcon name={props.name} icon={props.icon} class={(props.large ?? false) ? 'size-10 rounded-xl text-lg' : 'size-8 rounded-lg text-base'} />}
      <span class={(props.large ?? false) ? 'truncate font-heading text-2xl tracking-tight' : 'truncate font-heading text-xl tracking-tight'}>
        {props.name}
      </span>
    </div>
  )
}
