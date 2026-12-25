// Hình vẽ SVG: biểu tượng, nhãn và biểu đồ. Thuần, không đụng tới `$`.

import { COLOR, mix } from './colors'
import { dateKey, duration, shortWeekday } from './dates'
import type { DayStats } from './day'
import { OUTLINE, SOLID } from './icons'

export const FONT = "font-family=\"'Segoe UI', system-ui, sans-serif\""

export const svg = (width: number, height: number, body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`

export const xml = (value: string): string =>
  value
    .replace(/[\u0000-\u001f]/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

// ---- Biểu tượng ------------------------------------------------------------

export type IconName = keyof typeof OUTLINE

const drawn = (body: string, size: number, paint: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" ${paint}>${body}</svg>`

export const icon = (name: IconName, color: string, size = 16): string =>
  drawn(
    // Vài hình có chấm đặc nằm trong nét.
    OUTLINE[name].replaceAll('$', color),
    size,
    `fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"`,
  )

/** Bản đặc của một biểu tượng, ví dụ cờ đã đặt ưu tiên. */
export const solidIcon = (name: keyof typeof SOLID, color: string, size = 14): string =>
  drawn(SOLID[name], size, `fill="${color}"`)

/**
 * Bản gọn của một hình cho `Client`, nơi cả cây chỉ được 100.000 ký tự: nháy đơn để không phải
 * thoát ký tự, bỏ đầu nét tròn vì ở cỡ 13 px không thấy khác.
 */
export const slim = (source: string): string =>
  source.replaceAll('"', "'").replace(" stroke-linecap='round' stroke-linejoin='round'", '')

/** Hình ▶ ba cạnh cho nút bắt đầu trên thẻ, ngắn hơn hình của bộ Solar bốn lần. */
export const playMark = (color: string, size = 14): string =>
  `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 14 14' fill='none' stroke='${color}' stroke-width='${size < 14 ? 1.4 : 1}' stroke-linejoin='round'><path d='M3 2L12 7L3 12Z'/></svg>`

/** Hai vạch ❚❚ trong nhãn thời lượng của việc đang chạy. */
export const pauseMark = (color: string): string =>
  `<svg xmlns='http://www.w3.org/2000/svg' width='11' height='11' fill='${color}'><path d='M2.5 2h2v7h-2zM6.5 2h2v7h-2z'/></svg>`

/**
 * Vòng tròn đánh dấu xong. Mục tiêu đang thực hiện có vòng tím (muc-tieu.md 3.2). Nét vòng nằm
 * trọn trên điểm ảnh nên không nhoè.
 */
export const checkCircle = (isDone: boolean, size = 16, ring: string = COLOR.faint): string => {
  const at = (n: number): number => Math.round((n * size) / 2) / 10
  const mid = size / 2

  return `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' fill='none' stroke='${
    isDone ? '#fff' : ring
  }'><circle cx='${mid}' cy='${mid}' ${
    isDone ? `r='${mid}' fill='${COLOR.green}' stroke='none'` : `r='${mid - 0.5}'`
  }/><path d='M${at(6.6)} ${at(10.4)}l${at(2.3)} ${at(2.3)} ${at(4.6)}-${at(5)}' stroke-width='1.3' stroke-linecap='round'/></svg>`
}

/** Vòng tròn đặc: màu channel. */
export const dot = (color: string, size = 12): string =>
  svg(
    size,
    size,
    `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 1}" fill="${color}"/>`,
  )

export const PLAY = icon('play', COLOR.soft, 14)

/** Ngày đang chọn, hay hôm nay: số trắng trong vòng tròn xanh. */
export const dayDot = (
  day: string,
  size = 24,
  font = size / 2,
  fill: string = COLOR.accent,
): string =>
  svg(
    size,
    size,
    `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="${fill}"/><text x="${size / 2}" y="${size / 2 + font / 3}" text-anchor="middle" font-size="${font}" font-weight="600" fill="#fff" ${FONT}>${xml(day)}</text>`,
  )

/** Bề ngang của nhãn thời lượng, px: dấu và khoảng trắng hẹp bằng nửa chữ số. */
export const chipWidth = (label: string): number =>
  Math.round([...label].reduce((sum, letter) => sum + (/[\s:/]/.test(letter) ? 3 : 6.1), 9))

/** Nhãn thời lượng bo góc 4; timer đang chạy thì xanh lá. */
export const chip = (label: string, isLive = false): string => {
  const width = chipWidth(label)
  const fill = isLive ? mix(COLOR.green, COLOR.card, 0.3) : COLOR.badge

  return svg(
    width,
    18,
    `<rect width="${width}" height="18" rx="4" fill="${fill}"/><text x="${width / 2}" y="12.7" text-anchor="middle" font-size="10.5" font-weight="600" fill="${isLive ? COLOR.green : COLOR.soft}" ${FONT}>${xml(label)}</text>`,
  )
}

// ---- Biểu đồ ---------------------------------------------------------------

// Hai màu này đã qua kiểm mù màu và tương phản trên nền thẻ tối.
export const ACTUAL = '#D95926'
export const PLANNED = '#3987E5'

/** Bước lưới tròn để có từ hai tới bốn vạch. */
export const gridStep = (max: number): number =>
  [15, 30, 60, 120, 180, 240, 360].find(step => max / step <= 4) ?? 480

/** Cột bo góc trên, vuông ở chân. */
export const column = (x: number, base: number, width: number, height: number, fill: string): string => {
  const r = Math.min(4, height)

  return `<path d="M${x} ${base}v${-(height - r)}q0 ${-r} ${r} ${-r}h${width - 2 * r}q${r} 0 ${r} ${r}v${height - r}z" fill="${fill}"/>`
}

const runningTotal = (values: number[]): number[] => {
  let sum = 0

  return values.map(value => {
    sum += value

    return sum
  })
}

/** Thời gian vào mục tiêu cộng dồn trong tuần, so với tuần trước. */
export const goalChart = (
  thisWeek: DayStats[],
  lastWeek: DayStats[],
  now: number,
  width: number,
): string => {
  const height = 104
  const base = 66
  const top = 10
  const right = width - 40
  const today = dateKey(now)
  const current = runningTotal(thisWeek.filter(s => s.key <= today).map(s => s.goalMinutes))
  const previous = runningTotal(lastWeek.map(s => s.goalMinutes))
  const max = Math.max(1, ...current, ...previous)
  const x = (index: number): number => Math.round(8 + (index * (right - 8)) / 6)
  const y = (minutes: number): number => Math.round(base - (minutes / max) * (base - top))
  const line = (values: number[]): string =>
    values.map((value, i) => `${i === 0 ? 'M' : 'L'}${x(i)} ${y(value)}`).join('')
  const lastIndex = current.length - 1
  const lastValue = current[lastIndex] ?? 0

  return svg(
    width,
    height,
    [
      `<path d="${line(previous)}" fill="none" stroke="#626264" stroke-width="2" stroke-linejoin="round"/>`,
      `<text x="${right + 6}" y="${y(previous[6] ?? 0) + 4}" font-size="10.5" fill="${COLOR.soft}" ${FONT}>${duration(previous[6] ?? 0)}</text>`,
      lastIndex >= 0
        ? `<path d="${line(current)}" fill="none" stroke="${COLOR.chart}" stroke-width="2" stroke-linejoin="round"/><circle cx="${x(lastIndex)}" cy="${y(lastValue)}" r="4" fill="${COLOR.chart}" stroke="${COLOR.card}" stroke-width="2"/>`
        : '',
      ...thisWeek.map(
        (s, i) =>
          `<text x="${x(i)}" y="${base + 17}" text-anchor="middle" font-size="10.5" font-weight="${s.key === today ? 700 : 400}" fill="${s.key === today ? COLOR.purple : COLOR.faint}" ${FONT}>${shortWeekday(s.key)}</text>`,
      ),
      `<path d="M4 ${base + 32}h12" stroke="${COLOR.chart}" stroke-width="2"/><text x="21" y="${base + 36}" font-size="10.5" fill="${COLOR.soft}" ${FONT}>Tuần này</text>`,
      `<path d="M86 ${base + 32}h12" stroke="#626264" stroke-width="2"/><text x="103" y="${base + 36}" font-size="10.5" fill="${COLOR.soft}" ${FONT}>Tuần trước</text>`,
    ].join(''),
  )
}

// ---- Lịch và thanh phải ----------------------------------------------------

/** Đường răng cưa ở hai đầu giờ làm việc: mỗi răng 10 px, cao 6 px. */
export const zigzag = (width: number, color: string): string =>
  `<svg xmlns='http://www.w3.org/2000/svg' width='${Math.round(width)}' height='7' fill='none' stroke='${color}' stroke-opacity='.6'><path d='M0 6.5${'l5-6l5 6'.repeat(Math.ceil(width / 10))}'/></svg>`

/** Lớp chấm của việc chưa đặt giờ: chấm cách nhau 7 px. */
export const dots = (width: number, height: number): string => {
  const rows = Array.from({ length: Math.ceil(height / 7) }, (_, i) => `M3.5 ${3.5 + i * 7}H${Math.round(width)}`)

  return `<svg xmlns='http://www.w3.org/2000/svg' width='${Math.round(width)}' height='${Math.round(height)}' stroke='#ffff96' stroke-opacity='.25' stroke-width='.9' stroke-linecap='round' stroke-dasharray='0 7'><path d='${rows.join('')}'/></svg>`
}

/** Bề rộng của `sideShade`, px. */
export const SHADE_PX = 16

/** Bóng thanh phải đổ sang vùng chính; Svg cao tối đa 4096. */
export const sideShade = (height: number): string => {
  const tall = Math.min(4096, Math.round(height))

  return `<svg xmlns='http://www.w3.org/2000/svg' width='${SHADE_PX}' height='${tall}'><defs><linearGradient id='s'><stop stop-opacity='0'/><stop offset='.5' stop-opacity='.16'/><stop offset='1' stop-opacity='.7'/></linearGradient></defs><rect width='${SHADE_PX}' height='${tall}' fill='url(#s)'/></svg>`
}
