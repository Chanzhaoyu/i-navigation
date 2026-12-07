
import { Solar, LunarYear } from 'lunar-javascript'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const START_YEAR = 1901
const END_YEAR = 2099

function newYearDate(lunarYear) {
  for (let month = 1; month <= 3; month++) {
    for (let day = 1; day <= 31; day++) {
      const lunar = Solar.fromYmd(lunarYear, month, day).getLunar()
      if (lunar.getYear() === lunarYear && lunar.getMonth() === 1 && lunar.getDay() === 1) {
        return Date.UTC(lunarYear, month - 1, day)
      }
    }
  }
  throw new Error(`找不到 ${lunarYear} 年的正月初一`)
}

const entries = []
for (let year = START_YEAR; year <= END_YEAR; year++) {
  const lunarYear = LunarYear.fromYear(year)
  const months = lunarYear.getMonths().filter((month) => month.getYear() === year)
  let bitmask = 0
  months.forEach((month, index) => {
    if (month.getDayCount() === 30) bitmask |= 1 << index
  })
  entries.push({ start: newYearDate(year), daysMask: bitmask, leapMonth: lunarYear.getLeapMonth() })
}

const dayNames = ['初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十', '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十']
const monthNames = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊']

const base = entries[0].start
const starts = entries.map((entry) => (entry.start - base) / 86_400_000)

const output = `// 由 scripts/gen-lunar.mjs 生成，不要手改。
// 覆盖 ${START_YEAR}–${END_YEAR} 农历年，用约 4KB 的表替代 300KB 的 lunar-javascript。

export const LUNAR_START_YEAR = ${START_YEAR}
export const LUNAR_END_YEAR = ${END_YEAR}

/** 第一个农历年正月初一（${START_YEAR} 年正月初一）的 UTC 毫秒时间戳。 */
export const LUNAR_EPOCH = ${base}

/** 每个农历年正月初一相对 EPOCH 的天数。 */
export const YEAR_STARTS: number[] = ${JSON.stringify(starts)}

/** 每个月大小：第 n 位为 1 表示第 n 个农历月 30 天，否则 29 天。 */
export const MONTH_DAYS_MASK: number[] = ${JSON.stringify(entries.map((entry) => entry.daysMask))}

/** 0 表示无闰月，否则为闰几月。 */
export const LEAP_MONTHS: number[] = ${JSON.stringify(entries.map((entry) => entry.leapMonth))}

export const LUNAR_DAY_NAMES = ${JSON.stringify(dayNames)}
export const LUNAR_MONTH_NAMES = ${JSON.stringify(monthNames)}
`

const target = fileURLToPath(new URL('../src/lib/lunar-table.ts', import.meta.url))
writeFileSync(target, output)
console.log(`写入 ${target}：${entries.length} 个农历年，${(output.length / 1024).toFixed(1)} KB`)
