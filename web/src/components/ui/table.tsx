import type { JSX } from '@solidjs/web'
import { omit } from 'solid-js'

import { cn } from '@/lib/utils'

export function Table(props: JSX.IntrinsicElements['table'] & { label: string }) {
  const table = omit(props, 'label')
  return (
    <div class="data-table-scroll" role="region" aria-label={props.label} tabindex={0}>
      <table {...table} data-slot="table" class={cn('ui-table', props.class)} />
    </div>
  )
}

export function TableHeader(props: JSX.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead {...props} data-slot="table-header" />
}

export function TableBody(props: JSX.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody {...props} data-slot="table-body" />
}

export function TableRow(props: JSX.HTMLAttributes<HTMLTableRowElement>) {
  return <tr {...props} data-slot="table-row" />
}

export function TableHead(props: JSX.ThHTMLAttributes<HTMLTableCellElement>) {
  return <th {...props} scope="col" data-slot="table-head" />
}

export function TableCell(props: JSX.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td {...props} data-slot="table-cell" />
}
