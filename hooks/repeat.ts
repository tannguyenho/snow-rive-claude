// Việc lặp lại: quy tắc, sinh lần, sửa series (viec.md mục 3.7). Thuần.

import type { Data, Rule, Series, Task } from '../types'
import {
  MINUTE,
  addDays,
  dateKey,
  daysBetween,
  daysInMonth,
  hourLabel,
  mondayOf,
  shortWeekdayName,
  timeOn,
  weekdayName,
  weekdayOf,
} from './dates'
import { linkGoal, patchTask, putTask } from './model'

/** Sinh sẵn các lần từ hôm nay tới hết ngần này ngày sau. */
const AHEAD_DAYS = 14

const NTH = ['', 'đầu tiên', 'thứ hai', 'thứ ba', 'thứ tư', 'cuối cùng']

export const nthName = (nth: number): string => NTH[nth] ?? ''

const monthsBetween = (from: string, to: string): number =>
  (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
  Number(to.slice(5, 7)) -
  Number(from.slice(5, 7))

/** Ngày này có thuộc quy tắc không, đếm "mỗi N" từ `from`. */
export const isRuleDay = (rule: Rule, from: string, key: string, workdays: number[]): boolean => {
  const day = Number(key.slice(8))
  const month = Number(key.slice(5, 7))
  const last = daysInMonth(Number(key.slice(0, 4)), month)

  if (key < from) {
    return false
  }

  switch (rule.kind) {
    case 'daily':
      return daysBetween(from, key) % rule.every === 0
    case 'workdays':
      return workdays.includes(weekdayOf(key))
    case 'weekly':
      return (
        rule.days.includes(weekdayOf(key)) &&
        (daysBetween(mondayOf(from), mondayOf(key)) / 7) % rule.every === 0
      )
    case 'monthly':
      return monthsBetween(from, key) % rule.every === 0 && day === Math.min(rule.day, last)
    case 'nth':
      return (
        monthsBetween(from, key) % rule.every === 0 &&
        weekdayOf(key) === rule.weekday &&
        (rule.nth === 5 ? day + 7 > last : Math.ceil(day / 7) === rule.nth)
      )
    case 'yearly':
      return month === rule.month && day === Math.min(rule.day, last)
  }
}

/** "Mỗi tuần T2, T4 · 07:00". */
export const ruleLabel = (rule: Rule, at?: number): string => {
  const every = (unit: string, count: number): string =>
    count === 1 ? `Mỗi ${unit}` : `Mỗi ${count} ${unit}`
  const text = (): string => {
    switch (rule.kind) {
      case 'daily':
        return every('ngày', rule.every)
      case 'workdays':
        return 'Các ngày trong lịch làm việc'
      case 'weekly':
        return `${every('tuần', rule.every)} ${[1, 2, 3, 4, 5, 6, 0]
          .filter(day => rule.days.includes(day))
          .map(shortWeekdayName)
          .join(', ')}`
      case 'monthly':
        return `${every('tháng', rule.every)}, ngày ${rule.day}`
      case 'nth':
        return `${every('tháng', rule.every)}, ${weekdayName(rule.weekday)} ${nthName(rule.nth)}`
      case 'yearly':
        return `Mỗi năm, ngày ${rule.day}/${rule.month}`
    }
  }

  return `${text()}${at === undefined ? '' : ` · ${hourLabel(at)}`}`
}

/** Quy tắc mặc định của một loại, chọn sẵn theo ngày dự định. */
export const defaultRule = (kind: Rule['kind'], date: string): Rule => {
  const day = Number(date.slice(8))

  switch (kind) {
    case 'daily':
      return { kind, every: 1 }
    case 'workdays':
      return { kind }
    case 'weekly':
      return { kind, days: [weekdayOf(date)], every: 1 }
    case 'monthly':
      return { kind, day, every: 1 }
    case 'nth':
      return { kind, nth: Math.min(5, Math.ceil(day / 7)), weekday: weekdayOf(date), every: 1 }
    case 'yearly':
      return { kind, month: Number(date.slice(5, 7)), day }
  }
}

export const seriesOf = (d: Data, task: Task): Series | undefined =>
  d.series.find(s => s.id === task.series?.id)

const templateOf = (task: Task): Series['template'] => ({
  title: task.title,
  planMinutes: task.planMinutes,
  channelId: task.channelId,
  ...(task.priority === undefined ? {} : { priority: task.priority }),
  ...(task.goalId === undefined ? {} : { goalId: task.goalId }),
  ...(task.note === undefined ? {} : { note: task.note }),
  ...(task.subtasks === undefined
    ? {}
    : { subtasks: task.subtasks.map(s => ({ ...s, isDone: false })) }),
})

const boxAt = (date: string, at: number, planMinutes: number) => {
  const from = timeOn(date, at)

  return { from, to: from + planMinutes * MINUTE }
}

/** Sinh các lần còn thiếu trong 14 ngày tới; chạy lại bao nhiêu lần cũng như nhau. */
export const generate = (d: Data, now: number): Data => {
  const today = dateKey(now)
  let nextId = d.nextId
  const made: Task[] = []

  for (const series of d.series) {
    if (series.isStopped === true) {
      continue
    }

    const taken = new Set(
      [...d.tasks, ...d.trash.map(item => item.task)]
        .filter(t => t.series?.id === series.id)
        .map(t => t.series?.date),
    )

    for (let i = 0; i <= AHEAD_DAYS; i += 1) {
      const date = addDays(today, i)

      if (
        taken.has(date) ||
        series.skipped.includes(date) ||
        !isRuleDay(series.rule, series.from, date, d.workdays)
      ) {
        continue
      }

      const { subtasks, ...template } = series.template
      const id = String(nextId)
      nextId += 1
      made.push({
        ...template,
        id,
        isDone: false,
        createdAt: now,
        date,
        series: { id: series.id, date },
        history: [{ at: now, by: 'system', what: 'Tạo việc từ việc lặp lại' }],
        ...(series.at === undefined
          ? {}
          : { boxes: [boxAt(date, series.at, template.planMinutes)] }),
        ...(subtasks === undefined
          ? {}
          : {
              subtasks: subtasks.map(s => {
                nextId += 1

                return { ...s, id: String(nextId - 1) }
              }),
            }),
      })
    }
  }

  return made.length === 0 ? d : { ...d, tasks: [...d.tasks, ...made], nextId }
}

/** Các lần một thao tác series đụng tới: chưa xong, ngày gốc từ ngày mai (FR-VIEC-40). */
const inScope = (task: Task, seriesId: string, today: string): boolean =>
  task.series?.id === seriesId && !task.isDone && task.series.date > today

/** Lần chưa ai đụng tới: vẫn đúng ngày gốc và giống hệt mẫu. */
const isUntouched = (d: Data, task: Task, series: Series): boolean => {
  const plain = (template: Series['template']): string =>
    JSON.stringify([
      template.title,
      template.planMinutes,
      template.channelId,
      template.priority,
      template.goalId,
      template.note,
      template.subtasks?.map(s => [s.title, s.planMinutes]),
    ])

  return (
    task.date === task.series?.date &&
    task.due === undefined &&
    task.subtasks?.some(s => s.isDone) !== true &&
    !d.logs.some(l => l.taskId === task.id) &&
    plain(templateOf(task)) === plain(series.template)
  )
}

const detach = (task: Task): Task => {
  const { series: _series, ...rest } = task

  return rest
}

const patchSeries = (d: Data, id: string, patch: Partial<Series>): Data => ({
  ...d,
  series: d.series.map(s => (s.id === id ? { ...s, ...patch } : s)),
})

/** Áp quy tắc mới cho các lần từ ngày mai, rồi sinh lần còn thiếu. */
const applyRule = (d: Data, now: number, next: Series): Data => {
  const today = dateKey(now)
  const old = d.series.find(s => s.id === next.id) ?? next
  const skipped = [...next.skipped]
  const tasks = d.tasks.flatMap((task): Task[] => {
    if (!inScope(task, next.id, today)) {
      return [task]
    }

    const date = task.series?.date ?? ''
    const isKept = isRuleDay(next.rule, next.from, date, d.workdays)
    const isPlain = isUntouched(d, task, old)

    if (!isKept) {
      if (isPlain) {
        return []
      }

      skipped.push(date)

      return [
        {
          ...detach(task),
          history: [...(task.history ?? []), { at: now, by: 'user', what: 'Tách khỏi việc lặp lại' }],
        },
      ]
    }

    if (old.at === next.at || task.date !== date) {
      return [task]
    }

    const { boxes: _boxes, ...rest } = task

    return [
      next.at === undefined ? rest : { ...rest, boxes: [boxAt(date, next.at, task.planMinutes)] },
    ]
  })

  return generate({ ...patchSeries(d, next.id, { ...next, skipped }), tasks }, now)
}

/** Bật lặp cho một việc, hay đổi quy tắc của series nó đang thuộc. */
export const setRepeat = (before: Data, now: number, id: string, rule: Rule, at?: number): Data => {
  const today = dateKey(now)
  const start = before.tasks.find(t => t.id === id)

  if (start === undefined || start.isDone) {
    return before
  }

  const d = start.date === null ? putTask(before, now, id, { date: today }) : before
  const task = d.tasks.find(t => t.id === id) ?? start
  const date = task.date ?? today
  const current = seriesOf(d, task)

  if (current !== undefined && current.isStopped !== true) {
    const { at: _at, ...rest } = current

    return applyRule(d, now, {
      ...rest,
      rule,
      from: task.series?.date ?? date,
      ...(at === undefined ? {} : { at }),
    })
  }

  const series: Series = {
    id: String(d.nextId),
    rule,
    from: date,
    ...(at === undefined ? {} : { at }),
    template: templateOf(task),
    skipped: [],
  }
  const first = patchTask({ ...d, nextId: d.nextId + 1, series: [...d.series, series] }, id, t => ({
    ...t,
    series: { id: series.id, date },
    ...(at !== undefined && t.boxes === undefined && timeOn(date, at) > now
      ? { boxes: [boxAt(date, at, t.planMinutes)] }
      : {}),
  }))

  return generate(first, now)
}

/** Dừng lặp: bỏ các lần chưa ai đụng tới từ ngày mai, lần đã sửa thành việc thường. */
export const stopRepeat = (d: Data, now: number, id: string): Data => {
  const series = d.series.find(s => s.id === id)
  const today = dateKey(now)

  return series === undefined
    ? d
    : {
        ...patchSeries(d, id, { isStopped: true }),
        tasks: d.tasks.flatMap(task =>
          !inScope(task, id, today) ? [task] : isUntouched(d, task, series) ? [] : [detach(task)],
        ),
      }
}

/** "Cập nhật mọi lần chưa xong theo việc này". */
export const updateRepeat = (d: Data, now: number, taskId: string): Data => {
  const task = d.tasks.find(t => t.id === taskId)
  const id = task?.series?.id

  if (task === undefined || id === undefined) {
    return d
  }

  const today = dateKey(now)
  const template = templateOf(task)
  let nextId = d.nextId
  const tasks = d.tasks.map((other): Task => {
    if (other === task || !inScope(other, id, today)) {
      return other
    }

    const { priority: _p, goalId: _g, note: _n, subtasks: _s, ...rest } = other
    const { subtasks, ...fields } = template

    return {
      ...rest,
      ...fields,
      ...(subtasks === undefined
        ? {}
        : {
            subtasks: subtasks.map(s => {
              nextId += 1

              return { ...s, id: String(nextId - 1) }
            }),
          }),
    }
  })
  const updated = { ...patchSeries(d, id, { template }), tasks, nextId }

  return task.goalId === undefined ? updated : linkGoal(updated, taskId, task.goalId)
}

/** Đổi lịch làm việc: series "Các ngày trong lịch làm việc" tính lại từ ngày mai. */
export const setWorkdays = (before: Data, now: number, workdays: number[]): Data =>
  before.series
    .filter(s => s.rule.kind === 'workdays' && s.isStopped !== true)
    .reduce((d, series) => applyRule(d, now, series), { ...before, workdays })
