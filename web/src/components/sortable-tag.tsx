import { GripVertical, Pencil, Trash2 } from '@lucide/solid'

import { SortableItem, SortableHandle } from '@/components/sortable'
import { AppIcon } from '@/components/site-icon'
import { Button } from '@/components/ui/button'
import type { Tag } from '@/lib/types'

export function SortableTag(props: { tag: Tag; onEdit: () => void; onDelete: () => void }) {
  return (
    <SortableItem
      value={String(props.tag.id)}
      render={(attributes) => <li {...attributes} />}
      class="relative flex min-w-0 items-center gap-2 px-3 py-2"
    >
      <SortableHandle
        value={String(props.tag.id)}
        class="ui-button cursor-grab text-muted-foreground"
        data-size="icon-sm"
        data-variant="ghost"
        aria-label={`拖动 ${props.tag.name} 排序`}
      >
        <GripVertical />
      </SortableHandle>
      <AppIcon
        name={props.tag.name}
        icon={props.tag.icon || 'favicon'}
        url={props.tag.url}
        class="size-7 rounded-lg text-sm"
      />
      <span class="min-w-0 flex-1 sm:flex sm:items-center sm:gap-2">
        <span class="block truncate text-sm font-medium">{props.tag.name}</span>
        <span class="block truncate text-xs text-muted-foreground">{props.tag.url}</span>
      </span>
      <Button variant="ghost" size="icon-sm" aria-label={`编辑 ${props.tag.name}`} onClick={props.onEdit}>
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        class="text-destructive"
        aria-label={`删除 ${props.tag.name}`}
        onClick={props.onDelete}
      >
        <Trash2 />
      </Button>
    </SortableItem>
  )
}
