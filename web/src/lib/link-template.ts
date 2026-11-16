import type { LinkEnv, LinkParam, PublicLink } from '@/lib/types'

export function defaultEnv(link: PublicLink) {
  return link.envs?.find((env) => env.isDefault) ?? link.envs?.[0] ?? { id: 0, name: '正式', url: link.url, color: '#2563eb', isDefault: true, sort: 0 }
}

export function envFor(link: PublicLink, current: string) {
  if (!current) return defaultEnv(link)
  return link.envs?.find((env) => env.name === current) ?? defaultEnv(link)
}

export function templateKeys(url: string) {
  return [...url.matchAll(/\{\{([A-Za-z_][A-Za-z0-9_]*)\}\}/g)].map((match) => match[1]!)
}

export function hasParams(link: PublicLink) {
  return (link.params?.length ?? 0) > 0
}

export function fillTemplate(url: string, values: Record<string, string>) {
  return url.replace(/\{\{([A-Za-z_][A-Za-z0-9_]*)\}\}/g, (_, key: string) => encodeURIComponent(values[key] ?? ''))
}

export function mergedValues(link: PublicLink) {
  const values: Record<string, string> = {}
  for (const param of link.params ?? []) values[param.key] = param.defaultValue || ''
  for (const [key, value] of Object.entries(link.paramValues ?? {})) values[key] = value
  const local = readLocalValues(link.id)
  for (const [key, value] of Object.entries(local)) values[key] = value
  return values
}

export function missingRequired(link: PublicLink, values: Record<string, string>) {
  return (link.params ?? []).filter((param) => param.required && !(values[param.key] ?? '').trim())
}

const localKey = (id: number) => `nav.params.${id}`

export function readLocalValues(id: number) {
  try {
    const raw = localStorage.getItem(localKey(id))
    return raw ? (JSON.parse(raw) as Record<string, string>) : {}
  } catch {
    return {}
  }
}

export function writeLocalValues(id: number, values: Record<string, string>) {
  localStorage.setItem(localKey(id), JSON.stringify(values))
}

export function envNames(categories: { links: PublicLink[] }[]) {
  const names = new Set<string>()
  for (const category of categories) {
    for (const link of category.links) {
      for (const env of link.envs ?? []) names.add(env.name)
    }
  }
  return [...names]
}

export type { LinkEnv, LinkParam }
