// Dựng dữ liệu của vùng kéo thả từ kế hoạch, và làm theo thông điệp nó gửi về.

import type { Bucket, Data, Goal, Screen, SideTab, Task, Zoom } from '../types'
import { COLOR } from './colors'
import {
  DAY,
  addDays,
  addMonths,
  clockTime,
  dateKey,
  dayLabel,
  isDateKey,
  keyStart,
  length,
  minuteOf,
  mondayOf,
  rangeLabel,
  shortWeekday,
  timeOn,
  total,
  toMinutes,
  weekday,
} from './dates'
import {
  blocksOn,
  boxLabel,
  boxOn,
  eventsOn,
  goalTasks,
  goalsOf,
  goalsOn,
  isInDrift,
  queue,
  tasksIn,
  tasksOn,
  totalsOf,
} from './day'
import { type $, change, focusOn, go, load, openPopup, show, tweak, undoLast } from './io'
import { type Board, type Card, type Lane, type MonthRow, type Panel, EVENT_INDEX, fitHours } from './lanes'
import {
  BUCKETS,
  actualMs,
  bucketTitle,
  channelOf,
  closeRun,
  duplicateTask,
  goalState,
  hoursOn,
  linkGoal,
  moveGoal,
  priorityOf,
  putTask,
  removeBox,
  setBox,
  setDone,
  setGoalDone,
  setPlan,
  setPriority,
  sizeBox,
} from './model'
import { dueTag, goalTime, placeLabel, startTask, type Scene } from './parts'
import { dropTask, newGoal, newTask } from './popups'

const BUCKET_MARKS: Record<Bucket, [string, string]> = {
  draft: ['N', '#C8C8C8'],
  soon: ['T', '#74B077'],
  month: ['T', '#AED580'],
  quarter: ['Q', '#FFD451'],
  year: ['N', '#FFBD4D'],
  someday: ['?', '#90A4AE'],
}

/** Khe giữa hai khối cạnh nhau của Lập kế hoạch ngày. */
const SIDE_GAP = 3.4
/** Lề của nội dung thanh phải, để thẻ rộng 252 px như Sunsama. */
const SIDE_PAD = 1.4
/** Lề ngang và lề trên của vùng chính ở Hôm nay, Bảng, Lưu trữ; Lịch thì sát mép. */
export const MAIN_PAD = 2
const MAIN_TOP = 0.7
const SIDE_TOP = 0.9

// ---- Dựng ------------------------------------------------------------------

const cardOf = (s: Scene, task: Task, place?: string): Card => {
  const { d, now, today } = s
  const actual = toMinutes(actualMs(d, task.id, now))
  const isRunning = d.running?.taskId === task.id
  const channel = channelOf(d, task.channelId)
  const priority = priorityOf(task)
  const goal = d.goals.find(g => g.id === task.goalId)
  const box = task.date === null ? undefined : boxOn(task, task.date)
  const due = dueTag(task, now, today)
  const subtasks = task.subtasks ?? []
  // Việc trong Lưu trữ hiện ké ở hôm nay thì nói nó đang ở ngăn nào.
  const where = place ?? (task.date === null ? placeLabel(task, today) : undefined)

  return {
    id: task.id,
    title: task.title,
    plan: length(task.planMinutes),
    channel: channel.name,
    color: channel.color,
    ...(actual > 0 || isRunning ? { actual: length(actual) } : {}),
    ...(box === undefined ? {} : { hour: boxLabel(box) }),
    ...(goal === undefined ? {} : { goal: goal.title, goalId: goal.id }),
    ...(priority.id === 'medium' ? {} : { priority: { title: priority.title, color: priority.color } }),
    ...(due === undefined ? {} : { due }),
    ...(subtasks.length === 0
      ? {}
      : { subtasks: `${subtasks.filter(x => x.isDone).length}/${subtasks.length}` }),
    ...(where === undefined || where === '' ? {} : { place: where }),
    ...(task.series === undefined ? {} : { isRepeat: true as const }),
    ...(task.isDone ? { isDone: true as const } : {}),
    ...(isRunning ? { isRunning: true as const } : {}),
    ...(task.isDone || isRunning ? {} : { canStart: true as const }),
    ...(task.isDone || task.series !== undefined ? { isStuck: true as const } : {}),
  }
}

