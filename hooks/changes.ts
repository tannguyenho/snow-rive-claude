// Những gì Claude vừa đổi, tách theo từng thứ, để hoàn tác riêng từng cái (agent.md 3.12).

import type { Data, Goal, Series, Task } from '../types'
import { dayName, dateKey, duration } from './dates'
import { boxLabel } from './day'
import {
  bucketTitle,
  channelOf,
  closeRun,
  dueText,
  priorityOf,
} from './model'
import { ruleLabel } from './repeat'

export type Change = {
  /** "task:12", "goal:3", "series:9", hay "logs". */
  key: string
  title: string
  /** "Đã thêm", "Ngày: Hôm nay → Ngày mai". */
  text: string
}

const byId = <T extends { id: string }>(list: T[]): Map<string, T> =>
  new Map(list.map(item => [item.id, item]))

const isEqual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/** Từng phần của một việc, viết ra chữ để so. */
const taskParts = (d: Data, task: Task, today: string): Record<string, string> => ({
  Tên: task.title,
  Ngày: task.date === null ? `Lưu trữ · ${bucketTitle(task.bucket)}` : dayName(task.date, today),
  'Kế hoạch': duration(task.planMinutes),
  'Trạng thái': task.isDone ? 'đã xong' : 'chưa xong',
  Giờ: (task.boxes ?? []).map(boxLabel).join(', ') || 'không có',
  Channel: channelOf(d, task.channelId).name,
  'Ưu tiên': priorityOf(task).title,
  'Hạn chót': task.due === undefined ? 'không có' : dueText(task.due),
  'Mục tiêu': d.goals.find(g => g.id === task.goalId)?.title ?? 'không có',
  'Ghi chú': task.note ?? '',
  Subtask: JSON.stringify((task.subtasks ?? []).map(x => [x.title, x.isDone, x.planMinutes])),
})

/** Hai phần này dài: chỉ nói là đã đổi. */
const LONG = ['Ghi chú', 'Subtask']

const compare = (before: Record<string, string>, after: Record<string, string>): string =>
  Object.keys(after)
    .filter(name => before[name] !== after[name])
    .map(name => (LONG.includes(name) ? `Sửa ${name.toLowerCase()}` : `${name}: ${before[name]} → ${after[name]}`))
    .join(' · ') || 'Đã sửa'

const goalParts = (d: Data, goal: Goal): Record<string, string> => ({
  Tên: goal.title,
  Tuần: goal.week,
  Channel: channelOf(d, goal.channelId).name,
  'Trạng thái': goal.isDone ? 'đã hoàn thành' : 'chưa hoàn thành',
  'Ghi chú': goal.note ?? '',
})

const seriesText = (series: Series): string =>
  series.isStopped === true ? 'đã dừng lặp' : ruleLabel(series.rule, series.at)

/** So trước và sau lượt gần nhất của Claude. Lượt đó không có gì thì rỗng. */
export const changesOf = (d: Data, now: number): Change[] => {
  if (d.undo === null) {
    return []
  }

  const { before } = d.undo
  const today = dateKey(now)
  const oldSeries = byId(before.series)
  const newSeries = byId(d.series)
  const repeated = new Set(
    [...new Set([...oldSeries.keys(), ...newSeries.keys()])].filter(
      id => !isEqual(oldSeries.get(id), newSeries.get(id)),
    ),
  )
  const isAlone = (task: Task): boolean => task.series === undefined || !repeated.has(task.series.id)
  const oldTasks = byId(before.tasks)
  const newTasks = byId(d.tasks)
  // Chỉ nhật ký hay lúc sửa khác nhau thì không phải thay đổi của Claude.
  const isSame = (a: Task, b: Task): boolean =>
    isEqual({ ...a, history: undefined }, { ...b, history: undefined })

  return [
    ...[...repeated].map(id => {
      const [old, series] = [oldSeries.get(id), newSeries.get(id)]

      return {
        key: `series:${id}`,
        title: (series ?? old)?.template.title ?? '',
        text: `Lặp: ${old === undefined ? 'không' : seriesText(old)} → ${series === undefined ? 'không' : seriesText(series)}`,
      }
    }),
    ...d.tasks.filter(isAlone).flatMap(task => {
      const old = oldTasks.get(task.id)

      return old === undefined
        ? [{ key: `task:${task.id}`, title: task.title, text: 'Đã thêm việc' }]
        : isSame(old, task)
          ? []
          : [
              {
                key: `task:${task.id}`,
                title: task.title,
                text: compare(taskParts(before as Data, old, today), taskParts(d, task, today)),
              },
            ]
    }),
    ...before.tasks
      .filter(task => isAlone(task) && !newTasks.has(task.id))
      .map(task => ({
        key: `task:${task.id}`,
        title: task.title,
        text: 'Đã chuyển vào thùng rác',
      })),
    ...d.goals.flatMap(goal => {
      const old = before.goals.find(g => g.id === goal.id)

      return old === undefined
        ? [{ key: `goal:${goal.id}`, title: goal.title, text: 'Đã thêm mục tiêu' }]
        : isEqual(old, goal)
          ? []
          : [
              {
                key: `goal:${goal.id}`,
                title: goal.title,
                text: compare(goalParts(before as Data, old), goalParts(d, goal)),
              },
            ]
    }),
    ...before.goals
      .filter(goal => !d.goals.some(g => g.id === goal.id))
      .map(goal => ({ key: `goal:${goal.id}`, title: goal.title, text: 'Đã xoá mục tiêu' })),
    ...(d.undo.isTime === true && !isEqual(before.logs, d.logs)
      ? [{ key: 'logs', title: 'Bản ghi thời gian', text: 'Đã sửa bản ghi' }]
      : []),
  ]
}

/** Đưa các phần tử khớp `isMine` về như trước, giữ nguyên chỗ của phần còn lại. */
const swapBack = <T extends { id: string }>(
  before: T[],
  after: T[],
  isMine: (item: T) => boolean,
): T[] => {
  const old = byId(before)
  const kept = after.flatMap(item => {
    if (!isMine(item)) {
      return [item]
    }

    const prior = old.get(item.id)

    return prior === undefined ? [] : [prior]
  })
  const have = new Set(kept.map(item => item.id))

  return [...kept, ...before.filter(item => isMine(item) && !have.has(item.id))]
}

/** Hoàn tác riêng một thứ; phần còn lại của lượt vẫn hoàn tác được sau. */
export const revertPiece = (d: Data, now: number, key: string): Data => {
  if (d.undo === null) {
    return d
  }

  const { before } = d.undo
  const [kind = '', id = ''] = key.split(':')
  const isMine = (task: Task): boolean =>
    kind === 'task' ? task.id === id : kind === 'series' && task.series?.id === id
  const back: Data = {
    ...d,
    tasks: swapBack(before.tasks, d.tasks, isMine),
    series: kind === 'series' ? swapBack(before.series, d.series, x => x.id === id) : d.series,
    goals: kind === 'goal' ? swapBack(before.goals, d.goals, x => x.id === id) : d.goals,
    logs: kind === 'logs' ? before.logs : d.logs,
    trash: d.trash.filter(({ task }) => !isMine(task) || before.trash.some(x => x.task.id === task.id)),
  }
  const run = back.running
  const settled =
    run !== null && !back.tasks.some(t => t.id === run.taskId && !t.isDone)
      ? closeRun(back, now)
      : back

  return changesOf(settled, now).length === 0 ? { ...settled, undo: null } : settled
}

