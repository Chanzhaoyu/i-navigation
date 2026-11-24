import { For } from 'solid-js'
import { Plus, Trash2 } from '@lucide/solid'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'

export type ParamDraft = {
  id: number
  key: string
  label: string
  defaultValue: string
  type: 'text' | 'number' | 'select'
  options: string
  required: boolean
}

export function LinkParamsEditor(props: { params: ParamDraft[]; onParams: (params: ParamDraft[]) => void }) {
  let nextDraftId = 0

  function update(id: number, patch: Partial<ParamDraft>) {
    props.onParams(props.params.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }

  return (
    <div>
      <div class="mb-1 flex items-center justify-between">
        <p class="text-sm font-medium">参数</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() =>
            props.onParams([
              ...props.params,
              { id: --nextDraftId, key: '', label: '', defaultValue: '', type: 'text', options: '', required: false },
            ])
          }
        >
          <Plus />
          添加
        </Button>
      </div>
      <div class="grid gap-2">
        <For each={props.params} keyed={(param) => param.id}>
          {(param, index) => (
            <div class="grid grid-cols-2 gap-1">
              <Input
                value={param().key}
                placeholder="变量名 id"
                aria-label="参数名"
                onValueChange={(inputValue) => update(param().id, { key: inputValue })}
              />
              <Input
                value={param().label}
                placeholder="显示名"
                aria-label="参数显示名"
                onValueChange={(inputValue) => update(param().id, { label: inputValue })}
              />
              <Select
                value={param().type}
                onValueChange={(type) => type && update(param().id, { type: type as ParamDraft['type'] })}
              >
                <SelectTrigger aria-label="参数类型">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">文本</SelectItem>
                  <SelectItem value="number">数字</SelectItem>
                  <SelectItem value="select">下拉</SelectItem>
                </SelectContent>
              </Select>
              <Input
                value={param().defaultValue}
                placeholder="默认值"
                aria-label="默认值"
                onValueChange={(inputValue) => update(param().id, { defaultValue: inputValue })}
              />
              {param().type === 'select' && (
                <Input
                  class="col-span-2"
                  value={param().options}
                  placeholder="选项，用逗号分开"
                  aria-label="选项"
                  onValueChange={(inputValue) => update(param().id, { options: inputValue })}
                />
              )}
              <label class="col-span-2 flex items-center justify-between text-xs">
                必填
                <Switch
                  checked={param().required}
                  onCheckedChange={(checked) => update(param().id, { required: checked })}
                />
              </label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="col-span-2 justify-self-end"
                aria-label={`删除参数 ${param().key || index() + 1}`}
                onClick={() => props.onParams(props.params.filter((item) => item.id !== param().id))}
              >
                <Trash2 />
                删除参数
              </Button>
            </div>
          )}
        </For>
      </div>
    </div>
  )
}