const isShown =
  (ids: string[]) =>
  (task: Task): boolean =>
    ids.length === 0 || ids.includes(task.channelId)

/** Việc nào hiện trên Lịch: theo bộ lọc và menu Hiện lịch (FR-HN-25). */
const isOnCalendar =
  ({ v }: Scene) =>
  (task: Task): boolean =>
    !v.hidden.includes('snow') &&
    !(v.hidden.includes('done') && task.isDone) &&
    isShown(v.channels)(task)

const calendarColor = (d: Data, calendarId: string): string =>
  d.google.calendars.find(c => c.id === calendarId)?.color ?? COLOR.faint

const dayLane = (s: Scene, key: string, hasSteps = false): Lane => {
  const lists = tasksOn(s.d, key, s.today)
  const open = lists.open.filter(isShown(s.v.channels))
  const done = lists.done.filter(isShown(s.v.channels))
  const { planMinutes, actualMinutes } = totalsOf(s.d, [...open, ...done], s.now, key)

  return {
    kind: 'day',
    id: key,
    title: weekday(key),
    subtitle: dayLabel(key),
    total:
      open.length + done.length === 0 ? '' : `${total(actualMinutes)} / ${total(planMinutes)}`,
    progress: [done.length, open.length + done.length],
    isPast: key < s.today,
    ...(hasSteps ? { hasSteps: true as const } : {}),
    open: open.map(t => cardOf(s, t)),
    done: done.map(t => cardOf(s, t)),
  }
}

const hoursLane = (s: Scene, key: string, hasSteps = false): Lane => {
  const base = keyStart(key)
  const events = eventsOn(s.d, key)

  return {
    kind: 'hours',
    id: key,
    title: shortWeekday(key),
    day: String(Number(key.slice(8))),
    isPast: key < s.today,
    ...(key === s.today ? { now: minuteOf(s.now) } : {}),
    ...(hasSteps ? { hasSteps: true as const } : {}),
    ...hoursOn(s.d, key),
    allDay: events
      .filter(e => e.isAllDay === true)
      .map(e => ({ id: e.id, title: e.title, color: calendarColor(s.d, e.calendarId) })),
    blocks: [
      ...blocksOn(s.d, key, s.now, isOnCalendar(s))
        // Bản ghi của việc đã xoá thì không còn việc để hỏi bộ lọc.
        .filter(b => !s.v.hidden.includes('snow') || s.d.tasks.some(t => t.id === b.taskId))
        .map(block => {
          const task = s.d.tasks.find(t => t.id === block.taskId)

          return task?.isDone === true || task?.series !== undefined
            ? { ...block, isStuck: true as const }
            : block
        }),
      ...events
        .filter(e => e.isAllDay !== true)
        .map(e => ({
          taskId: e.id,
          index: EVENT_INDEX,
          title: e.title,
          from: e.from <= base ? 0 : minuteOf(e.from),
          to: dateKey(e.to) > key ? DAY : minuteOf(e.to),
          color: calendarColor(s.d, e.calendarId),
          isFaint: key < s.today,
        }))
        .filter(b => b.to > b.from),
    ],
  }
}

/** Các ngày của lịch Tháng: đủ tuần, năm hay sáu hàng (FR-BL-35). */
const monthDays = (day: string): string[] => {
  const first = `${day.slice(0, 8)}01`
  const start = mondayOf(first)
  const weeks = mondayOf(addDays(addMonths(first, 1), -1)) >= addDays(start, 35) ? 6 : 5

  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i))
}

/** Ô tháng: sự kiện cả ngày, sự kiện theo giờ, rồi việc theo thứ tự của ngày (FR-BL-36). */
const cellLane = (s: Scene, key: string): Lane => {
  const { open, done } = tasksOn(s.d, key, s.today)
  const line = queue(s.d, key, s.now)
  const events = eventsOn(s.d, key)
  const eventRows = [
    ...events.filter(e => e.isAllDay === true),
    ...events.filter(e => e.isAllDay !== true),
  ].map(
    (e): MonthRow => ({
      id: e.id,
      title: e.title,
      color: calendarColor(s.d, e.calendarId),
      isEvent: true,
      ...(e.isAllDay === true ? {} : { time: clockTime(e.from) }),
    }),
  )

  return {
    kind: 'cell',
    id: key,
    day: String(Number(key.slice(8))),
    isToday: key === s.today,
    isPast: key < s.today,
    isOther: key.slice(0, 7) !== s.day.slice(0, 7),
    rows: [
      ...eventRows,
      ...[...open, ...done].filter(isOnCalendar(s)).map((task): MonthRow => {
        const box = boxOn(task, key) ?? line.get(task.id)

        return {
          id: task.id,
          title: task.title,
          color: channelOf(s.d, task.channelId).color,
          plan: length(task.planMinutes),
          ...(box === undefined ? {} : { time: clockTime(box.from) }),
          ...(task.isDone ? { isDone: true as const } : {}),
          ...(task.isDone || task.series !== undefined ? { isStuck: true as const } : {}),
        }
      }),
    ],
  }
}

