import { Ellipsis, type LucideIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

type ManagementRowAction = {
  label: string
  icon: LucideIcon
  onSelect: () => void
  destructive?: boolean
  disabled?: boolean
}

export function ManagementRowActions({ label, actions }: {
  label: string
  actions: ManagementRowAction[]
}) {
  const safe = actions.filter((action) => !action.destructive)
  const risky = actions.filter((action) => action.destructive)

  const renderAction = ({ label: actionLabel, icon: Icon, onSelect, destructive, disabled }: ManagementRowAction) => (
    <DropdownMenuItem
      key={actionLabel}
      variant={destructive ? 'destructive' : 'default'}
      disabled={disabled}
      onSelect={onSelect}
    >
      <Icon />
      {actionLabel}
    </DropdownMenuItem>
  )

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`${label}的操作`}>
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        {safe.map(renderAction)}
        {safe.length > 0 && risky.length > 0 && <DropdownMenuSeparator />}
        {risky.map(renderAction)}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
