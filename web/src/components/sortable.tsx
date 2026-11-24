import type { JSX } from '@solidjs/web'
import {
  createChange,
  createReorder,
  definePrimitive,
  type ChangeDetails,
  type ReorderDraft,
  type ReorderReason,
} from '@ui-sdk/core'
import { createParts } from '@ui-sdk/solid/primitive'

type SortableOptions = {
  order: string[]
  busy: boolean
  onOrderChange: (order: string[], details: ChangeDetails<ReorderReason>) => void
}

const sortable = definePrimitive({
  name: 'sortable',
  options: {
    order: 'list',
    busy: 'boolean',
    onOrderChange: 'callback',
  },
  controlled: ['order'],
  state: (options: SortableOptions) => ({
    order: options.order,
    busy: options.busy,
    moving: null as ReorderDraft | null,
  }),
  sync: (options) => ({ order: options.order, busy: options.busy }),
  api: (context) => {
    const change = createChange(context)
    const canMove = () => !context.store.get().busy && context.store.get().order.length > 1
    const reorder = createReorder(context, {
      slot: 'item',
      key: 'order',
      draft: 'moving',
      set: (order, details) => change('order', order, details),
      disabled: () => !canMove(),
      preview: true,
      message: ({ type, label, position, total }) =>
        ({
          grab: `拿起「${label}」，第 ${position} 项，共 ${total} 项。使用方向键移动，按空格放下。`,
          move: `「${label}」移到第 ${position} 项。`,
          drop: `「${label}」放在第 ${position} 项。`,
          cancel: '已取消排序。',
        })[type],
    })
    return { reorder, move: reorder.move, canMove }
  },
  slots: (slot) => ({
    root: slot({ state: (state) => ({ keys: state.moving?.order ?? state.order }) }),
    item: slot<{ value: string }>({
      props: { value: 'string' },
      attrs: (state, part) => ({
        'data-grabbed': part.api.reorder.moving(state, part.key) ? '' : undefined,
      }),
      bind: (el, part) => part.api.reorder.bind(el, part),
    }),
    handle: slot<{ value: string }>({
      props: { value: 'string' },
      attrs: (state) => ({
        type: 'button',
        'aria-disabled': state.busy || state.order.length < 2 ? 'true' : undefined,
        title: '按空格拿起，用方向键移动，再按空格放下。按 Escape 取消。',
      }),
      on: {
        keydown: (event, part) => {
          if (part.api.canMove()) part.api.reorder.keydown(event, part.key)
        },
        pointerdown: (event, part) => {
          if (part.api.canMove()) part.api.reorder.pointerdown(event, part.key)
        },
      },
    }),
  }),
  agent: { actions: ['move'] },
})

const { Root, Item, Handle } = createParts(sortable, { root: 'div', item: 'div', handle: 'button' })

export { Item as SortableItem, Handle as SortableHandle }

export function SortableList<T extends { id: number }>(props: {
  label: string
  items: T[]
  busy?: boolean
  onReorder: (items: T[]) => void
  children: (items: () => T[]) => JSX.Element
}) {
  function orderItems(keys: string[]) {
    const items = new Map(props.items.map((item) => [String(item.id), item]))
    return keys.flatMap((key) => {
      const item = items.get(key)
      return item ? [item] : []
    })
  }

  return (
    <Root
      aria-label={props.label}
      order={props.items.map((item) => String(item.id))}
      busy={props.busy ?? false}
      onOrderChange={(order) => {
        const items = orderItems(order)
        if (items.length === props.items.length) props.onReorder(items)
      }}
    >
      {(state) => props.children(() => orderItems(state.keys))}
    </Root>
  )
}