const bucketLane = (s: Scene, bucket: Bucket): Lane => ({
  kind: 'bucket',
  id: bucket,
  title: bucketTitle(bucket),
  mark: BUCKET_MARKS[bucket],
  isClosed: s.v.closedBuckets.includes(bucket),
  open: tasksIn(s.d, bucket)
    .filter(t => isInDrift(t, s.v.driftChannels, s.v.driftPriorities))
    .map(t => cardOf(s, t, '')),
})

const goalLane = (s: Scene, goal: Goal, monday: string | null): Lane => {
  const tasks = monday === null ? [] : goalTasks(s.d, goal.id, s.today, monday)
  const channel = channelOf(s.d, goal.channelId)

  return {
    kind: 'goal',
    id: goal.id,
    title: goal.title,
    color: channel.color,
    state: goalState(goal),
    subtitle: [channel.name, goalTime(s, goal)].filter(Boolean).join(' · '),
    ...(monday === null ? { isPlain: true as const } : {}),
    open: tasks.filter(t => !t.isDone).map(t => cardOf(s, t, placeLabel(t, s.today))),
    done: tasks.filter(t => t.isDone).map(t => cardOf(s, t, placeLabel(t, s.today))),
  }
}

/** Thanh bên phải; tab Tìm kiếm có ô nhập nên không nằm trong vùng này. */
const sidePanel = (s: Scene, tab: SideTab, edge: number, width: number): Panel | undefined => {
  const day = s.v.sideDay ?? (s.v.screen === 'today' ? s.day : s.today)
  const monday = mondayOf(day)
  const base = {
    x: edge + SIDE_PAD,
    width: width - SIDE_PAD * 2,
    top: SIDE_TOP,
    isSide: true as const,
    edge,
  }

  switch (tab) {
    case 'search':
      return undefined
    case 'today':
      return { ...base, kind: 'row', lanes: [dayLane(s, day, true)] }
    case 'calendar':
      // Lưới giờ sát mép như màn Lịch.
      return {
        kind: 'row',
        x: edge,
        width,
        isSide: true,
        edge,
        lanes: [hoursLane(s, day, true)],
      }
    case 'goals': {
      const goals = goalsOf(s.d, monday)

      return {
        ...base,
        kind: 'stack',
        head: {
          title: 'Mục tiêu tuần',
          subtitle: rangeLabel(monday, addDays(monday, 6)),
          add: 'Thêm mục tiêu',
          progress: [goals.filter(goal => goal.isDone).length, goals.length],
          empty: 'Chưa có mục tiêu nào.',
          hasSteps: true,
        },
        lanes: goals.map(goal => goalLane(s, goal, monday)),
      }
    }
    case 'drift':
      return {
        ...base,
        kind: 'stack',
        head: { title: 'Lưu trữ', subtitle: '' },
        lanes: BUCKETS.map(b => bucketLane(s, b.id)),
      }
  }
}

const row = (x: number, width: number, lanes: Lane[]): Panel => ({ kind: 'row', x, width, lanes })

