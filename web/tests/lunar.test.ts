import assert from 'node:assert/strict'
import { test } from 'node:test'

import { isLunarMonthDay, lunarDayName, lunarLabel, solarToLunar } from '../src/lib/lunar.ts'

test('农历换算与已知的春节日期一致', () => {
  const newYears = [
    [1901, 2, 19],
    [2000, 2, 5],
    [2024, 2, 10],
    [2025, 1, 29],
    [2026, 2, 17],
    [2033, 1, 31],
  ]
  for (const [year, month, day] of newYears) {
    const lunar = solarToLunar(year, month, day)
    assert.ok(lunar, `${year}-${month}-${day} 应该有结果`)
    assert.equal(lunar.month, 1, `${year}-${month}-${day} 应为正月`)
    assert.equal(lunar.day, 1, `${year}-${month}-${day} 应为初一`)
    assert.equal(lunar.dayName, '初一')
  }
})

test('闰月的月名带「闰」字，日期仍落在同一个月', () => {
  const leap = solarToLunar(2025, 7, 25)
  assert.ok(leap)
  assert.equal(leap.month, 6)
  assert.equal(leap.leap, true)
  assert.equal(leap.monthName, '闰六月')
})

test('横幅文案与日历小字使用同一份数据', () => {
  assert.equal(lunarLabel(2026, 12, 7), '农历十月廿九')
  assert.equal(lunarDayName(2026, 12, 7), '廿九')
  assert.equal(lunarDayName(2025, 7, 25), '初一')
})

test('农历生日匹配同时接受正闰月', () => {
  assert.equal(isLunarMonthDay(2025, 7, 25, 6, 1), true)
  assert.equal(isLunarMonthDay(2025, 7, 26, 6, 1), false)
})

test('超出表范围时返回空值而不是抛错', () => {
  assert.equal(solarToLunar(1850, 1, 1), null)
  assert.equal(solarToLunar(2200, 1, 1), null)
  assert.equal(lunarLabel(2200, 1, 1), '')
})

test('同一天重复换算结果稳定（无隐藏状态）', () => {
  const first = solarToLunar(2026, 12, 7)
  for (let i = 0; i < 50; i++) assert.deepEqual(solarToLunar(2026, 12, 7), first)
})
