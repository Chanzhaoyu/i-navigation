import { Plus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { ColorPicker } from '@/components/color-picker'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'

export type EnvDraft = { name: string; url: string; color: string; isDefault: boolean }
export type ParamDraft = {
  key: string
  label: string
  defaultValue: string
  type: 'text' | 'number' | 'select'
  options: string
  required: boolean
}

export const emptyEnv = (): EnvDraft => ({ name: '正式', url: 'https://', color: '#2563eb', isDefault: true })

export function LinkShapeEditor({
  envs,
  params,
  note,
  onEnvs,
  onParams,
  onNote,
}: {
  envs: EnvDraft[]
  params: ParamDraft[]
  note: string
  onEnvs: (envs: EnvDraft[]) => void
  onParams: (params: ParamDraft[]) => void
  onNote: (note: string) => void
}) {
  return (
    <div className="grid gap-3">
      <div>
        <div className="mb-1 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">环境</p>
            <p className="text-[11px] text-muted-foreground">同一条链接可以同时保存正式、测试等地址，首页可切换。</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              const suggested = ['正式', '测试', '预发', '本地'][envs.length] || `环境 ${envs.length + 1}`
              onEnvs([
                ...envs,
                {
                  name: suggested,
                  url: 'https://',
                  color: ['#2563eb', '#f59e0b', '#8b5cf6', '#10b981'][envs.length] || '#64748b',
                  isDefault: envs.length === 0,
                },
              ])
            }}
          >
            <Plus />
            添加
          </Button>
        </div>
        <div className="grid gap-2">
          {envs.map((env, index) => (
            <div key={index} className="grid grid-cols-[4.5rem_minmax(0,1fr)_7rem_auto] items-center gap-1">
              <Input
                value={env.name}
                aria-label="环境名"
                placeholder="正式"
                onChange={(event) => onEnvs(envs.map((item, i) => (i === index ? { ...item, name: event.target.value } : item)))}
              />
              <Input
                value={env.url}
                aria-label="环境地址"
                placeholder="https:// 或带 {{id}}"
                onChange={(event) => onEnvs(envs.map((item, i) => (i === index ? { ...item, url: event.target.value } : item)))}
              />
              <ColorPicker
                value={env.color}
                onChange={(color) => onEnvs(envs.map((item, i) => (i === index ? { ...item, color } : item)))}
              />
              <div className="flex items-center gap-1">
                <Switch
                  checked={env.isDefault}
                  aria-label="默认环境"
                  onCheckedChange={(checked) =>
                    onEnvs(envs.map((item, i) => ({ ...item, isDefault: checked ? i === index : i === index ? false : item.isDefault })))
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="删除环境"
                  onClick={() => {
                    const next = envs.filter((_, i) => i !== index)
                    if (next.length > 0 && !next.some((item) => item.isDefault)) next[0] = { ...next[0], isDefault: true }
                    onEnvs(next)
                  }}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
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
      <div className="grid gap-1">
        <p className="text-sm font-medium">公开备注</p>
        <Textarea value={note} onChange={(event) => onNote(event.target.value)} rows={3} placeholder="所有人可见。支持 **加粗**。" />
      </div>
    </div>
  )
}