/** Các khối của vùng chính, theo màn đang mở. */
const mainPanels = (s: Scene, width: number, days: string[]): Panel[] => {
  switch (s.v.screen) {
    case 'calendar':
      return s.v.span === 'month'
        ? [
            {
              kind: 'month',
              x: 0,
              width,
              lanes: monthDays(s.day).map(key => cellLane(s, key)),
            },
          ]
        : [row(0, width, days.map(key => hoursLane(s, key)))]
    case 'drift': {
      const half = (width - 3) / 2
      const lanes = BUCKETS.map(b => bucketLane(s, b.id))

      return width < 70
        ? [{ kind: 'stack', x: 0, width, lanes }]
        : [
            { kind: 'stack', x: 0, width: half, lanes: lanes.slice(0, 3) },
            { kind: 'stack', x: half + 3, width: half, lanes: lanes.slice(3) },
          ]
    }
    case 'plan-day': {
      const wait = Math.min(34, Math.floor(width * 0.4))

      return width < 60
        ? [row(0, width, days.map(key => dayLane(s, key)))]
        : [
            row(0, width - wait - SIDE_GAP, days.map(key => dayLane(s, key))),
            {
              kind: 'stack',
              x: width - wait,
              width: wait,
              isSide: true,
              lanes: [bucketLane(s, 'draft'), bucketLane(s, 'soon')],
            },
          ]
    }
    case 'today': {
      const goals = goalsOn(s.d, s.day)
      const left = 26

      return width < 84
        ? [row(0, width, days.map(key => dayLane(s, key)))]
        : [
            {
              kind: 'stack',
              x: 0,
              width: left,
              head: {
                title: 'Mục tiêu tuần',
                subtitle: '',
                add: 'Thêm mục tiêu',
                isLabel: true,
              },
              lanes: goals.map(goal => goalLane(s, goal, null)),
            },
            row(left + 3, width - left - 3, days.map(key => dayLane(s, key))),
          ]
    }
    default:
      return [row(0, width, days.map(key => dayLane(s, key)))]
  }
}

/** Trục giờ: từ một giờ trước giờ làm, hay sớm hơn nếu có gì ở đó, tới nửa đêm. */
const hourRange = (d: Data, panels: Panel[]): { first: number; last: number } => {
  const marks = panels
    .flatMap(p => p.lanes)
    .flatMap(lane =>
      lane.kind === 'hours'
        ? [
            lane.workStart - 60,
            ...lane.blocks.map(b => b.from),
            ...(lane.now === undefined ? [] : [lane.now]),
          ]
        : [],
    )

  return {
    first: Math.max(0, Math.floor(Math.min(d.hours.workStart - 60, ...marks) / 60) * 60),
    last: DAY,
  }
}

/** Ba màn này chừa lề quanh nội dung; Lịch thì sát mép, nghi thức tự chừa lề. */
const hasPad = (s: Scene): boolean => ['today', 'board', 'drift'].includes(s.v.screen)

/** Bề rộng còn lại cho các làn của vùng chính. */
export const mainRoom = (s: Scene, mainWidth: number): number =>
  hasPad(s) ? mainWidth - MAIN_PAD * 2 : mainWidth

export const boardOf = (
  s: Scene,
  days: string[],
  /** Từ mép trái của vùng tới vạch của thanh phải, gồm cả lề. */
  mainWidth: number,
  side: { tab: SideTab; width: number } | null,
  minHeight: number,
): Board => {
  const right = side === null ? undefined : sidePanel(s, side.tab, mainWidth, side.width)
  const main = mainPanels(s, mainRoom(s, mainWidth), days)
  const panels = [
    ...(hasPad(s)
      ? main.map(panel => ({ ...panel, x: panel.x + MAIN_PAD, top: MAIN_TOP }))
      : main),
    ...(right === undefined ? [] : [right]),
  ]

  const range = hourRange(s.d, panels)

  return {
    width: mainWidth + (right === undefined ? 0 : (side?.width ?? 0)),
    minHeight,
    panels,
    hours: {
      ...range,
      zoom: s.v.zoom,
      rows: fitHours(panels, range, minHeight) * s.v.zoom,
    },
    ...(s.v.popups.length > 0 ? { isCovered: true as const } : {}),
  }
}

// ---- Thông điệp ------------------------------------------------------------
// Vùng kéo thả là code chạy ở khung hình: mọi thứ nó gửi đều phải kiểm lại.

type Message = Record<string, unknown>

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined)

const count = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) ? value : undefined

const bucketOf = (value: unknown): Bucket | undefined => BUCKETS.find(b => b.id === value)?.id

/** Câu báo khi một lần thả làm việc đổi chỗ; đổi thứ tự thì không báo. */
const movedNote =
  (id: string) =>
  (before: Data, after: Data): string | undefined => {
    const old = before.tasks.find(t => t.id === id)
    const task = after.tasks.find(t => t.id === id)

    if (old === undefined || task === undefined || old.date === task.date) {
      return undefined
    }

    const place = task.date === null ? placeLabel(task, '') : dayLabel(task.date)

    return task.isDone && !old.isDone ? `Đã ghi xong vào ${place}` : `Đã chuyển sang ${place}`
  }

