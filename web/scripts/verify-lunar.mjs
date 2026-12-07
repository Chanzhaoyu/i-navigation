import { Solar } from 'lunar-javascript'
import { solarToLunar } from '../src/lib/lunar.ts'

const DAY_MS = 86_400_000
const start = Date.UTC(1901, 1, 20)
const end = Date.UTC(2099, 11, 31)

let checked = 0
const failures = []
for (let utc = start; utc <= end; utc += DAY_MS) {
  const date = new Date(utc)
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth() + 1
  const day = date.getUTCDate()
  const expected = Solar.fromYmd(year, month, day).getLunar()
  const actual = solarToLunar(year, month, day)
  if (!actual) {
    failures.push(`${year}-${month}-${day}: 表内没有结果`)
    continue
  }
  const expectedMonth = Math.abs(expected.getMonth())
  const expectedLeap = expected.getMonth() < 0
  if (
    actual.month !== expectedMonth ||
    actual.day !== expected.getDay() ||
    actual.leap !== expectedLeap ||
    actual.dayName !== expected.getDayInChinese() ||
    actual.monthName !== `${expected.getMonthInChinese()}月`
  ) {
    failures.push(
      `${year}-${month}-${day}: got ${actual.monthName}${actual.dayName}(闰${actual.leap}) want ${expected.getMonthInChinese()}月${expected.getDayInChinese()}`,
    )
  }
  checked++
  if (failures.length > 20) break
}

console.log(`核对 ${checked} 天，失败 ${failures.length} 条`)
if (failures.length) {
  console.log(failures.slice(0, 20).join('\n'))
  process.exit(1)
}
