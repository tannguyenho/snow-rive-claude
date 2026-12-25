// Số liệu của một khoảng ngày: tính từ bản ghi thời gian và việc. Thuần, không vẽ gì.

import type { Data, StatsView, Task } from '../types'
import { COLOR } from './colors'
import {
  MINUTE,
  addDays,
  addMonths,
  dateKey,
  daysBetween,
  daysInMonth,
  keyStart,
  mondayOf,
  nextDayStart,
  toMinutes,
  weekdayOf,
} from './dates'
import { eventsOn, plannedDay } from './day'
import { PALETTE, PRIORITIES, logsNow, priorityOf } from './model'

export type Range = { from: string; to: string }
export type StatsFilter = Pick<StatsView, 'channels' | 'priorities' | 'kind' | 'hasWeekend'>
export type StatsColor = StatsView['color']

export const EVERYTHING: StatsFilter = {
  channels: [],
  priorities: [],
  kind: 'all',
  hasWeekend: true,
}

/** Một phần của tổng: một channel, một mục tiêu, một việc. */
export type Share = {
  id: string
  title: string
  color: string
  count: number
  planMinutes: number
  actualMinutes: number
}

/** Một cột của biểu đồ: một ngày, hay một tuần khi khoảng dài. */
export type Step = Range & {
  planMinutes: number
  actualMinutes: number
  doneCount: number
  /** Thực tế chia theo nhóm màu. */
  parts: Record<string, number>
}

/** Việc cùng cỡ: Kế hoạch và Thực tế trung bình của một việc. */
export type Size = { title: string; count: number; planMinutes: number; actualMinutes: number }

export type Stats = Range & {
  isWeekly: boolean
  steps: Step[]
  /** Các nhóm màu có mặt, theo thứ tự cố định để màu không đổi khi lọc. */
  groups: { id: string; title: string; color: string }[]
  planMinutes: number
  actualMinutes: number
  activeDays: number
  doneCount: number
  taskCount: number
  channels: Share[]
  goals: Share[]
  tasks: Share[]
  sizes: Size[]
}

/** Dài hơn chừng này thì gộp theo tuần: cột mỏng nữa là không đọc được. */
const DAYS_SHOWN = 45
const MAX_DAYS = 366

/** Hai màu đã qua kiểm mù màu trên nền thẻ tối, cùng cặp với Thực tế và Kế hoạch. */
const KINDS = [
  { id: 'repeat', title: 'Việc lặp', color: '#3987E5' },
  { id: 'once', title: 'Việc một lần', color: '#D95926' },
] as const
const GONE = { id: 'gone', title: 'Việc đã xoá', color: COLOR.faint }
const NO_GOAL = { id: '', title: 'Không có mục tiêu', color: COLOR.faint }

const SIZES = [
  { title: 'Tới 15p', max: 15 },
  { title: '16 – 30p', max: 30 },
  { title: '31 – 45p', max: 45 },
  { title: '46p – 1g', max: 60 },
  { title: '1g – 1g30', max: 90 },
  { title: 'Trên 1g30', max: Infinity },
]

// ---- Khoảng ngày -----------------------------------------------------------

/** Hai đầu theo đúng thứ tự, không dài quá một năm. */
export const spanOf = (from: string, to: string): Range => {
  const [first, last] = from <= to ? [from, to] : [to, from]

  return { from: first, to: daysBetween(first, last) < MAX_DAYS ? last : addDays(first, MAX_DAYS - 1) }
}

const monthEnd = (first: string): string =>
  `${first.slice(0, 8)}${daysInMonth(Number(first.slice(0, 4)), Number(first.slice(5, 7)))}`

