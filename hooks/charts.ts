// Biểu đồ của màn Số liệu: hình SVG dựng từ số đã tính sẵn.

import { COLOR } from './colors'
import { dayLabel, duration, rangeLabel, shortDay, shortWeekday, weekday } from './dates'
import type { Share, Size, Stats, Step } from './numbers'
import { ACTUAL, FONT, PLANNED, column, gridStep, svg, xml } from './pictures'

const HEIGHT = 245
const LEFT = 44
const TOP = 12
const BASE = 205
/** Vạch Kế hoạch trên cột Thực tế. */
export const PLAN_LINE = '#DCDCDC'

const word = (
  text: string,
  x: number,
  y: number,
  { size = 11, color = COLOR.soft, anchor = 'middle', weight = 500 }: {
    size?: number
    color?: string
    anchor?: 'start' | 'middle' | 'end'
    weight?: number
  } = {},
): string =>
  `<text x="${Math.round(x)}" y="${Math.round(y)}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${color}" ${FONT}>${xml(text)}</text>`

/** "Thứ Năm, 24 tháng 12", hay "21 – 27/12" khi cột là một tuần. */
export const stepName = (step: Step, isWeekly: boolean): string =>
  isWeekly ? rangeLabel(step.from, step.to) : `${weekday(step.from)}, ${dayLabel(step.from)}`

/** Các khúc chồng lên nhau, cách nhau 2 px; chỉ khúc trên cùng bo góc. */
const stack = (
  step: Step,
  groups: Stats['groups'],
  x: number,
  width: number,
  y: (minutes: number) => number,
): string => {
  const shown = groups.filter(g => (step.parts[g.id] ?? 0) > 0)
  let below = 0

  return shown
    .map((group, i) => {
      const from = y(below)
      below += step.parts[group.id] ?? 0
      const gap = i === 0 ? 0 : 2
      const height = Math.max(2, from - y(below) - gap)

      return i === shown.length - 1
        ? column(x, from - gap, width, height, group.color)
        : `<rect x="${x}" y="${from - gap - height}" width="${width}" height="${height}" fill="${group.color}"/>`
    })
    .join('')
}

/** Từng ngày hay từng tuần: Thực tế chồng theo nhóm màu, hoặc hai cột Kế hoạch và Thực tế. */
export const stepChart = (
  { steps, groups, isWeekly }: Stats,
  mode: 'actual' | 'both',
  today: string,
  width: number,
): string => {
  const max = Math.max(60, ...steps.map(x => Math.max(x.actualMinutes, x.planMinutes)))
  const grid = gridStep(max)
  const ceiling = Math.ceil(max / grid) * grid
  const y = (minutes: number): number => Math.round(BASE - (minutes / ceiling) * (BASE - TOP))
  const slot = (width - LEFT) / steps.length
  const isRoomy = slot >= 24
  // Chật thì chỉ viết vài mốc ngày, cách nhau đủ một nhãn.
  const every = Math.max(1, Math.ceil((isWeekly ? 44 : isRoomy ? 24 : 40) / slot))
  const wide = Math.max(3, Math.min(mode === 'both' ? 22 : 34, Math.floor(mode === 'both' ? (slot - 10) / 2 : slot * 0.6)))
  const parts: string[] = []

  for (let minutes = 0; minutes <= ceiling; minutes += grid) {
    parts.push(
      `<path d="M${LEFT} ${y(minutes)}.5H${width}" stroke="${minutes === 0 ? COLOR.ring : COLOR.rule}"/>`,
      word(duration(minutes), LEFT - 8, y(minutes) + 4, { size: 10.5, anchor: 'end' }),
    )
  }

  steps.forEach((step, i) => {
    const center = LEFT + slot * (i + 0.5)
    const left = Math.round(center - wide / 2)
    const names = groups
      .filter(g => (step.parts[g.id] ?? 0) > 0)
      .map(g => `${g.title} ${duration(step.parts[g.id] ?? 0)}`)
    const tip = [
      stepName(step, isWeekly),
      `Thực tế ${duration(step.actualMinutes)}`,
      `Kế hoạch ${duration(step.planMinutes)}`,
      ...(mode === 'actual' && names.length > 1 ? names : []),
    ].join('\n')
    const marks =
      mode === 'both'
        ? [
            step.planMinutes > 0
              ? column(Math.round(center - wide - 1), BASE, wide, Math.max(2, BASE - y(step.planMinutes)), PLANNED)
              : '',
            step.actualMinutes > 0
              ? column(Math.round(center + 1), BASE, wide, Math.max(2, BASE - y(step.actualMinutes)), ACTUAL)
              : '',
          ]
        : [
            step.actualMinutes > 0 ? stack(step, groups, left, wide, y) : '',
            step.planMinutes > 0
              ? `<path d="M${left - 5} ${y(step.planMinutes)}h${wide + 10}" stroke="${PLAN_LINE}" stroke-width="2" stroke-dasharray="4 3"/>`
              : '',
          ]
    const isNow = step.from <= today && today <= step.to
    const paint = { color: isNow ? COLOR.ink : COLOR.soft, weight: isNow ? 700 : 500 }

    parts.push(
      `<g><title>${xml(tip)}</title><rect x="${Math.round(center - slot / 2)}" y="${TOP}" width="${Math.max(1, Math.floor(slot))}" height="${BASE - TOP + 34}" fill="#000" fill-opacity="0"/>${marks.join('')}</g>`,
    )

    if (i % every === 0) {
      parts.push(
        ...(isWeekly || !isRoomy
          ? [word(shortDay(step.from), center, BASE + 18, paint)]
          : [
              word(shortWeekday(step.from), center, BASE + 18, paint),
              word(String(Number(step.from.slice(8))), center, BASE + 33, paint),
            ]),
      )
    }
  })

  return svg(width, HEIGHT, parts.join(''))
}

