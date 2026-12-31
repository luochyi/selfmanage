function pad(n: number) {
  return String(n).padStart(2, '0')
}

export function formatMonth(date: Date) {
  return date.getFullYear() + '-' + pad(date.getMonth() + 1)
}

export function formatDate(date: Date) {
  return formatMonth(date) + '-' + pad(date.getDate())
}

// 日期是训练当天的本地日历日期，避免将 YYYY-MM-DD 按 UTC 解析。
export function localDay(value?: string) {
  if (value && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number)
    const date = new Date(year, month - 1, day)
    if (formatDate(date) === value) return date
  }
  return new Date()
}

export function shiftMonth(date: Date, delta: number) {
  // 从月初切换，避免从 31 日直接设置月份时跳过短月。
  return new Date(date.getFullYear(), date.getMonth() + delta, 1)
}

export function shiftDay(date: Date, delta: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta)
}
