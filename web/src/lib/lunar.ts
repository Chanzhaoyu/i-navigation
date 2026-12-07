
import {
  LUNAR_DAY_NAMES,
  LUNAR_EPOCH,
  LUNAR_MONTH_NAMES,
  LEAP_MONTHS,
  MONTH_DAYS_MASK,
  YEAR_STARTS,
} from './lunar-table.ts'

export type LunarDate = {
  year: number
  month: number
  day: number
  leap: boolean
  dayName: string
  monthName: string
}

const DAY_MS = 86_400_000
const EPOCH_UTC = LUNAR_EPOCH

export function solarToLunar(year: number, month: number, day: number): LunarDate | null {
  const utc = Date.UTC(year, month - 1, day)
  if (Number.isNaN(utc)) return null
  const offsetDays = Math.round((utc - EPOCH_UTC) / DAY_MS)
  const yearIndex = findLunarYear(offsetDays)
  if (yearIndex < 0) return null

  let remaining = offsetDays - YEAR_STARTS[yearIndex]
  const leapMonth = LEAP_MONTHS[yearIndex]
  const mask = MONTH_DAYS_MASK[yearIndex]
  const totalMonths = leapMonth > 0 ? 13 : 12
  let lunarMonth = 1
  let leap = false

  for (let position = 0; position < totalMonths; position++) {
    const length = (mask >> position) & 1 ? 30 : 29
    if (remaining < length) {
      return {
        year: 1901 + yearIndex,
        month: lunarMonth,
        day: remaining + 1,
        leap,
        dayName: LUNAR_DAY_NAMES[remaining] ?? String(remaining + 1),
        monthName: `${leap ? '闰' : ''}${LUNAR_MONTH_NAMES[lunarMonth - 1] ?? lunarMonth}月`,
      }
    }
    remaining -= length
    if (leapMonth === lunarMonth && !leap) {
      leap = true
    } else {
      leap = false
      lunarMonth += 1
    }
  }
  return null
}

function findLunarYear(offsetDays: number) {
  let low = 0
  let high = YEAR_STARTS.length - 1
  let found = -1
  while (low <= high) {
    const mid = (low + high) >> 1
    if (YEAR_STARTS[mid] <= offsetDays) {
      found = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return found
}

export function lunarLabel(year: number, month: number, day: number): string {
  const lunar = solarToLunar(year, month, day)
  if (!lunar) return ''
  return `农历${lunar.monthName}${lunar.dayName}`
}

export function lunarDayName(year: number, month: number, day: number): string {
  return solarToLunar(year, month, day)?.dayName ?? ''
}

export function isLunarMonthDay(
  year: number,
  month: number,
  day: number,
  lunarMonth: number,
  lunarDay: number,
) {
  const lunar = solarToLunar(year, month, day)
  if (!lunar) return false
  return lunar.month === Math.abs(lunarMonth) && lunar.day === lunarDay
}