async function drop($: $, id: string, target: Message, index: number | undefined) {
  const date = text(target.date)
  const after = target.after === null ? null : text(target.after)
  const isEnd = target.isEnd === true

  if (target.kind === 'day' && date !== undefined && isDateKey(date)) {
    await change(
      $,
      (d, now) => {
        // Việc hiện ké không thuộc hôm nay: thả ngay dưới nó là thả vào đầu nhóm.
        const anchor = d.tasks.find(t => t.id === after)
        const spot = anchor !== undefined && anchor.date !== date ? null : after

        return putTask(d, now, id, { date }, isEnd && spot !== null ? undefined : spot)
      },
      { say: movedNote(id) },
    )
  } else if (target.kind === 'bucket') {
    const bucket = bucketOf(target.bucket)

    if (bucket !== undefined) {
      await change($, (d, now) => putTask(d, now, id, { bucket }, isEnd ? undefined : after), {
        say: movedNote(id),
      })
    }
  } else if (target.kind === 'goal') {
    const goalId = text(target.goalId)

    if (goalId !== undefined) {
      await change($, d => linkGoal(d, id, goalId), {
        say: (_, d) => `Đã gắn vào «${d.goals.find(g => g.id === goalId)?.title ?? ''}»`,
      })
    }
  } else if (target.kind === 'goal-order') {
    await change($, d => moveGoal(d, id, after ?? null))
  } else if (target.kind === 'hour' && date !== undefined && isDateKey(date)) {
    const minutes = count(target.minutes)

    if (minutes !== undefined && minutes >= 0 && minutes < DAY) {
      await change(
        $,
        (d, now) =>
          setBox(
            d,
            now,
            id,
            timeOn(date, minutes),
            index === undefined || index < 0 ? undefined : index,
          ),
        { say: movedNote(id) },
      )
    }
  }
}

async function resize($: $, id: string, index: number, date: string, to: number) {
  await change($, (d, now) => {
    const task = d.tasks.find(t => t.id === id)

    if (task === undefined) {
      return d
    }

    if (index >= 0) {
      return sizeBox(d, id, index, timeOn(date, to))
    }

    // Co timebox tạm thì chỉ đổi Kế hoạch (FR-VIEC-71).
    const block = blocksOn(d, date, now).find(b => b.taskId === id && b.index === -1)

    return block === undefined ? d : setPlan(d, now, id, to - block.from)
  })
}

const LEVEL_KEYS = ['urgent', 'high', 'medium', 'low'] as const
const SCREEN_KEYS: Screen[] = ['today', 'board', 'calendar', 'focus', 'drift']

/** Phím bấm trên một việc: D, T, F, Ctrl+D, Delete, 1–4 (viec.md mục 3.14). */
async function pressOn($: $, d: Data, task: Task, message: Message): Promise<void> {
  const today = dateKey(await $.clock.now())

  switch (message.act) {
    case 'today':
      await change($, (before, now) => putTask(before, now, task.id, { date: today }), {
        say: 'Đã chuyển sang Hôm nay',
      })

      return
    case 'drift':
      if (task.series !== undefined) {
        // Lần lặp không vào Lưu trữ được: D là bỏ lần này.
        return dropTask($, task, true)
      }

      if (!task.isDone && task.date !== null) {
        await change($, (before, now) => putTask(before, now, task.id, { bucket: 'draft' }), {
          say: 'Đã chuyển vào Lưu trữ · Nháp',
        })
      }

      return
    case 'focus':
      if (d.running?.taskId === task.id) {
        await tweak($, (before, now) => closeRun(before, now))
      } else if (!task.isDone && task.date !== null) {
        await startTask($, task.id)
      }

      return
    case 'priority': {
      const level = LEVEL_KEYS[count(message.level) ?? -1]

      if (level !== undefined) {
        await change($, before => setPriority(before, task.id, level))
      }

      return
    }
    case 'duplicate':
      await change($, (before, now) => duplicateTask(before, now, task.id), { say: 'Đã nhân bản' })

      return
    case 'delete': {
      const index = count(message.index)

      // Đang chọn một timebox thì gỡ timebox đó; khối tạm thì không có gì để gỡ.
      if (index === undefined) {
        return dropTask($, task, false)
      }

      if (index >= 0) {
        await change($, before => removeBox(before, task.id, index), { say: 'Đã bỏ timebox' })
      }
    }
  }
}