/** Vòng tròn chia phần; giữa vòng là tổng. */
export const donut = (shares: Share[], size: number): string => {
  const total = shares.reduce((all, x) => all + x.actualMinutes, 0)
  const mid = size / 2
  const r = mid - 11
  const round = 2 * Math.PI * r
  const shown = shares.filter(x => x.actualMinutes > 0)
  // Khe giữa hai phần; một phần duy nhất thì vòng kín.
  const gap = shown.length > 1 ? 2 : 0
  let at = 0
  const arcs = shown.map(({ title, color, actualMinutes }) => {
    const long = (actualMinutes / total) * round
    const arc = `<circle cx="${mid}" cy="${mid}" r="${r}" fill="none" stroke="${color}" stroke-width="18" stroke-dasharray="${Math.max(1, long - gap).toFixed(1)} ${round.toFixed(1)}" stroke-dashoffset="${(-at).toFixed(1)}" transform="rotate(-90 ${mid} ${mid})"><title>${xml(`${title} ${duration(actualMinutes)}`)}</title></circle>`
    at += long

    return arc
  })

  return svg(
    size,
    size,
    [
      ...arcs,
      word(duration(total), mid, mid + 6, { size: 18, weight: 600, color: COLOR.ink }),
    ].join(''),
  )
}

/** Kế hoạch và Thực tế trung bình của việc cùng cỡ, mỗi cỡ hai thanh ngang. */
export const sizeChart = (sizes: Size[], width: number): string => {
  const row = 46
  const left = 92
  const right = width - 46
  const max = Math.max(1, ...sizes.map(x => Math.max(x.planMinutes, x.actualMinutes)))
  const long = (minutes: number): number => Math.max(2, Math.round((minutes / max) * (right - left)))
  const barOf = (y: number, minutes: number, fill: string): string =>
    `<rect x="${left}" y="${y}" width="${long(minutes)}" height="10" rx="3" fill="${fill}"/>${word(duration(minutes), left + long(minutes) + 7, y + 9, { size: 10.5, anchor: 'start' })}`

  return svg(
    width,
    sizes.length * row,
    sizes
      .map(({ title, count, planMinutes, actualMinutes }, i) => {
        const y = i * row
        const tip = `${title}: ${count} việc\nKế hoạch ${duration(planMinutes)}\nThực tế ${duration(actualMinutes)}`

        return `<g><title>${xml(tip)}</title><rect x="0" y="${y}" width="${width}" height="${row}" fill="#000" fill-opacity="0"/>${word(title, 0, y + 19, { size: 12, anchor: 'start', color: COLOR.ink })}${word(`${count} việc`, 0, y + 34, { size: 10.5, anchor: 'start' })}${barOf(y + 10, planMinutes, PLANNED)}${barOf(y + 24, actualMinutes, ACTUAL)}</g>`
      })
      .join(''),
  )
}

/** Mẫu màu trong chú giải: ô vuông cho cột, vạch đứt cho Kế hoạch. */
export const swatch = (color: string): string =>
  svg(10, 10, `<rect width="10" height="10" rx="2.5" fill="${color}"/>`)

export const dashMark = svg(
  16,
  10,
  `<path d="M0 5H16" stroke="${PLAN_LINE}" stroke-width="2" stroke-dasharray="4 3"/>`,
)
