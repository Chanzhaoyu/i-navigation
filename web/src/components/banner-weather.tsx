import { createSignal, createMemo, For } from 'solid-js'
import { useMutation } from '@tanstack/solid-query'
import { CloudSun, MapPin, Search } from '@lucide/solid'

import { toast } from '@/components/ui/toast'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { useAppQuery, queryClient, queryKeys } from '@/lib/query'
import type { WeatherPlace, WidgetPreferences } from '@/lib/types'

export function BannerWeather() {
  const [settingsOpen, setSettingsOpen] = createSignal(false)
  const prefs = useAppQuery(() => ({ queryKey: queryKeys.widgets, queryFn: api.widgetPreferences }))
  const preference = createMemo(() => (prefs.data?.items.find((item) => item.type === 'weather')))
  const enabled = createMemo(() => (preference()?.enabled === true))
  const data = useAppQuery(() => ({
    queryKey: queryKeys.widgetData,
    queryFn: api.widgetData,
    enabled: enabled(),
    refetchInterval: 15 * 60_000,
  }))
  const weather = createMemo(() => (enabled() ? data.data?.weather : null))
  const label = createMemo(() => (prefs.isError || (enabled() && (data.isError || data.data?.weatherError))
    ? '天气暂不可用'
    : prefs.isLoading || enabled() ? '正在加载天气…' : '设置天气地点'))

  return (
    <>
      <button type="button" class="workspace-weather workspace-shortcut" onClick={() => setSettingsOpen(true)} aria-haspopup="dialog">
        <CloudSun class="size-4 shrink-0" aria-hidden="true" />
        {weather() ? (
          <>
            <span class="truncate"><strong>{Math.round(weather()?.temperature ?? 0)}°</strong> · {weather()?.location} · {weather()?.condition}</span>
            <span class="sr-only">，更改天气地点</span>
          </>
        ) : label()}
      </button>
      <Dialog open={settingsOpen()} onOpenChange={setSettingsOpen}>
        <DialogContent class="max-h-[85dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>天气地点</DialogTitle>
            <DialogDescription>选择一个城市，在首页横幅查看当地天气。</DialogDescription>
          </DialogHeader>
          {prefs.isError ? (
            <Button variant="outline" onClick={() => void prefs.refetch()}>重试加载设置</Button>
          ) : prefs.data ? (
            <WeatherLocationForm preferences={prefs.data} onSave={() => setSettingsOpen(false)} />
          ) : <p role="status" class="text-sm text-muted-foreground">正在加载设置…</p>}
        </DialogContent>
      </Dialog>
    </>
  )
}

function WeatherLocationForm(props: { preferences: WidgetPreferences; onSave: () => void }) {
  const savedLocation = createMemo(() => (props.preferences.items.find((item) => item.type === 'weather')?.settings.location))
  const [query, setQuery] = createSignal('')
  const search = useMutation(() => ({ mutationFn: api.searchWeather }))
  const save = useMutation(() => ({
    mutationFn: (place: WeatherPlace) => api.saveWidgetPreferences({
      items: props.preferences.items.map((item) => item.type === 'weather' ? {
        ...item,
        enabled: true,
        settings: { location: placeLabel(place), latitude: place.latitude, longitude: place.longitude },
      } : item),
    }),
    onSuccess: async (saved) => {
      queryClient.setQueryData(queryKeys.widgets, saved)
      props.onSave()
      await queryClient.invalidateQueries({ queryKey: queryKeys.widgetData })
    },
    onError: (error: Error) => toast.error(error.message),
  }))

  function submit(event: SubmitEvent) {
    event.preventDefault()
    const name = query().trim()
    if (name && !search.isPending) search.mutate(name)
  }

  return (
    <div class="space-y-3">
      {savedLocation() && <p class="flex items-center gap-2 text-sm text-muted-foreground"><MapPin aria-hidden="true" class="size-4 shrink-0" />{savedLocation()}</p>}
      <form class="flex gap-2" onSubmit={submit}>
        <Input type="search" aria-label="搜索城市" value={query()} maxlength={64} onValueChange={setQuery} placeholder="例如上海" />
        <Button type="submit" disabled={!query().trim() || search.isPending || save.isPending}><Search aria-hidden="true" />查找</Button>
      </form>
      {search.isPending && <p role="status" class="text-sm text-muted-foreground">正在查找…</p>}
      {search.isError && <p role="alert" class="text-sm text-destructive">{search.error?.message}</p>}
      {search.isSuccess && search.data?.length === 0 && <p role="status" class="text-sm text-muted-foreground">没有找到城市。</p>}
      {search.data && search.data.length > 0 && (
        <ul class="grid gap-1.5">
          <For each={search.data}>{(place) => (
            <li>
              <Button type="button" variant="outline" class="h-auto w-full justify-start whitespace-normal py-2 text-start" disabled={save.isPending} onClick={() => save.mutate(place)}>
                <MapPin aria-hidden="true" />{placeLabel(place)}
              </Button>
            </li>
          )}</For>
        </ul>
      )}
    </div>
  )
}

function placeLabel(place: WeatherPlace) {
  return [...new Set([place.name, place.admin1, place.country].filter(Boolean))].join(' · ')
}
