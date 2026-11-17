import { Plus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'

export type ParamDraft = {
  key: string
  label: string
  defaultValue: string
  type: 'text' | 'number' | 'select'
  options: string
  required: boolean
}

export function LinkParamsEditor({ params, onParams }: { params: ParamDraft[]; onParams: (params: ParamDraft[]) => void }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <p className="text-sm font-medium">参数</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() =>
            onParams([...params, { key: '', label: '', defaultValue: '', type: 'text', options: '', required: false }])
          }
        >
          <Plus />
          添加
        </Button>
      </div>
      <div className="grid gap-2">
        {params.map((param, index) => (
          <div key={index} className="grid grid-cols-2 gap-1">
            <Input
              value={param.key}
              placeholder="变量名 id"
              aria-label="参数名"
              onChange={(event) => onParams(params.map((item, i) => (i === index ? { ...item, key: event.target.value } : item)))}
            />
            <Input
              value={param.label}
              placeholder="显示名"
              aria-label="参数显示名"
              onChange={(event) => onParams(params.map((item, i) => (i === index ? { ...item, label: event.target.value } : item)))}
            />
            <Select
              value={param.type}
              onValueChange={(type) => onParams(params.map((item, i) => (i === index ? { ...item, type: type as ParamDraft['type'] } : item)))}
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
              value={param.defaultValue}
              placeholder="默认值"
              aria-label="默认值"
              onChange={(event) => onParams(params.map((item, i) => (i === index ? { ...item, defaultValue: event.target.value } : item)))}
            />
            {param.type === 'select' && (
              <Input
                className="col-span-2"
                value={param.options}
                placeholder="选项，用逗号分开"
                aria-label="选项"
                onChange={(event) => onParams(params.map((item, i) => (i === index ? { ...item, options: event.target.value } : item)))}
              />
            )}
            <label className="col-span-2 flex items-center justify-between text-xs">
              必填
              <Switch
                checked={param.required}
                onCheckedChange={(checked) => onParams(params.map((item, i) => (i === index ? { ...item, required: checked } : item)))}
              />
            </label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="col-span-2 justify-self-end"
              aria-label={`删除参数 ${param.key || index + 1}`}
              onClick={() => onParams(params.filter((_, i) => i !== index))}
            >
              <Trash2 />
              删除参数
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}
