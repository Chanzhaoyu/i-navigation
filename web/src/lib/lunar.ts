export async function lunarLabel(year: number, month: number, day: number) {
  const { Solar } = await import('lunar-javascript')
  const lunar = Solar.fromYmd(year, month, day).getLunar()
  return `农历${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`
}
