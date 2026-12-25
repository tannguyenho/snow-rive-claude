// Ngày, giờ, thời lượng và cách viết chúng. Thuần, không đụng tới dữ liệu.

export const MINUTE = 60_000
export const DAY = 24 * 60

export const dayStart = (ms: number): number => {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)

  return d.getTime()
}

export const nextDayStart = (ms: number): number => {
  const d = new Date(dayStart(ms))
  d.setDate(d.getDate() + 1)

  return d.getTime()
}

export const pad = (n: number): string => String(n).padStart(2, '0')

export const dateKey = (ms: number): string => {
  const d = new Date(ms)

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 00:00 của một ngày dạng YYYY-MM-DD. */
export const keyStart = (key: string): number => {
  const [year = 1970, month = 1, day = 1] = key.split('-').map(Number)

  return new Date(year, month - 1, day).getTime()
}

/** Thời điểm của phút thứ `minutes` trong ngày, theo luật giờ của chính ngày đó. */
export const timeOn = (key: string, minutes: number): number => {
  const d = new Date(keyStart(key))
  d.setHours(0, minutes, 0, 0)

  return d.getTime()
}

export const minuteOf = (ms: number): number => {
  const d = new Date(ms)

  return d.getHours() * 60 + d.getMinutes()
}

export const addDays = (key: string, days: number): string => {
  const d = new Date(keyStart(key))
  d.setDate(d.getDate() + days)

  return dateKey(d.getTime())
}

/** Sang tháng ngắn hơn thì kẹp vào ngày cuối tháng. */
export const addMonths = (key: string, months: number): string => {
  const d = new Date(keyStart(key))
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + months)
  d.setDate(Math.min(day, daysInMonth(d.getFullYear(), d.getMonth() + 1)))

  return dateKey(d.getTime())
}

export const daysInMonth = (year: number, month: number): number =>
  new Date(year, month, 0).getDate()

export const weekdayOf = (key: string): number => new Date(keyStart(key)).getDay()

/** Số ngày từ `from` tới `to`, không lệch vì giờ mùa hè. */
export const daysBetween = (from: string, to: string): number =>
  Math.round((keyStart(to) - keyStart(from)) / (DAY * MINUTE))

/** Thứ Hai của tuần chứa ngày này. */
export const mondayOf = (key: string): string => addDays(key, -((weekdayOf(key) + 6) % 7))

export const weekDays = (monday: string): string[] =>
  Array.from({ length: 7 }, (_, i) => addDays(monday, i))

/** Thứ Hai đầu tiên của tháng sau. */
export const nextMonthMonday = (today: string): string => {
  const first = `${addMonths(today, 1).slice(0, 8)}01`

  return weekdayOf(first) === 1 ? first : addDays(mondayOf(first), 7)
}

/** Đúng dạng YYYY-MM-DD và là ngày có thật. */
export const isDateKey = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  dateKey(keyStart(value)) === value

// ---- Làm tròn về lưới 5 phút ----

export const floor5 = (ms: number): number => Math.floor(ms / (5 * MINUTE)) * 5 * MINUTE
export const ceil5 = (ms: number): number => Math.ceil(ms / (5 * MINUTE)) * 5 * MINUTE

// ---- Chữ ----

const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
const SHORT_WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

export const weekdayName = (day: number): string => WEEKDAYS[day] ?? ''
export const shortWeekdayName = (day: number): string => SHORT_WEEKDAYS[day] ?? ''
export const weekday = (key: string): string => weekdayName(weekdayOf(key))
export const shortWeekday = (key: string): string => shortWeekdayName(weekdayOf(key))

/** "25 tháng 12". */
export const dayLabel = (key: string): string => `${Number(key.slice(8))} tháng ${Number(key.slice(5, 7))}`

/** "25/12". */
export const shortDay = (key: string): string => `${key.slice(8)}/${key.slice(5, 7)}`

/** "Hôm nay", "Ngày mai", "Hôm qua", hoặc "T2 28/12". */
export const dayName = (key: string, today: string): string =>
  key === today
    ? 'Hôm nay'
    : key === addDays(today, 1)
      ? 'Ngày mai'
      : key === addDays(today, -1)
        ? 'Hôm qua'
        : `${shortWeekday(key)} ${shortDay(key)}`

/** "21 – 27/12", qua hai tháng thì "28/12 – 03/01". */
export const rangeLabel = (from: string, to: string): string =>
  from.slice(0, 7) === to.slice(0, 7)
    ? `${from.slice(8)} – ${shortDay(to)}`
    : `${shortDay(from)} – ${shortDay(to)}`

export const clockTime = (ms: number): string => {
  const d = new Date(ms)

  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Phút từ 00:00 dạng "09:00". */
export const hourLabel = (minutes: number): string =>
  `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`

export const toMinutes = (ms: number): number => Math.floor(ms / MINUTE)

/** "45p", "1g", "1g30". */
export const length = (minutes: number): string =>
  minutes < 60
    ? `${minutes}p`
    : `${Math.floor(minutes / 60)}g${minutes % 60 === 0 ? '' : pad(minutes % 60)}`

/** Tổng dạng "05:30"; bằng 0 thì "--:--". */
export const total = (minutes: number): string => (minutes === 0 ? '--:--' : hourLabel(minutes))

/** "0:45", "1:00": trục và nhãn biểu đồ. */
export const duration = (minutes: number): string =>
  `${Math.floor(minutes / 60)}:${pad(minutes % 60)}`

/** "9:00", "09:30", "17" thành phút từ 00:00. */
export const parseHour = (value: unknown): number | undefined => {
  const match = /^(\d{1,2})(?:[:hg](\d{2})?)?$/i.exec(String(value ?? '').trim())

  if (match?.[1] === undefined) {
    return undefined
  }

  const minutes = Number(match[1]) * 60 + Number(match[2] ?? 0)

  return minutes >= 0 && minutes < DAY && Number(match[2] ?? 0) < 60 ? minutes : undefined
}
