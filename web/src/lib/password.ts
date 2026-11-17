// 与后端 bcrypt 的字节限制一致；中文和 emoji 不能按 JS 字符串长度计算。
export function passwordError(value: string) {
  const length = new TextEncoder().encode(value).length
  return length < 6 || length > 72 ? '密码长度需为 6–72 字节（中文通常占 3 字节）' : ''
}
