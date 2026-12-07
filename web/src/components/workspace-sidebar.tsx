import { ChevronDown, Clock3, FolderClosed, Layers3, PanelLeftClose, PanelLeftOpen, Star } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import { AppIcon } from '@/components/site-icon'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { PublicCategory } from '@/lib/types'

export type WorkspaceView = 'all' | 'saved' | 'recent' | number

const destinations = [
  { id: 'all', label: '全部链接', icon: Layers3 },
  { id: 'saved', label: '我的收藏', icon: Star },
  { id: 'recent', label: '最近访问', icon: Clock3 },
] as const

type WorkspaceNavigationProps = {
  groups: { label: string; categories: PublicCategory[] }[]
  loggedIn: boolean
  view: WorkspaceView
  onSelect: (view: WorkspaceView) => void
}

export function WorkspaceSidebar({ groups, loggedIn, view, onSelect, counts, collapsed, onToggle, environment, environments, onEnvironmentChange }: WorkspaceNavigationProps & {
  counts: Record<'all' | 'saved' | 'recent', number>
  collapsed: boolean
  onToggle: () => void
  environment: string
  environments: { id: string; label: string }[]
  onEnvironmentChange: (value: string) => void
}) {
  const groupsId = useId()
  const groupList = useRef<HTMLDivElement>(null)
  const [allOpen, setAllOpen] = useState<boolean | null>(null)
  const visibleGroups = groups.filter((group) => group.categories.length > 0)

  function updateOpenState() {
    const sections = groupList.current?.querySelectorAll('details')
    setAllOpen(sections != null && Array.from(sections).every((section) => section.open))
  }

  return (
    <aside className="workspace-rail">
      <nav className="workspace-side sticky" aria-label="工作台目录" data-collapsed={collapsed}>
        <div className="workspace-side-heading">
          <span className="workspace-rail-text">浏览</span>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'} aria-controls={groupsId} aria-expanded={!collapsed} onClick={onToggle}>
                {collapsed ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{collapsed ? '展开侧边栏' : '收起侧边栏'}</TooltipContent>
          </Tooltip>
        </div>
        <div className="grid gap-0.5">
          {destinations.filter(({ id }) => loggedIn || id === 'all').map(({ id, label, icon: Icon }) => (
            <Tooltip key={id}>
              <TooltipTrigger asChild>
                <button type="button" className="workspace-side-item" aria-label={label} aria-current={view === id || (collapsed && id === 'all' && typeof view === 'number') ? 'true' : undefined} onClick={() => onSelect(id)}>
                  <Icon aria-hidden className="workspace-side-symbol" />
                  <span className="workspace-rail-text min-w-0 flex-1">{label}</span>
                  <span aria-hidden className="workspace-rail-text workspace-count">{counts[id]}</span>
                </button>
              </TooltipTrigger>
              {collapsed && <TooltipContent side="right">{label}</TooltipContent>}
            </Tooltip>
          ))}
        </div>
        <div className="workspace-side-projects" id={groupsId} hidden={collapsed || visibleGroups.length === 0}>
          <div className="workspace-side-environment">
            <span>环境</span>
            <Select value={environment} onValueChange={onEnvironmentChange}>
              <SelectTrigger className="workspace-select" data-filtered={environment !== 'all'} aria-label="环境筛选">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" align="start" className="workspace-select-content">
                {environments.map(({ id, label }) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="workspace-project-heading">
            <span>项目分类</span>
            {visibleGroups.length > 1 && (
              <button
                type="button"
                aria-expanded={allOpen ?? true}
                aria-controls={`${groupsId}-list`}
                onClick={() => {
                  const open = !(allOpen ?? true)
                  groupList.current?.querySelectorAll('details').forEach((section) => { section.open = open })
                  setAllOpen(open)
                }}
              >{(allOpen ?? true) ? '折叠全部' : '展开全部'}</button>
            )}
          </div>
          <div ref={groupList} id={`${groupsId}-list`} className="grid gap-2">
            {visibleGroups.map(({ label, categories }) => (
              <details key={label} className="workspace-side-group" open onToggle={updateOpenState}>
                <summary><ChevronDown aria-hidden className="size-3.5" />{label}</summary>
                <ul className="grid gap-0.5">
                  {categories.map((category) => (
                    <li key={category.id}>
                      <button type="button" title={category.name} aria-current={view === category.id ? 'true' : undefined} onClick={() => onSelect(category.id)} className="workspace-side-item workspace-project-item">
                        {category.icon ? <AppIcon name={category.name} icon={category.icon} className="size-5 rounded-sm p-0" /> : <FolderClosed className="workspace-side-symbol" aria-hidden />}
                        <span className="min-w-0 flex-1 truncate">{category.name}</span>
                        <span className="workspace-count">{category.links.length}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </div>
      </nav>
    </aside>
  )
}

export function WorkspaceMobileNavigation({ groups, loggedIn, view, onSelect }: WorkspaceNavigationProps) {
  return (
    <nav aria-label="工作台目录" className="workspace-mobile-nav">
      <div className="workspace-frame mx-auto flex items-center gap-3 py-2 text-sm">
        <span className="shrink-0 font-medium" aria-hidden>浏览</span>
        <Select value={String(view)} onValueChange={(value) => {
          const destination = destinations.find(({ id }) => id === value)
          onSelect(destination?.id ?? Number(value))
        }}>
          <SelectTrigger className="workspace-select min-w-0 flex-1" aria-label="浏览"><SelectValue /></SelectTrigger>
          <SelectContent position="popper" align="start" className="workspace-select-content">
            {destinations.filter(({ id }) => loggedIn || id === 'all').map(({ id, label }) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
            {groups.filter(({ categories }) => categories.length > 0).map(({ label, categories }) => (
              <SelectGroup key={label} className="p-0">
                <SelectLabel>{label}</SelectLabel>
                {categories.map((category) => <SelectItem key={category.id} value={String(category.id)}><span className="wrap-anywhere">{category.name}</span></SelectItem>)}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>
    </nav>
  )
}