export async function runBoard($: $, data: unknown): Promise<void> {
  if (typeof data !== 'object' || data === null) {
    return
  }

  const message = data as Message
  const id = text(message.id)
  const step = message.step === -1 ? -1 : 1
  const date = text(message.date)

  switch (message.type) {
    case 'open':
      return id === undefined ? undefined : openPopup($, { kind: 'task', id })
    case 'open-event':
      return id === undefined ? undefined : openPopup($, { kind: 'event', id })
    case 'open-day':
      if (date !== undefined && isDateKey(date)) {
        await show($, { span: 'day', day: date })
      }

      return
    case 'press': {
      const d = await load($)
      const task = d.tasks.find(t => t.id === id)

      return task === undefined ? undefined : pressOn($, d, task, message)
    }
    case 'undo':
      return undoLast($)
    case 'keys':
      return openPopup($, { kind: 'keys' })
    case 'search':
      await openPopup($, { kind: 'search' })

      return focusOn($, 'search')
    case 'go': {
      const screen = SCREEN_KEYS[count(message.index) ?? -1]

      return screen === undefined ? undefined : go($, screen)
    }
    case 'open-goal':
      return id === undefined ? undefined : openPopup($, { kind: 'goal', id })
    case 'done':
      if (id !== undefined) {
        await change($, (d, now) => setDone(d, now, id, message.isDone === true))
      }

      return
    case 'goal-done':
      if (id !== undefined) {
        await change($, (d, now) => setGoalDone(d, now, id, message.isDone === true))
      }

      return
    case 'start':
      return id === undefined ? undefined : startTask($, id)
    case 'stop':
      await tweak($, (d, now) => closeRun(d, now))

      return
    case 'add': {
      const at = count(message.at)
      const planMinutes = count(message.planMinutes)
      const place =
        date !== undefined && isDateKey(date)
          ? { date }
          : { bucket: bucketOf(message.bucket) ?? ('draft' as const) }

      return openPopup(
        $,
        newTask(place, {
          ...(at === undefined || at < 0 || at >= DAY ? {} : { at }),
          ...(planMinutes === undefined ? {} : { planMinutes }),
        }),
      )
    }
    case 'add-goal': {
      const today = dateKey(await $.clock.now())
      await show($, v => ({
        popups: [newGoal(v.day ?? today, today)],
        menu: null,
        month: null,
        repeat: null,
      }))

      return
    }
    case 'drop':
      return id === undefined || typeof message.target !== 'object' || message.target === null
        ? undefined
        : drop($, id, message.target as Message, count(message.index))
    case 'size': {
      const index = count(message.index)
      const to = count(message.to)

      return id === undefined ||
        index === undefined ||
        to === undefined ||
        date === undefined ||
        !isDateKey(date)
        ? undefined
        : resize($, id, index, date, to)
    }
    case 'scroll': {
      const today = dateKey(await $.clock.now())
      await show($, v =>
        v.screen === 'board'
          ? { day: addDays(v.day ?? today, step) }
          : v.screen === 'calendar'
            ? {
                day:
                  v.span === 'month'
                    ? addMonths(v.day ?? today, step)
                    : addDays(v.day ?? today, step * (v.span === 'day' || v.span === 'three' ? 1 : 7)),
              }
            : {},
      )

      return
    }
    case 'side-step': {
      const today = dateKey(await $.clock.now())
      // Tab Mục tiêu nói về cả tuần.
      await show($, v => ({
        sideDay: addDays(
          v.sideDay ?? (v.screen === 'today' ? v.day : null) ?? today,
          step * (v.side === 'goals' ? 7 : 1),
        ),
      }))

      return
    }
    case 'toggle': {
      const bucket = bucketOf(message.bucket)

      if (bucket !== undefined) {
        await show($, v => ({
          closedBuckets: v.closedBuckets.includes(bucket)
            ? v.closedBuckets.filter(b => b !== bucket)
            : [...v.closedBuckets, bucket],
        }))
      }

      return
    }
    case 'zoom':
      await show($, v => ({ zoom: Math.min(3, Math.max(1, v.zoom + step)) as Zoom }))

      return
  }
}