/** Khoảng đang xem: tuần, tháng hay quý chứa `day`, hoặc khoảng người dùng tự chọn. */
export const rangeOf = ({ unit, from, to }: StatsView, day: string): Range => {
  const month = `${day.slice(0, 8)}01`

  switch (unit) {
    case 'week':
      return { from: mondayOf(day), to: addDays(mondayOf(day), 6) }
    case 'month':
      return { from: month, to: monthEnd(month) }
    case 'quarter': {
      const first = addMonths(month, -((Number(day.slice(5, 7)) - 1) % 3))

      return { from: first, to: monthEnd(addMonths(first, 2)) }
    }
    case 'range':
      return spanOf(from ?? day, to ?? from ?? day)
  }
}

export const isWeekend = (key: string): boolean => [0, 6].includes(weekdayOf(key))

const daysIn = ({ from, to }: Range, hasWeekend: boolean): string[] =>
  Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => addDays(from, i)).filter(
    key => hasWeekend || !isWeekend(key),
  )

// ---- Thời gian đã đi vào đâu -----------------------------------------------

type Piece = { key: string; ms: number; taskId: string; title: string; task: Task | undefined }

const isWanted = (task: Task | undefined, { channels, priorities, kind }: StatsFilter): boolean =>
  task === undefined
    ? channels.length + priorities.length === 0 && kind === 'all'
    : (channels.length === 0 || channels.includes(task.channelId)) &&
      (priorities.length === 0 || priorities.includes(priorityOf(task).id)) &&
      (kind === 'all' || (kind === 'repeat') === (task.series !== undefined))

/**
 * Từng mẩu thời gian trong khoảng, và việc xếp vào từng ngày. Việc xong mà không có bản ghi nào
 * thì Kế hoạch được tính là đã làm, vào ngày của nó (ADR-0004).
 */
const collect = (d: Data, range: Range, filter: StatsFilter, now: number) => {
  const days = new Set(daysIn(range, filter.hasWeekend))
  const today = dateKey(now)
  const logs = logsNow(d, now)
  const logged = new Set(logs.map(l => l.taskId))
  const known = new Map([...d.trash.map(t => t.task), ...d.tasks].map(t => [t.id, t]))
  const wanted = d.tasks.filter(t => isWanted(t, filter))
  const pieces: Piece[] = [
    ...logs.map(l => ({
      key: dateKey(l.startedAt),
      ms: l.endedAt - l.startedAt,
      taskId: l.taskId,
      title: known.get(l.taskId)?.title ?? l.title,
      task: known.get(l.taskId),
    })),
    ...wanted
      .filter(t => t.isDone && t.date !== null && !logged.has(t.id))
      .map(t => ({
        key: t.date ?? '',
        ms: t.planMinutes * MINUTE,
        taskId: t.id,
        title: t.title,
        task: t,
      })),
  ].filter(piece => days.has(piece.key) && isWanted(piece.task, filter))
  const planned = wanted.flatMap(task => {
    const key = plannedDay(task, today)

    return key !== null && days.has(key) ? [{ key, task }] : []
  })

  return { days: [...days], logs, pieces, planned }
}

type Group = { id: string; title: string; color: string }

const groupsBy = (d: Data, by: StatsColor): Group[] =>
  by === 'channel'
    ? d.channels.map(c => ({ id: c.id, title: c.name, color: PALETTE[c.color] ?? PALETTE[0] }))
    : by === 'priority'
      ? [...PRIORITIES]
      : [...KINDS]

const groupOf = (task: Task, by: StatsColor): string =>
  by === 'channel'
    ? task.channelId
    : by === 'priority'
      ? priorityOf(task).id
      : task.series === undefined
        ? 'once'
        : 'repeat'

const sum = (list: { ms: number }[]): number => toMinutes(list.reduce((all, x) => all + x.ms, 0))

const planSum = (list: { task: Task }[]): number =>
  list.reduce((all, x) => all + x.task.planMinutes, 0)

