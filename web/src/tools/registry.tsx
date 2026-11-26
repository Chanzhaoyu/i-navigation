import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import {
  Binary,
  Braces,
  Calculator,
  KeyRound,
  Link2,
  Minimize2,
  QrCode,
  Regex,
  type LucideIcon,
} from 'lucide-react'

// 每个工具是一份描述加一个懒加载组件。新增工具只在这里登记一行。
// 纯前端工具不需要 Go。如果某个工具要调后端：
// 1. 在 internal/router 加一条 /api/tools/<id>，需要登录就挂 RequireAuth。
// 2. 在 web/src/lib/api.ts 加一个方法。
// 3. 工具组件里调用它。不要在组件里直接拼另一套 fetch。
export type ToolCategory = '开发' | '编码' | '日常' | '媒体'

export type ToolDefinition = {
  id: string
  name: string
  description: string
  category: ToolCategory
  icon: LucideIcon
  component: LazyExoticComponent<ComponentType>
}

export const tools: ToolDefinition[] = [
  {
    id: 'json-ts',
    name: 'JSON to TS',
    description: '把 JSON 转成 TypeScript 类型',
    category: '开发',
    icon: Braces,
    component: lazy(() => import('@/tools/json-to-ts').then((m) => ({ default: m.JsonToTsTool }))),
  },
  {
    id: 'qrcode',
    name: '二维码',
    description: '把文本生成二维码',
    category: '日常',
    icon: QrCode,
    component: lazy(() => import('@/tools/qrcode-tool').then((m) => ({ default: m.QrCodeTool }))),
  },
  {
    id: 'url',
    name: 'URL 编解码',
    description: 'encode 和 decode URI 组件',
    category: '编码',
    icon: Link2,
    component: lazy(() => import('@/tools/url-tool').then((m) => ({ default: m.UrlTool }))),
  },
  {
    id: 'base64',
    name: 'Base64',
    description: 'UTF-8 文本的 Base64 编解码',
    category: '编码',
    icon: Binary,
    component: lazy(() => import('@/tools/base64-tool').then((m) => ({ default: m.Base64Tool }))),
  },
  {
    id: 'password',
    name: '密钥生成',
    description: '生成随机密码',
    category: '日常',
    icon: KeyRound,
    component: lazy(() => import('@/tools/password-tool').then((m) => ({ default: m.PasswordTool }))),
  },
  {
    id: 'regex',
    name: '常用正则',
    description: '查阅并试跑正则',
    category: '开发',
    icon: Regex,
    component: lazy(() => import('@/tools/regex-tool').then((m) => ({ default: m.RegexTool }))),
  },
  {
    id: 'calculator',
    name: '计算器',
    description: '四则运算',
    category: '日常',
    icon: Calculator,
    component: lazy(() => import('@/tools/calculator-tool').then((m) => ({ default: m.CalculatorTool }))),
  },
  {
    id: 'compress',
    name: '媒体压缩',
    description: '批量压缩图片，视频转码、裁剪与缩放',
    category: '媒体',
    icon: Minimize2,
    component: lazy(() => import('@/tools/media-compress-tool').then((m) => ({ default: m.MediaCompressTool }))),
  },
]

export const toolCategories: ToolCategory[] = ['开发', '编码', '日常', '媒体']

export function findTool(id: string) {
  return tools.find((tool) => tool.id === id)
}
