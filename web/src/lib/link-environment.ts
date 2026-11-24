export const linkEnvironments = {
  production: { label: '正式环境', aliases: ['正式', '生产', 'production', 'prod', 'prd', '正式版', '生产版'] },
  test: { label: '测试环境', aliases: ['测试', 'test', 'testing', 'qa', 'uat', 'sit', '测试版'] },
  development: { label: '开发环境', aliases: ['开发', 'development', 'dev', '开发版'] },
  staging: { label: '预发环境', aliases: ['预发', '预发布', 'staging', 'stage', 'preprod', '预发版'] },
} as const

export type LinkEnvironment = keyof typeof linkEnvironments
export type EnvironmentFilter = LinkEnvironment | 'all' | 'unlabeled' | `label:${string}`
const knownEnvironments = Object.keys(linkEnvironments) as LinkEnvironment[]

export function linkEnvironment(label?: string): LinkEnvironment | undefined {
  const value = label?.normalize('NFKC').trim().toLowerCase().replace(/环境$/, '').trim()
  return knownEnvironments.find((key) =>
    linkEnvironments[key].aliases.some((alias) => alias === value),
  )
}

export function linkEnvironmentFilter(label?: string): EnvironmentFilter {
  const value = label?.normalize('NFKC').trim().toLowerCase()
  return value ? linkEnvironment(label) ?? `label:${value}` : 'unlabeled'
}

export function availableEnvironmentFilters(links: { label?: string }[]) {
  const found = new Map<EnvironmentFilter, string>()
  for (const { label } of links) {
    const id = linkEnvironmentFilter(label)
    if (!found.has(id)) found.set(id, label?.trim() ?? '')
  }
  const standard = knownEnvironments
    .filter((id) => found.has(id))
    .map((id) => ({ id, label: linkEnvironments[id].label }))
  const custom = Array.from(found, ([id, label]) => ({ id, label }))
    .filter(({ id }) => id.startsWith('label:'))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh'))

  return [
    { id: 'all' as const, label: '全部环境' },
    ...standard,
    ...custom,
    ...(found.has('unlabeled') ? [{ id: 'unlabeled' as const, label: '未标注' }] : []),
  ]
}

export function groupEnvironmentVariants<T extends { name: string; label?: string }>(links: T[]): T[] {
  const names = new Map<string, { links: T[]; environments: Set<LinkEnvironment> }>()
  const entries = links.map((link) => ({
    link,
    name: link.name.normalize('NFKC').trim().toLowerCase(),
    environment: linkEnvironment(link.label),
  }))

  for (const { link, name, environment } of entries) {
    if (!environment) continue
    const group = names.get(name) ?? { links: [], environments: new Set<LinkEnvironment>() }
    group.links.push(link)
    group.environments.add(environment)
    names.set(name, group)
  }

  return entries.flatMap(({ link, name, environment }) => {
    const group = environment && names.get(name)
    if (!group || group.environments.size < 2) return [link]
    return group.links[0] === link ? group.links : []
  })
}