export const statsOf = (
  d: Data,
  range: Range,
  filter: StatsFilter,
  color: StatsColor,
  now: number,
): Stats => {
  const { days, logs, pieces, planned } = collect(d, range, filter, now)
  const isWeekly = days.length > DAYS_SHOWN
  const colors = groupsBy(d, color)
  const colorOf = (task: Task | undefined): string => {
    const id = task === undefined ? GONE.id : groupOf(task, color)

    return colors.some(g => g.id === id) ? id : GONE.id
  }

  const steps = new Map<string, Step>()
  const stepOf = (key: string): string => (isWeekly ? mondayOf(key) : key)

  for (const key of days) {
    const id = stepOf(key)
    const step = steps.get(id)
    steps.set(id, {
      ...(step ?? { from: key, planMinutes: 0, actualMinutes: 0, doneCount: 0, parts: {} }),
      to: key,
    })
  }

  const byStep = <T extends { key: string }>(list: T[]): Map<string, T[]> => {
    const found = new Map<string, T[]>()

    for (const item of list) {
      const id = stepOf(item.key)
      found.set(id, [...(found.get(id) ?? []), item])
    }

    return found
  }
  const spent = byStep(pieces)
  const listed = byStep(planned)

  for (const [id, step] of steps) {
    const mine = spent.get(id) ?? []
    const tasks = listed.get(id) ?? []
    steps.set(id, {
      ...step,
      actualMinutes: sum(mine),
      planMinutes: planSum(tasks),
      doneCount: tasks.filter(t => t.task.isDone).length,
      parts: Object.fromEntries(
        [...new Set(mine.map(p => colorOf(p.task)))].map(group => [
          group,
          sum(mine.filter(p => colorOf(p.task) === group)),
        ]),
      ),
    })
  }

  /** Cộng theo một khoá, nhiều giờ nhất trước. */
  const shares = (
    keyOf: (task: Task | undefined, id: string) => Group,
  ): Share[] => {
    const rows = new Map<string, Group & { ms: number; plan: number; ids: Set<string> }>()
    const add = (group: Group, id: string, ms: number, plan: number): void => {
      const row = rows.get(group.id) ?? { ...group, ms: 0, plan: 0, ids: new Set<string>() }
      rows.set(group.id, {
        ...row,
        ms: row.ms + ms,
        plan: row.plan + plan,
        ids: row.ids.add(id),
      })
    }

    for (const p of pieces) {
      add(keyOf(p.task, p.taskId), p.taskId, p.ms, 0)
    }

    for (const { task } of planned) {
      add(keyOf(task, task.id), task.id, 0, task.planMinutes)
    }

    return [...rows.values()]
      .map(({ id, title, color: paint, ms, plan, ids }) => ({
        id,
        title,
        color: paint,
        count: ids.size,
        planMinutes: plan,
        actualMinutes: toMinutes(ms),
      }))
      .sort((a, b) => b.actualMinutes - a.actualMinutes || b.planMinutes - a.planMinutes)
  }

  const channels = groupsBy(d, 'channel')
  const titles = new Map(pieces.map(p => [p.taskId, p.title]))
  const seen = new Set(pieces.map(p => colorOf(p.task)))
  const goals = shares(task => {
    const goal = task?.goalId === undefined ? undefined : d.goals.find(g => g.id === task.goalId)

    return goal === undefined ? NO_GOAL : { id: goal.id, title: goal.title, color: COLOR.chart }
  })
  const done = planned.filter(x => x.task.isDone)

  return {
    ...range,
    isWeekly,
    steps: [...steps.values()],
    groups: [...colors, GONE].filter(g => seen.has(g.id)),
    planMinutes: planSum(planned),
    actualMinutes: sum(pieces),
    activeDays: new Set(pieces.filter(p => p.ms > 0).map(p => p.key)).size,
    doneCount: done.length,
    taskCount: planned.length,
    channels: shares(task => channels.find(c => c.id === task?.channelId) ?? GONE),
    // Việc không thuộc mục tiêu nào luôn đứng cuối.
    goals: [...goals.filter(g => g.id !== ''), ...goals.filter(g => g.id === '')],
    tasks: shares((task, id) => ({
      id,
      title: task?.title ?? titles.get(id) ?? '',
      color: channels.find(c => c.id === task?.channelId)?.color ?? COLOR.faint,
    })),
    sizes: sizesOf(
      done.map(x => x.task),
      logs,
    ),
  }
}

