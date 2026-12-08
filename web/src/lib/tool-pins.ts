import { useState } from 'react'

import { tools } from '@/tools/registry'

const KEY = 'nav.tool-pins'

function readPins() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return tools.slice(0, 4).map((tool) => tool.id)
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return tools.slice(0, 4).map((tool) => tool.id)
    return parsed.filter((id): id is string => typeof id === 'string' && tools.some((tool) => tool.id === id))
  } catch {
    return tools.slice(0, 4).map((tool) => tool.id)
  }
}

export function useToolPins() {
  const [pins, setPins] = useState<string[]>(readPins)

  function toggle(id: string) {
    setPins((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        // 隐私模式或配额不足时，固定状态只保留在当前会话。
      }
      return next
    })
  }

  return { pins, toggle, pinned: (id: string) => pins.includes(id) }
}
