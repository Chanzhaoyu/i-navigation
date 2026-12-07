import { useMutation, useQuery } from '@tanstack/react-query'
import { CloudSun, MapPin, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { queryClient, queryKeys } from '@/lib/query'
import type { WeatherPlace, WidgetPreferences } from '@/lib/types'

export function BannerWeather() {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const prefs = useQuery({ queryKey: queryKeys.widgets, queryFn: api.widgetPreferences })
  const preference = prefs.data?.items.find((item) => item.type === 'weather')
  const enabled = preference?.enabled === true
  const data = useQuery({
    queryKey: queryKeys.widgetData,
    queryFn: api.widgetData,
    enabled,
    refetchInterval: 15 * 60_000,
  })
  const weather = enabled ? data.data?.weather : null
  const label = prefs.isError || (enabled && (data.isError || data.data?.weatherError))
    ? '天气暂不可用'
    : prefs.isLoading || enabled ? '正在加载天气…' : '设置天气地点'

  return (
    <>
      <button type="button" className="workspace-weather" onClick={() => setSettingsOpen(true)} aria-haspopup="dialog" title={weather?.location}>
        <CloudSun className="size-4 shrink-0" aria-hidden />
        {weather ? (
          <>
            <span>{weather.location.split(' · ', 1)[0]} <strong>{Math.round(weather.temperature)}°</strong> {weather.condition}</span>
            <span className="sr-only">，更改天气地点</span>
          </>
        ) : label}
      </button>
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>天气地点</DialogTitle>
            <DialogDescription>选择一个城市，在首页横幅查看当地天气。</DialogDescription>
          </DialogHeader>
          {prefs.isError ? (
            <Button variant="outline" onClick={() => void prefs.refetch()}>重试加载设置</Button>
          ) : prefs.data ? (
            <WeatherLocationForm preferences={prefs.data} onSave={() => setSettingsOpen(false)} />
          ) : <p role="status" className="text-sm text-muted-foreground">正在加载设置…</p>}
        </DialogContent>
      </Dialog>
    </>
  )
}

function WeatherLocationForm({ preferences, onSave }: { preferences: WidgetPreferences; onSave: () => void }) {
  const savedLocation = preferences.items.find((item) => item.type === 'weather')?.settings.location
  const [query, setQuery] = useState('')
  const search = useMutation({ mutationFn: api.searchWeather })
  const save = useMutation({
    mutationFn: (place: WeatherPlace) => api.saveWidgetPreferences({
      items: preferences.items.map((item) => item.type === 'weather' ? {
        ...item,
        enabled: true,
        settings: { location: placeLabel(place), latitude: place.latitude, longitude: place.longitude },
      } : item),
    }),
    onSuccess: async (saved) => {
      queryClient.setQueryData(queryKeys.widgets, saved)
      onSave()
      await queryClient.invalidateQueries({ queryKey: queryKeys.widgetData })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = query.trim()
    if (name && !search.isPending) search.mutate(name)
  }

  return (
    <div className="flex flex-col gap-3">
      {savedLocation && <p className="flex items-center gap-2 text-sm text-muted-foreground"><MapPin aria-hidden className="size-4 shrink-0" />{savedLocation}</p>}
      <form className="flex gap-2" onSubmit={submit}>
        <Input type="search" aria-label="搜索城市" value={query} maxLength={64} onChange={(event) => setQuery(event.target.value)} placeholder="例如上海" />
        <Button type="submit" disabled={!query.trim() || search.isPending || save.isPending}><Search aria-hidden />查找</Button>
      </form>
      {search.isPending && <p role="status" className="text-sm text-muted-foreground">正在查找…</p>}
      {search.isError && <p role="alert" className="text-sm text-destructive">{search.error.message}</p>}
      {search.isSuccess && search.data.length === 0 && <p role="status" className="text-sm text-muted-foreground">没有找到城市。</p>}
      {search.data && search.data.length > 0 && (
        <ul className="grid gap-1.5">
          {search.data.map((place) => (
            <li key={`${place.latitude},${place.longitude},${place.name}`}>
              <Button type="button" variant="outline" className="h-auto w-full justify-start whitespace-normal py-2 text-start" disabled={save.isPending} onClick={() => save.mutate(place)}>
                <MapPin aria-hidden />{placeLabel(place)}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function placeLabel(place: WeatherPlace) {
  return [...new Set([place.name, place.admin1, place.country].filter(Boolean))].join(' · ')
}