/** Việc đã xong có bấm giờ, chia theo cỡ: đoán giờ lệch bao nhiêu. */
const sizesOf = (done: Task[], logs: { taskId: string; startedAt: number; endedAt: number }[]): Size[] => {
  const spent = new Map<string, number>()

  for (const l of logs) {
    spent.set(l.taskId, (spent.get(l.taskId) ?? 0) + l.endedAt - l.startedAt)
  }

  const timed = done.filter(t => spent.has(t.id))

  return SIZES.flatMap(({ title, max }, i) => {
    const min = SIZES[i - 1]?.max ?? 0
    const mine = timed.filter(t => t.planMinutes > min && t.planMinutes <= max)

    return mine.length === 0
      ? []
      : [
          {
            title,
            count: mine.length,
            planMinutes: Math.round(mine.reduce((all, t) => all + t.planMinutes, 0) / mine.length),
            actualMinutes: Math.round(
              mine.reduce((all, t) => all + toMinutes(spent.get(t.id) ?? 0), 0) / mine.length,
            ),
          },
        ]
  })
}

/** Họp trong khoảng, theo lịch Google đang hiện; sự kiện cả ngày và lúc Rảnh không tính. */
export const meetingsIn = (
  d: Data,
  range: Range,
  hasWeekend: boolean,
): { count: number; minutes: number } => {
  const found = daysIn(range, hasWeekend).flatMap(key => {
    const start = keyStart(key)
    const end = nextDayStart(start)

    return eventsOn(d, key)
      .filter(e => e.isAllDay !== true && e.isFree !== true)
      .map(e => ({
        id: `${e.calendarId} ${e.id}`,
        ms: Math.min(e.to, end) - Math.max(e.from, start),
      }))
  })

  return { count: new Set(found.map(e => e.id)).size, minutes: sum(found) }
}

// ---- Xuất CSV --------------------------------------------------------------

/** Ô bắt đầu bằng = + - @ thì bảng tính chạy như công thức: thêm nháy đơn cho nó là chữ. */
const cell = (value: string | number): string => {
  const text = String(value)
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text

  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/** Mỗi hàng là một việc trong một ngày. */
export const csvOf = (d: Data, range: Range, filter: StatsFilter, now: number): string => {
  const { pieces, planned } = collect(d, range, filter, now)
  const rows = new Map<string, { key: string; title: string; task?: Task; plan: number; ms: number }>()
  const add = (key: string, id: string, title: string, task: Task | undefined, plan: number, ms: number): void => {
    const row = rows.get(`${key} ${id}`)
    rows.set(`${key} ${id}`, {
      key,
      title,
      ...(task === undefined ? {} : { task }),
      plan: (row?.plan ?? 0) + plan,
      ms: (row?.ms ?? 0) + ms,
    })
  }

  for (const { key, task } of planned) {
    add(key, task.id, task.title, task, task.planMinutes, 0)
  }

  for (const p of pieces) {
    add(p.key, p.taskId, p.title, p.task, 0, p.ms)
  }

  const lines = [...rows.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(({ key, title, task, plan, ms }) => [
      key,
      title,
      d.channels.find(c => c.id === task?.channelId)?.name ?? '',
      d.goals.find(g => g.id === task?.goalId)?.title ?? '',
      task === undefined ? '' : priorityOf(task).title,
      task === undefined ? '' : task.series === undefined ? 'Một lần' : 'Lặp',
      plan,
      toMinutes(ms),
      task?.isDone === true ? 'x' : '',
    ])
  const head = [
    'Ngày',
    'Việc',
    'Channel',
    'Mục tiêu',
    'Ưu tiên',
    'Loại việc',
    'Kế hoạch (phút)',
    'Thực tế (phút)',
    'Đã xong',
  ]

  // Dấu BOM để Excel đọc đúng tiếng Việt.
  return `\uFEFF${[head, ...lines].map(line => line.map(cell).join(',')).join('\r\n')}\r\n`
}
