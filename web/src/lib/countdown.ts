import type { CalendarEvent, CountdownTone, CountdownType } from '@/lib/types'

export const COUNTDOWN_TYPE_OPTIONS: { value: CountdownType; label: string; hint: string }[] = [
  {
    value: 'festival',
    label: '节日',
    hint: '节庆样式，提前 7 天出现在首页，当天结束后自动收起。',
  },
  {
    value: 'todo',
    label: '待办',
    hint: '勾选样式，按提醒档位出现，显示截止时间。',
  },
  {
    value: 'reminder',
    label: '提醒',
    hint: '铃铛样式，按提醒档位出现，显示实时倒计时，临近时高亮。',
  },
]

export const COUNTDOWN_TONE_OPTIONS: { value: CountdownTone; label: string; swatch: string }[] = [
  { value: 'gold', label: '鎏金', swatch: '#d9a441' },
  { value: 'red', label: '朱红', swatch: '#d4574a' },
  { value: 'green', label: '青绿', swatch: '#3f9b7a' },
  { value: 'blue', label: '靛蓝', swatch: '#5b7fd4' },
  { value: 'rose', label: '玫红', swatch: '#d8669a' },
  { value: 'amber', label: '暖棕', swatch: '#b98045' },
]

export const COUNTDOWN_TYPE_LABEL: Record<CountdownType, string> = {
  festival: '节日',
  todo: '待办',
  reminder: '提醒',
}

// 兼容旧后端数据：没有明确标记时，待办归为 todo，其余归为 reminder。
export function resolveCountdownType(
  event: Pick<CalendarEvent, 'countdownType' | 'kind'>,
): CountdownType {
  if (
    event.countdownType === 'festival' ||
    event.countdownType === 'todo' ||
    event.countdownType === 'reminder'
  ) {
    return event.countdownType
  }
  return event.kind === 'todo' ? 'todo' : 'reminder'
}

export function resolveCountdownTone(tone: string | undefined): CountdownTone {
  return COUNTDOWN_TONE_OPTIONS.some((option) => option.value === tone)
    ? (tone as CountdownTone)
    : 'gold'
}
