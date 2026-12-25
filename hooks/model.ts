// Phép sửa trên dữ liệu: việc, subtask, timebox, timer, bản ghi, mục tiêu, channel.
// Thuần, không đụng tới `$`.

import type {
  Actor,
  Bucket,
  Channel,
  Data,
  Due,
  Entry,
  FocusLog,
  Goal,
  Google,
  Hours,
  Place,
  Plan,
  Priority,
  Subtask,
  Task,
  Timebox,
} from '../types'
import {
  DAY,
  MINUTE,
  addDays,
  ceil5,
  clockTime,
  dateKey,
  dayStart,
  floor5,
  hourLabel,
  keyStart,
  length,
  mondayOf,
  nextDayStart,
  shortDay,
  timeOn,
  toMinutes,
  weekdayOf,
} from './dates'

/** Kế hoạch của việc mới (viec.md mục 2). */
export const DEFAULT_PLAN = 30
export const LEVELS = [5, 10, 15, 20, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 420, 480]
const MAX_PLAN = 480
const MAX_TITLE = 200
const MAX_NOTE = 10_000
export const MAX_SUBTASKS = 100
/** Lần chạy ngắn hơn thì không thành bản ghi, trừ khi kết thúc bằng xong (FR-TT-14). */
const SHORT_RUN = 5 * MINUTE
/** Nhật ký giữ dòng tạo việc và ngần này dòng gần nhất. */
const MAX_HISTORY = 40

export const BUCKETS: readonly { id: Bucket; title: string }[] = [
  { id: 'draft', title: 'Nháp' },
  { id: 'soon', title: '1–2 tuần tới' },
  { id: 'month', title: 'Tháng tới' },
  { id: 'quarter', title: 'Quý tới' },
  { id: 'year', title: 'Năm tới' },
  { id: 'someday', title: 'Một ngày nào đó' },
]

export const bucketTitle = (bucket: Bucket | undefined): string =>
  BUCKETS.find(b => b.id === (bucket ?? 'draft'))?.title ?? ''

export const PRIORITIES: readonly { id: Priority; title: string; color: string }[] = [
  { id: 'urgent', title: 'Gấp', color: '#EB8063' },
  { id: 'high', title: 'Cao', color: '#A382FF' },
  { id: 'medium', title: 'Trung bình', color: '#E6E6E6' },
  { id: 'low', title: 'Thấp', color: '#A0A0A0' },
]

export const priorityOf = (task: Task) =>
  PRIORITIES.find(p => p.id === (task.priority ?? 'medium')) ?? {
    id: 'medium' as const,
    title: 'Trung bình',
    color: '#E6E6E6',
  }

/** Bảng 12 màu channel cố định; xám đứng đầu (ADR-0016). */
export const PALETTE = [
  '#90A4AE',
  '#FFB74D',
  '#E57373',
  '#FFD54F',
  '#AED581',
  '#81C784',
  '#4DB6AC',
  '#4FC3F7',
  '#64B5F6',
  '#9FA8DA',
  '#BA68C8',
  '#F06292',
] as const

const CHANNELS: Channel[] = [
  { id: 'work', name: 'Công việc', color: 1 },
  { id: 'home', name: 'Cá nhân', color: 0 },
]

export const NO_GOOGLE: Google = {
  isOn: false,
  calendars: [],
  events: [],
  syncedAt: null,
  isPushing: false,
  pushed: [],
}

export const EMPTY: Data = {
  tasks: [],
  goals: [],
  logs: [],
  running: null,
  rest: null,
  nextId: 1,
  channels: CHANNELS,
  series: [],
  trash: [],
  hours: { workStart: 9 * 60, shutdown: 17 * 60 },
  dayHours: {},
  // Người dùng làm cả tuần: lịch làm việc mặc định là bảy ngày.
  workdays: [0, 1, 2, 3, 4, 5, 6],
  reminders: {
    dayStart: { isOn: true, at: 7 * 60 },
    dayEnd: { isOn: true, before: 15 },
    weekEnd: { isOn: true, weekday: 0, at: 20 * 60 },
    task: { isOn: true, before: 15 },
    event: { isOn: true, before: 15 },
  },
  hasBell: true,
  quickAdd: { isOn: true, keys: 'ctrl+alt+n', place: 'today' },
  // Tắt sẵn: một phím toàn máy nữa thì để người dùng tự bật.
  timerKey: { isOn: false, keys: 'ctrl+alt+p' },
  hasTray: true,
  opensPane: true,
  defaults: { planMinutes: DEFAULT_PLAN, isTop: false },
  focus: { opensScreen: true, restMinutes: 5, showsPip: false },
  backup: { isOn: false, last: null },
  google: NO_GOOGLE,
  jobs: [],
  isJobsOn: true,
  memory: [],
  isWelcomed: false,
  reminded: {},
  waiting: [],
  lastDay: null,
  undo: null,
  rituals: {},
}

// ---- Dữ liệu cũ ------------------------------------------------------------

/** Đọc cả dữ liệu bản 1 tới 5: thiếu ngày, Kế hoạch, channel thì điền mặc định. */
const normalizePlan = (p: Plan): Plan => {
  const channels = p.channels ?? CHANNELS
  const channelId = channels[0]?.id ?? 'work'
  const tasks = p.tasks.map(task => ({
    ...task,
    planMinutes: task.planMinutes ?? DEFAULT_PLAN,
    channelId: task.channelId ?? channelId,
    date:
      task.date !== undefined
        ? task.date
        : dateKey(task.isDone ? (task.doneAt ?? task.createdAt) : task.createdAt),
  }))

  return {
    tasks,
    goals: (p.goals ?? []).map(goal => ({
      ...goal,
      channelId: goal.channelId ?? channelId,
      hadTask: goal.hadTask ?? tasks.some(t => t.goalId === goal.id),
    })),
    logs: p.logs.map((log, i) => ({ ...log, id: log.id ?? `log-${i}` })),
    running: p.running ?? null,
    rest: p.rest ?? null,
    nextId: p.nextId,
    channels,
    series: p.series ?? [],
    trash: p.trash ?? [],
  }
}

export const normalize = (raw: unknown): Data => {
  const d = raw as Partial<Data> | null | undefined

  if (
    typeof d !== 'object' ||
    d === null ||
    !Array.isArray(d.tasks) ||
    !Array.isArray(d.logs) ||
    typeof d.nextId !== 'number'
  ) {
    return EMPTY
  }

  const undo = d.undo as (Data['undo'] & { deleted?: string }) | null | undefined

  return {
    ...EMPTY,
    ...normalizePlan(d as Plan),
    hours: d.hours ?? EMPTY.hours,
    workdays: d.workdays ?? EMPTY.workdays,
    // Trước bản 0.8, sự kiện Google theo chung dòng Việc tới giờ.
    reminders: {
      ...EMPTY.reminders,
      ...(d.reminders?.task === undefined ? {} : { event: d.reminders.task }),
      ...d.reminders,
    },
    hasBell: d.hasBell ?? true,
    quickAdd: { ...EMPTY.quickAdd, ...d.quickAdd },
    dayHours: d.dayHours ?? {},
    timerKey: { ...EMPTY.timerKey, ...d.timerKey },
    hasTray: d.hasTray ?? true,
    opensPane: d.opensPane ?? true,
    defaults: { ...EMPTY.defaults, ...d.defaults },
    focus: { ...EMPTY.focus, ...d.focus },
    backup: { ...EMPTY.backup, ...d.backup },
    google: { ...NO_GOOGLE, ...d.google },
    jobs: d.jobs ?? [],
    isJobsOn: d.isJobsOn ?? true,
    memory: d.memory ?? [],
    isWelcomed: d.isWelcomed ?? false,
    reminded: d.reminded ?? {},
    waiting: d.waiting ?? [],
    lastDay: d.lastDay ?? null,
    undo:
      undo == null
        ? null
        : {
            before: normalizePlan(undo.before),
            count: undo.count,
            by: undo.by ?? (undo.deleted === undefined ? 'agent' : 'user'),
            label: undo.label ?? '',
            nextId: undo.nextId ?? d.nextId,
            ...(undo.isTime === true ? { isTime: true } : {}),
          },
    rituals: d.rituals ?? {},
  }
}

/** Giờ làm việc của một ngày: giờ riêng của thứ đó, không có thì giờ chung (FR-BL-02). */
export const hoursOn = (d: Data, key: string): Hours =>
  d.dayHours[String(weekdayOf(key))] ?? d.hours

/** Chưa có gì cả thì mở phần giới thiệu. */
export const isNew = (d: Data): boolean =>
  !d.isWelcomed && d.tasks.length + d.goals.length + d.logs.length + d.trash.length === 0

export const planOf = (d: Data): Plan => ({
  tasks: d.tasks,
  goals: d.goals,
  logs: d.logs,
  running: d.running,
  rest: d.rest,
  nextId: d.nextId,
  channels: d.channels,
  series: d.series,
  trash: d.trash,
})

/**
 * Đưa kế hoạch về trước thay đổi gần nhất. Thời gian đã làm là thật nên giữ
 * nguyên, trừ khi chính thay đổi đó sửa bản ghi.
 */
export const undoChange = (d: Data, now: number): Data => {
  if (d.undo === null) {
    return d
  }

  const { before, isTime, nextId } = d.undo
  const back: Data = {
    ...d,
    ...before,
    logs:
      isTime === true
        ? [...before.logs, ...d.logs.filter(l => Number(l.id) >= nextId)]
        : d.logs,
    running: d.running,
    rest: d.rest,
    nextId: d.nextId,
    undo: null,
  }
  const run = back.running
  const isOrphan = run !== null && !back.tasks.some(t => t.id === run.taskId && !t.isDone)

  return isOrphan ? closeRun(back, now) : back
}

// ---- Chữ -------------------------------------------------------------------

/** Bỏ dấu và hoa thường để so khớp; "đ" khớp "d". */
export const fold = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')

export const cleanTitle = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE)

/** Tách "Viết báo cáo 30p" thành tên và Kế hoạch (30p, 30ph, 1h, 1g, 1h30). */
export const parseTitle = (text: string): { title: string; planMinutes?: number } => {
  const title = cleanTitle(text)
  const hours = /^(.+?)\s+(\d{1,2})\s*(?:h|g)\s*(\d{1,2})?\s*(?:p|ph)?$/i.exec(title)

  if (hours?.[1] !== undefined && hours[2] !== undefined) {
    return {
      title: hours[1],
      planMinutes: clampPlan(Number(hours[2]) * 60 + Number(hours[3] ?? 0)),
    }
  }

  const minutes = /^(.+?)\s+(\d{1,3})\s*(?:p|ph)$/i.exec(title)

  return minutes?.[1] !== undefined && minutes[2] !== undefined
    ? { title: minutes[1], planMinutes: clampPlan(Number(minutes[2])) }
    : { title }
}

/** Hạn chót dạng "16/12", kèm giờ nếu có. */
export const dueText = (due: Due): string =>
  `${shortDay(due.date)}${due.minutes === undefined ? '' : ` ${hourLabel(due.minutes)}`}`

export const clampPlan = (minutes: number): number =>
  Math.min(MAX_PLAN, Math.max(5, Math.round(minutes / 5) * 5))

// ---- Nhật ký ---------------------------------------------------------------

const placeText = (task: Task): string =>
  task.date === null ? `Lưu trữ · ${bucketTitle(task.bucket)}` : shortDay(task.date)

const boxText = (task: Task): string =>
  (task.boxes ?? []).map(b => `${clockTime(b.from)}–${clockTime(b.to)}`).join(', ') || 'chưa có'

const changesOf = (d: Data, before: Task, after: Task, by: Actor): Omit<Entry, 'at' | 'by'>[] => {
  const nameOf = (list: { id: string; name?: string; title?: string }[], id?: string): string => {
    const found = list.find(item => item.id === id)

    return found?.name ?? found?.title ?? 'không'
  }
  const list: (Omit<Entry, 'at' | 'by'> | false)[] = [
    before.isDone !== after.isDone && { what: after.isDone ? 'Xong' : 'Bỏ xong' },
    before.title !== after.title && { what: 'Tiêu đề', from: before.title, to: after.title },
    placeText(before) !== placeText(after) && {
      what: 'Ngày',
      from: placeText(before),
      to: placeText(after),
    },
    before.planMinutes !== after.planMinutes && {
      what: 'Kế hoạch',
      from: length(before.planMinutes),
      to: length(after.planMinutes),
    },
    before.priority !== after.priority && {
      what: 'Ưu tiên',
      from: priorityOf(before).title,
      to: priorityOf(after).title,
    },
    before.channelId !== after.channelId && {
      what: 'Channel',
      from: nameOf(d.channels, before.channelId),
      to: nameOf(d.channels, after.channelId),
    },
    before.goalId !== after.goalId && {
      what: 'Mục tiêu',
      from: nameOf(d.goals, before.goalId),
      to: nameOf(d.goals, after.goalId),
    },
    JSON.stringify(before.due) !== JSON.stringify(after.due) && {
      what: 'Hạn chót',
      from: before.due === undefined ? 'không' : dueText(before.due),
      to: after.due === undefined ? 'không' : dueText(after.due),
    },
    before.note !== after.note && { what: 'Sửa ghi chú' },
    // Timebox dài theo timer mỗi phút: chỉ ghi khi người dùng hay Claude đổi.
    by !== 'system' &&
      boxText(before) !== boxText(after) && {
        what: 'Timebox',
        from: boxText(before),
        to: boxText(after),
      },
  ]

  return list.filter(item => item !== false)
}

/** Sửa cùng một trường trong 2 phút thì gộp thành một dòng. */
const addEntry = (history: Entry[], entry: Entry): Entry[] => {
  const last = history.at(-1)
  const isSame =
    last !== undefined &&
    last.what === entry.what &&
    last.by === entry.by &&
    entry.at - last.at < 2 * MINUTE

  if (isSame) {
    return [
      ...history.slice(0, -1),
      { ...entry, ...(last.from === undefined ? {} : { from: last.from }) },
    ]
  }

  const all = [...history, entry]

  return all.length > MAX_HISTORY ? [...all.slice(0, 1), ...all.slice(1 - MAX_HISTORY)] : all
}

/** So trước và sau một thay đổi rồi ghi nhật ký cho từng việc bị đổi. */
export const record = (before: Data, after: Data, now: number, by: Actor): Data => {
  if (before.tasks === after.tasks) {
    return after
  }

  const old = new Map(before.tasks.map(t => [t.id, t]))
  const isFiled = (task: Task): boolean => {
    const prior = old.get(task.id)

    return (
      task.date === null &&
      (prior === undefined || prior.date !== null || prior.bucket !== task.bucket)
    )
  }
  const trashed = new Set(before.trash.map(item => item.task.id))

  return {
    ...after,
    tasks: after.tasks.map(raw => {
      const task = isFiled(raw) ? { ...raw, filedAt: now } : raw
      const prior = old.get(task.id)

      // Phép sửa đã tự ghi nhật ký thì thôi.
      if (prior === raw || (prior === undefined ? task.history : prior.history !== task.history)) {
        return prior === undefined && trashed.has(task.id)
          ? { ...task, history: addEntry(task.history ?? [], { at: now, by, what: 'Khôi phục' }) }
          : task
      }

      const entries =
        prior === undefined ? [{ what: 'Tạo việc' }] : changesOf(after, prior, task, by)

      return entries.length === 0
        ? task
        : {
            ...task,
            history: entries.reduce<Entry[]>(
              (history, entry) => addEntry(history, { at: now, by, ...entry }),
              task.history ?? [],
            ),
          }
    }),
  }
}

// ---- Timebox ---------------------------------------------------------------

const withBoxes = (task: Task, boxes: Timebox[]): Task => {
  const { boxes: _boxes, ...rest } = task

  return boxes.length === 0
    ? rest
    : { ...rest, boxes: [...boxes].sort((a, b) => a.from - b.from) }
}

/** Gỡ timebox chưa bắt đầu: việc đổi ngày hay rời ngày. */
const dropFuture = (task: Task, now: number): Task =>
  withBoxes(
    task,
    (task.boxes ?? []).filter(b => b.from <= now),
  )

/** Timebox đang diễn ra kết thúc ở `at`, timebox chưa bắt đầu bị gỡ (FR-BL-32). */
const cutBoxes = (task: Task, now: number, at: number): Task =>
  withBoxes(
    task,
    (task.boxes ?? [])
      .filter(b => b.from <= now)
      .map(b => (b.to > at ? { from: b.from, to: at } : b))
      .filter(b => b.to > b.from),
  )

/** Timebox của việc đang chạy dài theo bây giờ. */
export const stretchBox = (d: Data, now: number): Data => {
  const run = d.running
  const boxes = d.tasks.find(t => t.id === run?.taskId)?.boxes
  const last = boxes?.filter(b => b.from <= now).at(-1)

  return run === null || last === undefined || last.to >= now || last.to < run.startedAt
    ? d
    : patchTask(d, run.taskId, t =>
        withBoxes(
          t,
          (t.boxes ?? []).map(b => (b.from === last.from ? { from: b.from, to: ceil5(now) } : b)),
        ),
      )
}

// ---- Timer -----------------------------------------------------------------

/**
 * Dừng lần chạy tại `endAt` và lưu bản ghi, tách ở 00:00. `isFinish` là dừng vì
 * xong việc hay subtask: lần chạy ngắn vẫn được lưu.
 */
export const closeRun = (d: Data, endAt: number, isFinish = false): Data => {
  const run = d.running

  if (run === null) {
    return d
  }

  const end = Math.max(endAt, run.startedAt)
  const stopped: Data = { ...stretchBox(d, end), running: null }

  if (end === run.startedAt || (end - run.startedAt < SHORT_RUN && !isFinish)) {
    return stopped
  }

  const title = d.tasks.find(t => t.id === run.taskId)?.title ?? ''
  const logs: FocusLog[] = [...d.logs]
  let nextId = d.nextId
  let from = run.startedAt

  while (from < end) {
    const to = Math.min(end, nextDayStart(from))
    logs.push({
      id: String(nextId),
      taskId: run.taskId,
      ...(run.subtaskId === undefined ? {} : { subtaskId: run.subtaskId }),
      title,
      startedAt: from,
      endedAt: to,
    })
    nextId += 1
    from = to
  }

  return { ...stopped, logs, nextId }
}

/** Timer tự dừng vì Claude Code đã tắt: timebox đang diễn ra cũng bị cắt (FR-TT-19). */
export const closeStale = (d: Data): Data => {
  const run = d.running

  return run === null
    ? d
    : patchTask(closeRun(d, run.seenAt), run.taskId, t => ({
        ...t,
        ...(t.boxes === undefined
          ? {}
          : {
              boxes: t.boxes.map(b =>
                b.from <= run.seenAt && b.to > run.seenAt
                  ? { from: b.from, to: Math.max(b.from + 5 * MINUTE, ceil5(run.seenAt)) }
                  : b,
              ),
            }),
      }))
}

/** Người dùng rời máy lúc `at`: khoá màn hình, máy ngủ (FR-TT-18). */
export const closeAway = (d: Data, at: number): Data =>
  d.running === null
    ? d
    : closeStale({
        ...d,
        running: { ...d.running, seenAt: Math.max(d.running.startedAt, at) },
      })

/** Giữ việc trong Lưu trữ thêm bốn tuần nữa mới hỏi lại. */
export const keepTask = (d: Data, now: number, id: string): Data =>
  patchTask(d, id, t => (t.date === null ? { ...t, keptAt: now } : t))

/** Log kể cả lần đang chạy, tính tới bây giờ; lần ngắn hơn 5 phút vẫn tính. */
export const logsNow = (d: Data, now: number): FocusLog[] => closeRun(d, now, true).logs

/**
 * Bắt đầu tập trung. Việc ở ngày khác hay trong Lưu trữ thì về hôm nay, và luôn có
 * một timebox đã đặt từ bây giờ (FR-BL-31).
 */
export const startFocus = (d: Data, now: number, id: string, subtaskId?: string): Data => {
  const task = d.tasks.find(t => t.id === id)
  const run = d.running

  if (
    task === undefined ||
    task.isDone ||
    (run !== null && run.taskId === id && run.subtaskId === subtaskId)
  ) {
    return d
  }

  const today = dateKey(now)
  const from = floor5(now)
  const stopped = closeRun(d, now)
  const freed =
    run === null || run.taskId === id
      ? stopped
      : patchTask(stopped, run.taskId, t => cutBoxes(t, now, from))
  const placed = task.date === today ? freed : putTask(freed, now, id, { date: today })

  return {
    ...patchTask(placed, id, t => {
      const boxes = t.boxes ?? []
      const next = boxes.find(b => b.from > now)

      if (boxes.some(b => b.from <= now && b.to > now)) {
        return t
      }

      return withBoxes(
        t,
        next === undefined
          ? [...boxes, { from, to: from + t.planMinutes * MINUTE }]
          : boxes.map(b => (b === next ? { from, to: from + b.to - b.from } : b)),
      )
    }),
    rest: null,
    running: {
      taskId: id,
      ...(subtaskId === undefined ? {} : { subtaskId }),
      startedAt: now,
      seenAt: now,
    },
  }
}

/** Nghỉ: dừng timer, nhớ dòng vừa chạy. */
export const startRest = (d: Data, now: number): Data => {
  const run = d.running

  return run === null
    ? d
    : {
        ...closeRun(d, now),
        rest: {
          taskId: run.taskId,
          ...(run.subtaskId === undefined ? {} : { subtaskId: run.subtaskId }),
          until: now + d.focus.restMinutes * MINUTE,
        },
      }
}

export const resumeRest = (d: Data, now: number): Data =>
  d.rest === null ? d : startFocus({ ...d, rest: null }, now, d.rest.taskId, d.rest.subtaskId)

/** Dòng chạy gần nhất, theo bản ghi muộn nhất. */
const lastRun = (d: Data): { taskId: string; subtaskId?: string } | undefined =>
  d.logs.reduce<Data['logs'][number] | undefined>(
    (best, l) => (best === undefined || l.endedAt >= best.endedAt ? l : best),
    undefined,
  )

/**
 * Phím bật dừng timer (FR-WIN-32): đang chạy thì dừng, đang nghỉ thì tiếp tục, còn lại thì chạy
 * tiếp dòng vừa làm. Dòng đó xong rồi hay không còn trong ngày nào thì không làm gì.
 */
export const toggleTimer = (
  d: Data,
  now: number,
  last: { taskId: string; subtaskId?: string } | undefined,
): Data => {
  if (d.running !== null) {
    return closeRun(d, now)
  }

  if (d.rest !== null) {
    return resumeRest(d, now)
  }

  const row = last ?? lastRun(d)
  const task = d.tasks.find(t => t.id === row?.taskId)
  const subtask = task?.subtasks?.find(s => s.id === row?.subtaskId)

  return task === undefined || task.isDone || task.date === null || subtask?.isDone === true
    ? d
    : startFocus(d, now, task.id, subtask?.id)
}

// ---- Việc ------------------------------------------------------------------

export const patchTask = (d: Data, id: string, fn: (task: Task) => Task): Data => {
  const tasks = d.tasks.map(t => (t.id === id ? fn(t) : t))

  return tasks.some((t, i) => t !== d.tasks[i]) ? { ...d, tasks } : d
}

export type NewTask = {
  title: string
  planMinutes?: number
  channelId?: string
  goalId?: string
  priority?: Priority
  due?: Due
  note?: string
  subtasks?: string[]
  /** Vào đầu danh sách thay vì cuối; không có thì theo Cài đặt. */
  isTop?: boolean
}

/** Channel và Kế hoạch app tự chọn theo tiêu đề (FR-VIEC-06, 07). */
export const autoPick = (d: Data, title: string): { channelId: string; planMinutes: number } => {
  const key = fold(title)
  const newest = (list: Task[]): Task | undefined =>
    list.reduce<Task | undefined>(
      (best, t) => (best === undefined || t.createdAt >= best.createdAt ? t : best),
      undefined,
    )
  const same = key === '' ? undefined : newest(d.tasks.filter(t => fold(t.title) === key))
  const last = newest(d.tasks.filter(t => t.history?.[0]?.by === 'user' && t.series === undefined))

  return {
    channelId: (same ?? last)?.channelId ?? d.channels[0]?.id ?? 'work',
    planMinutes: same?.planMinutes ?? d.defaults.planMinutes,
  }
}

const placed = (task: Task, place: Place): Task => {
  const { bucket: _bucket, ...rest } = task

  return 'date' in place
    ? { ...rest, date: place.date }
    : { ...rest, date: null, bucket: place.bucket }
}

/** Thêm việc vào cuối nhóm chưa xong; `at` là phút bắt đầu của một timebox. */
export const addTask = (
  d: Data,
  now: number,
  input: NewTask,
  place: Place,
  at?: number,
): Data => {
  const auto = autoPick(d, input.title)
  const planMinutes = clampPlan(input.planMinutes ?? auto.planMinutes)
  let nextId = d.nextId + 1
  const subtasks = (input.subtasks ?? [])
    .map(cleanTitle)
    .filter(title => title !== '')
    .slice(0, MAX_SUBTASKS)
    .map((title): Subtask => {
      nextId += 1

      return { id: String(nextId - 1), title, isDone: false }
    })
  const base: Task = {
    id: String(d.nextId),
    title: cleanTitle(input.title),
    isDone: false,
    createdAt: now,
    planMinutes,
    channelId: input.channelId ?? auto.channelId,
    date: null,
    ...(input.priority === undefined || input.priority === 'medium'
      ? {}
      : { priority: input.priority }),
    ...(input.due === undefined ? {} : { due: input.due }),
    ...(input.note === undefined || input.note === '' ? {} : { note: input.note.slice(0, MAX_NOTE) }),
    ...(subtasks.length === 0 ? {} : { subtasks }),
  }
  const from = 'date' in place && at !== undefined ? timeOn(place.date, at) : undefined
  const task =
    from === undefined
      ? placed(base, place)
      : withBoxes(placed(base, place), [{ from, to: from + planMinutes * MINUTE }])
  const appended = { ...d, tasks: [...d.tasks, task], nextId }
  const added = (input.isTop ?? d.defaults.isTop) ? putTask(appended, now, task.id, place, null) : appended

  return input.goalId === undefined ? added : linkGoal(added, task.id, input.goalId)
}

/** Xong thì ngày dự định thành ngày bấm xong; timebox chưa bắt đầu bị gỡ. */
export const setDone = (d: Data, now: number, id: string, isDone: boolean): Data => {
  const task = d.tasks.find(t => t.id === id)

  if (task === undefined || task.isDone === isDone) {
    return d
  }

  if (!isDone) {
    return patchTask(d, id, ({ doneAt: _doneAt, ...rest }) => ({ ...rest, isDone: false }))
  }

  const stopped = d.running?.taskId === id ? closeRun(d, now, true) : d

  return patchTask(
    stopped.rest?.taskId === id ? { ...stopped, rest: null } : stopped,
    id,
    t => {
      const done = cutBoxes(placed(t, { date: dateKey(now) }), now, ceil5(now))

      return { ...done, isDone: true, doneAt: now }
    },
  )
}

/** Việc của một chỗ, để biết thứ tự khi thả. */
const isAt = (task: Task, place: Place, today: string): boolean =>
  !task.isDone &&
  ('date' in place
    ? task.date !== null &&
      (place.date === today ? task.date <= today : task.date === place.date)
    : task.date === null && (task.bucket ?? 'draft') === place.bucket)

/**
 * Đưa việc tới một ngày hay một ngăn. `after` là việc đứng ngay trên chỗ thả,
 * `null` là đầu nhóm, bỏ trống là cuối nhóm.
 *
 * Ngày đã qua: việc thành Hoàn thành ở ngày đó (ADR-0019). Việc đã xong đưa tới
 * hôm nay hay ngày sau thì thành chưa xong. Ngăn không nhận việc đã xong và lần lặp.
 */
export const putTask = (
  before: Data,
  now: number,
  id: string,
  place: Place,
  after?: string | null,
): Data => {
  const task = before.tasks.find(t => t.id === id)
  const today = dateKey(now)

  if (task === undefined || after === id) {
    return before
  }

  if ('bucket' in place && (task.isDone || task.series !== undefined)) {
    return before
  }

  if ('date' in place && place.date < today) {
    return finishOn(before, now, id, place.date, timeOn(place.date, DAY - 1))
  }

  const isLeaving = 'bucket' in place || place.date !== today
  const d = isLeaving && before.running?.taskId === id ? closeRun(before, now) : before
  const isSameDay = 'date' in place && task.date === place.date
  const current = d.tasks.find(t => t.id === id) ?? task
  const { doneAt: _doneAt, ...open } = isSameDay ? current : dropFuture(current, now)
  const moved: Task = placed({ ...open, isDone: false }, place)
  const rest = d.tasks.filter(t => t.id !== id)
  const at =
    after === undefined
      ? rest.length
      : after === null
        ? rest.findIndex(t => isAt(t, place, today))
        : rest.findIndex(t => t.id === after) + 1
  const index = at < 0 || (at === 0 && after !== null) ? rest.length : at
  const isSamePlace =
    !task.isDone &&
    ('date' in place
      ? isSameDay
      : task.date === null && (task.bucket ?? 'draft') === place.bucket)

  // Thả lại đúng chỗ cũ thì không có gì để ghi hay hoàn tác.
  if (isSamePlace && index === d.tasks.findIndex(t => t.id === id)) {
    return before
  }

  return { ...d, tasks: [...rest.slice(0, index), moved, ...rest.slice(index)] }
}

/** Ghi lại việc đã làm ở một ngày đã qua. */
const finishOn = (
  before: Data,
  now: number,
  id: string,
  date: string,
  doneAt: number,
): Data => {
  const d = before.running?.taskId === id ? closeRun(before, now, true) : before

  return patchTask(d, id, t => ({
    ...placed(dropFuture(t, now), { date }),
    isDone: true,
    doneAt,
  }))
}

/** Việc dở được người dùng đụng tới ở hôm nay thì ngầm xếp vào hôm nay (FR-HN-15). */
export const pullToday = (d: Data, now: number, id: string): Data => {
  const today = dateKey(now)

  return patchTask(d, id, t =>
    !t.isDone && t.date !== null && t.date < today ? { ...t, date: today } : t,
  )
}

/**
 * Đặt timebox cho việc ở một thời điểm. `index` là timebox đang được kéo; bỏ trống
 * là thêm một timebox dài bằng Kế hoạch.
 */
export const setBox = (
  before: Data,
  now: number,
  id: string,
  from: number,
  index?: number,
): Data => {
  const task = before.tasks.find(t => t.id === id)

  if (task === undefined) {
    return before
  }

  const old = index === undefined ? undefined : task.boxes?.[index]
  const box = {
    from,
    to: from + (old === undefined ? task.planMinutes * MINUTE : old.to - old.from),
  }
  const day = dateKey(from)
  const isPast = day < dateKey(now)
  const without = patchTask(before, id, t =>
    withBoxes(
      t,
      (t.boxes ?? []).filter(b => b !== old),
    ),
  )
  const moved = isPast
    ? finishOn(without, now, id, day, Math.min(box.to, timeOn(day, DAY - 1)))
    : task.date === day
      ? without
      : putTask(without, now, id, { date: day })

  return patchTask(moved, id, t => withBoxes(t, [...(t.boxes ?? []), box]))
}

/** Co mép dưới một timebox: Kế hoạch thành tổng mọi timebox (FR-VIEC-71). */
export const sizeBox = (d: Data, id: string, index: number, to: number): Data =>
  patchTask(d, id, t => {
    if (t.boxes?.[index] === undefined) {
      return t
    }

    const boxes = t.boxes.map((b, i) =>
      i === index ? { from: b.from, to: Math.max(b.from + 5 * MINUTE, to) } : b,
    )

    return {
      ...withBoxes(t, boxes),
      planMinutes: clampPlan(toMinutes(boxes.reduce((sum, b) => sum + b.to - b.from, 0))),
    }
  })

export const removeBox = (d: Data, id: string, index: number): Data =>
  patchTask(d, id, t =>
    withBoxes(
      t,
      (t.boxes ?? []).filter((_, i) => i !== index),
    ),
  )

/** Đổi Kế hoạch; việc có đúng một timebox chưa bắt đầu thì timebox dài theo. */
export const setPlan = (d: Data, now: number, id: string, minutes: number): Data =>
  patchTask(d, id, t => {
    const planMinutes = clampPlan(minutes)
    const only = t.boxes?.length === 1 ? t.boxes[0] : undefined

    return only !== undefined && only.from > now
      ? {
          ...withBoxes(t, [{ from: only.from, to: only.from + planMinutes * MINUTE }]),
          planMinutes,
        }
      : { ...t, planMinutes }
  })

export const setTitle = (d: Data, id: string, title: string): Data =>
  cleanTitle(title) === ''
    ? d
    : patchTask(d, id, t => (t.title === cleanTitle(title) ? t : { ...t, title: cleanTitle(title) }))

export const setNote = (d: Data, id: string, note: string): Data =>
  patchTask(d, id, t => {
    const { note: _note, ...rest } = t
    const text = note.slice(0, MAX_NOTE)

    return text === (t.note ?? '') ? t : text.trim() === '' ? rest : { ...rest, note: text }
  })

export const setPriority = (d: Data, id: string, priority: Priority): Data =>
  patchTask(d, id, ({ priority: _priority, ...rest }) =>
    priority === 'medium' ? rest : { ...rest, priority },
  )

export const setChannel = (d: Data, id: string, channelId: string): Data =>
  d.channels.some(c => c.id === channelId) ? patchTask(d, id, t => ({ ...t, channelId })) : d

export const setDue = (d: Data, id: string, due: Due | null): Data =>
  patchTask(d, id, ({ due: _due, ...rest }) => (due === null ? rest : { ...rest, due }))

/** Hạn chót đã qua: có giờ thì theo giờ, chỉ có ngày thì từ 00:00 hôm sau. */
export const isLate = (task: Task, now: number): boolean =>
  task.due !== undefined &&
  (task.due.minutes === undefined
    ? task.due.date < dateKey(now)
    : timeOn(task.due.date, task.due.minutes) < now)

/** Chuyển vào thùng rác; một lần lặp thì ngày gốc của nó thành ngày bị bỏ. */
export const trashTask = (before: Data, now: number, id: string): Data => {
  const d = before.running?.taskId === id ? closeRun(before, now) : before
  const task = d.tasks.find(t => t.id === id)

  if (task === undefined) {
    return before
  }

  const series = task.series

  return {
    ...d,
    rest: d.rest?.taskId === id ? null : d.rest,
    tasks: d.tasks.filter(t => t.id !== id),
    trash: [{ task, at: now }, ...d.trash],
    series:
      series === undefined
        ? d.series
        : d.series.map(s =>
            s.id === series.id ? { ...s, skipped: [...s.skipped, series.date] } : s,
          ),
  }
}

export const restoreTask = (d: Data, id: string): Data => {
  const item = d.trash.find(t => t.task.id === id)

  return item === undefined
    ? d
    : { ...d, tasks: [...d.tasks, item.task], trash: d.trash.filter(t => t !== item) }
}

/** Bản sao nằm ngay dưới bản gốc, luôn chưa xong, không kèm timebox và bản ghi. */
export const duplicateTask = (d: Data, now: number, id: string, by: Actor = 'user'): Data => {
  const index = d.tasks.findIndex(t => t.id === id)
  const task = d.tasks[index]

  if (task === undefined) {
    return d
  }

  const today = dateKey(now)
  const { boxes: _boxes, series: _series, doneAt: _doneAt, ...rest } = task
  let nextId = d.nextId + 1
  const copy: Task = {
    ...rest,
    id: String(d.nextId),
    isDone: false,
    createdAt: now,
    date: task.isDone && task.date !== null && task.date < today ? today : task.date,
    history: [{ at: now, by, what: `Nhân bản từ «${task.title}»` }],
    ...(task.subtasks === undefined
      ? {}
      : {
          subtasks: task.subtasks.map(s => {
            nextId += 1

            return { ...s, id: String(nextId - 1), isDone: false }
          }),
        }),
  }
  const added = {
    ...d,
    tasks: [...d.tasks.slice(0, index + 1), copy, ...d.tasks.slice(index + 1)],
    nextId,
  }

  return task.goalId === undefined ? added : linkGoal(added, copy.id, task.goalId)
}

// ---- Subtask ---------------------------------------------------------------

const patchSubtasks = (d: Data, id: string, fn: (list: Subtask[]) => Subtask[]): Data =>
  patchTask(d, id, ({ subtasks, ...rest }) => {
    const list = fn(subtasks ?? [])

    return list.length === 0 ? rest : { ...rest, subtasks: list }
  })

export const addSubtask = (d: Data, id: string, title: string): Data => {
  const count = d.tasks.find(t => t.id === id)?.subtasks?.length ?? 0

  return cleanTitle(title) === '' || count >= MAX_SUBTASKS
    ? d
    : {
        ...patchSubtasks(d, id, list => [
          ...list,
          { id: String(d.nextId), title: cleanTitle(title), isDone: false },
        ]),
        nextId: d.nextId + 1,
      }
}

export const patchSubtask = (
  d: Data,
  id: string,
  subtaskId: string,
  fn: (subtask: Subtask) => Subtask,
): Data => patchSubtasks(d, id, list => list.map(s => (s.id === subtaskId ? fn(s) : s)))

/** Xong subtask đang chạy thì timer dừng và lưu bản ghi. */
export const setSubtaskDone = (
  d: Data,
  now: number,
  id: string,
  subtaskId: string,
  isDone: boolean,
): Data =>
  patchSubtask(
    isDone && d.running?.subtaskId === subtaskId ? closeRun(d, now, true) : d,
    id,
    subtaskId,
    s => ({ ...s, isDone }),
  )

/** Xoá subtask; bản ghi của nó thành bản ghi ở mức việc. */
export const removeSubtask = (before: Data, now: number, id: string, subtaskId: string): Data => {
  const d = before.running?.subtaskId === subtaskId ? closeRun(before, now) : before

  return {
    ...patchSubtasks(d, id, list => list.filter(s => s.id !== subtaskId)),
    logs: d.logs.map(l => {
      const { subtaskId: owner, ...rest } = l

      return owner === subtaskId ? rest : l
    }),
  }
}

export const moveSubtask = (d: Data, id: string, subtaskId: string, step: number): Data =>
  patchSubtasks(d, id, list => {
    const from = list.findIndex(s => s.id === subtaskId)
    const moved = list[from]
    const to = from + step

    if (moved === undefined || to < 0 || to >= list.length) {
      return list
    }

    const rest = list.filter(s => s !== moved)

    return [...rest.slice(0, to), moved, ...rest.slice(to)]
  })

// ---- Bản ghi thời gian -----------------------------------------------------

/** Thực tế của việc (hay của một subtask) tính bằng mili giây, gồm lần đang chạy. */
export const actualMs = (d: Data, id: string, now: number, subtaskId?: string): number => {
  const isMine = (owner: { taskId: string; subtaskId?: string }): boolean =>
    owner.taskId === id && (subtaskId === undefined || owner.subtaskId === subtaskId)
  const run = d.running

  return (
    d.logs.filter(isMine).reduce((sum, l) => sum + l.endedAt - l.startedAt, 0) +
    (run !== null && isMine(run) ? Math.max(0, now - run.startedAt) : 0)
  )
}

/** Bản ghi vừa thêm hay sửa: gộp với bản ghi cùng dòng, cắt bản ghi khác dòng. */
const settleLog = (logs: FocusLog[], touched: FocusLog): FocusLog[] => {
  let mine = touched
  const isOver = (l: FocusLog): boolean =>
    l.taskId === mine.taskId && l.startedAt < mine.endedAt && l.endedAt > mine.startedAt
  let others = logs.filter(l => l.id !== touched.id)

  for (;;) {
    const twin = others.find(l => isOver(l) && l.subtaskId === mine.subtaskId)

    if (twin === undefined) {
      break
    }

    others = others.filter(l => l !== twin)
    mine = {
      ...mine,
      startedAt: Math.min(mine.startedAt, twin.startedAt),
      endedAt: Math.max(mine.endedAt, twin.endedAt),
    }
  }

  return [
    ...others.flatMap(l =>
      isOver(l)
        ? [
            { ...l, endedAt: mine.startedAt },
            { ...l, id: `${l.id}b`, startedAt: mine.endedAt },
          ].filter(piece => piece.endedAt > piece.startedAt)
        : [l],
    ),
    mine,
  ].sort((a, b) => a.startedAt - b.startedAt)
}

/** Một bản ghi nằm trọn trong một ngày, không sau bây giờ, ngắn nhất một phút. */
export const isLogSpan = (from: number, to: number, now: number): boolean =>
  to - from >= MINUTE && to <= now && to <= nextDayStart(from)

export const addLog = (
  d: Data,
  now: number,
  id: string,
  from: number,
  to: number,
  subtaskId?: string,
): Data => {
  const task = d.tasks.find(t => t.id === id)

  return task === undefined || !isLogSpan(from, to, now)
    ? d
    : {
        ...d,
        nextId: d.nextId + 1,
        logs: settleLog(d.logs, {
          id: String(d.nextId),
          taskId: id,
          ...(subtaskId === undefined ? {} : { subtaskId }),
          title: task.title,
          startedAt: from,
          endedAt: to,
        }),
      }
}

export const editLog = (d: Data, now: number, logId: string, from: number, to: number): Data => {
  const log = d.logs.find(l => l.id === logId)

  return log === undefined || !isLogSpan(from, to, now)
    ? d
    : { ...d, logs: settleLog(d.logs, { ...log, startedAt: from, endedAt: to }) }
}

export const removeLog = (d: Data, logId: string): Data => ({
  ...d,
  logs: d.logs.filter(l => l.id !== logId),
})

/** Lúc một bản ghi nhập tay kết thúc: bây giờ, hay cuối ngày đã qua của việc. */
export const manualEnd = (task: Task, now: number): number =>
  task.isDone && task.date !== null && task.date < dateKey(now)
    ? timeOn(task.date, DAY - 1)
    : now

/** Đặt Thực tế thành một mức, bằng một bản ghi cho phần chênh (FR-TT-22). */
export const setActual = (
  before: Data,
  now: number,
  id: string,
  minutes: number,
  subtaskId?: string,
): Data => {
  const d = before.running?.taskId === id ? closeRun(before, now) : before
  const task = d.tasks.find(t => t.id === id)
  const gap = minutes * MINUTE - actualMs(d, id, now, subtaskId)

  if (task === undefined || gap < MINUTE) {
    return before
  }

  let end = manualEnd(task, now)
  const floor = dayStart(end)
  const mine = d.logs.filter(l => l.taskId === id)

  for (;;) {
    const over = mine.find(l => l.startedAt < end && l.endedAt > end - gap)

    if (over === undefined) {
      break
    }

    end = over.startedAt
  }

  return end - gap < floor ? before : addLog(d, now, id, end - gap, end, subtaskId)
}

// ---- Mục tiêu --------------------------------------------------------------

export type GoalState = 'new' | 'doing' | 'done'

export const goalState = (goal: Goal): GoalState =>
  goal.isDone ? 'done' : goal.hadTask === true ? 'doing' : 'new'

/** Channel tự chọn của mục tiêu mới: mục tiêu trùng tên, rồi mục tiêu gần nhất. */
export const autoGoalChannel = (d: Data, title: string): string =>
  (
    [...d.goals].reverse().find(g => fold(title) !== '' && fold(g.title) === fold(title)) ??
    d.goals.at(-1)
  )?.channelId ??
  d.channels[0]?.id ??
  'work'

export const addGoal = (
  d: Data,
  now: number,
  title: string,
  week: string,
  channelId = autoGoalChannel(d, title),
): Data => ({
  ...d,
  goals: [
    ...d.goals,
    {
      id: String(d.nextId),
      title: cleanTitle(title),
      week,
      isDone: false,
      createdAt: now,
      channelId,
    },
  ],
  nextId: d.nextId + 1,
})

export const patchGoal = (d: Data, id: string, patch: Partial<Goal>): Data => ({
  ...d,
  goals: d.goals.map(g => (g.id === id ? { ...g, ...patch } : g)),
})

export const setGoalDone = (d: Data, now: number, id: string, isDone: boolean): Data => ({
  ...d,
  goals: d.goals.map(g => {
    if (g.id !== id) {
      return g
    }

    const { doneAt: _doneAt, ...rest } = g

    return isDone ? { ...rest, isDone, doneAt: now } : { ...rest, isDone }
  }),
})

const unlink = <T extends { goalId?: string }>(item: T, id: string): T => {
  if (item.goalId !== id) {
    return item
  }

  const { goalId: _goalId, ...rest } = item

  return rest as T
}

/** Xoá mục tiêu; việc của nó ở lại, chỉ không gắn nữa. */
export const removeGoal = (d: Data, id: string): Data => ({
  ...d,
  goals: d.goals.filter(g => g.id !== id),
  tasks: d.tasks.map(t => unlink(t, id)),
  trash: d.trash.map(item => ({ ...item, task: unlink(item.task, id) })),
  series: d.series.map(s => ({ ...s, template: unlink(s.template, id) })),
})

/** Gắn việc vào mục tiêu; mục tiêu đã hoàn thành thì mở lại. */
export const linkGoal = (d: Data, taskId: string, goalId: string | null): Data => {
  const task = d.tasks.find(t => t.id === taskId)

  if (task === undefined) {
    return d
  }

  if (goalId === null) {
    return task.goalId === undefined ? d : patchTask(d, taskId, t => unlink(t, task.goalId ?? ''))
  }

  if (!d.goals.some(g => g.id === goalId)) {
    return d
  }

  const linked = {
    ...patchTask(d, taskId, t => (t.goalId === goalId ? t : { ...t, goalId })),
    goals: d.goals.map(g => (g.id === goalId && g.hadTask !== true ? { ...g, hadTask: true } : g)),
  }

  return linked.goals.some(g => g.id === goalId && g.isDone)
    ? setGoalDone(linked, 0, goalId, false)
    : linked
}

/** Đổi chỗ mục tiêu: ngay sau `after`, hay đầu danh sách. */
export const moveGoal = (d: Data, id: string, after: string | null): Data => {
  const goal = d.goals.find(g => g.id === id)

  if (goal === undefined || after === id) {
    return d
  }

  const rest = d.goals.filter(g => g !== goal)
  const index = after === null ? 0 : rest.findIndex(g => g.id === after) + 1

  return { ...d, goals: [...rest.slice(0, index), goal, ...rest.slice(index)] }
}

/** Việc nhắc lên kế hoạch cho mục tiêu (FR-MT-28). */
export const planGoal = (d: Data, now: number, goalId: string, date: string): Data => {
  const goal = d.goals.find(g => g.id === goalId)

  return goal === undefined
    ? d
    : addTask(
        d,
        now,
        {
          title: `Lên kế hoạch cho «${goal.title}»`,
          planMinutes: 15,
          channelId: goal.channelId,
          goalId,
        },
        { date },
      )
}

/** Tuần bắt đầu mặc định của mục tiêu mới khi đang xem `day`. */
export const goalWeek = (day: string, today: string): string =>
  mondayOf(day < today ? today : day)

// ---- Channel ---------------------------------------------------------------

export const channelOf = (d: Data, id: string): { name: string; color: string } => {
  const channel = d.channels.find(c => c.id === id) ?? d.channels[0]

  return {
    name: channel?.name ?? '',
    color: PALETTE[channel?.color ?? 0] ?? PALETTE[0],
  }
}

const isChannelName = (d: Data, name: string, except?: string): boolean =>
  name !== '' &&
  name.length <= 40 &&
  !d.channels.some(c => c.id !== except && c.name.toLowerCase() === name.toLowerCase())

/** Channel mới nhận màu đầu tiên chưa channel nào dùng. */
export const addChannel = (d: Data, text: string): Data => {
  const name = text.trim()
  const free = PALETTE.findIndex((_, i) => !d.channels.some(c => c.color === i))

  return isChannelName(d, name)
    ? {
        ...d,
        nextId: d.nextId + 1,
        channels: [
          ...d.channels,
          {
            id: String(d.nextId),
            name,
            color: free < 0 ? d.channels.length % PALETTE.length : free,
          },
        ],
      }
    : d
}

export const patchChannel = (d: Data, id: string, patch: Partial<Channel>): Data => {
  const name = patch.name?.trim()

  return name !== undefined && !isChannelName(d, name, id)
    ? d
    : {
        ...d,
        channels: d.channels.map(c =>
          c.id === id ? { ...c, ...patch, ...(name === undefined ? {} : { name }) } : c,
        ),
      }
}

export const moveChannel = (d: Data, id: string, step: number): Data => {
  const from = d.channels.findIndex(c => c.id === id)
  const channel = d.channels[from]
  const to = from + step

  if (channel === undefined || to < 0 || to >= d.channels.length) {
    return d
  }

  const rest = d.channels.filter(c => c !== channel)

  return { ...d, channels: [...rest.slice(0, to), channel, ...rest.slice(to)] }
}

export const isChannelUsed = (d: Data, id: string): boolean =>
  [
    ...d.tasks,
    ...d.goals,
    ...d.trash.map(item => item.task),
    ...d.series.map(s => s.template),
  ].some(item => item.channelId === id)

/** Xoá channel, chuyển mọi thứ của nó sang channel nhận. */
export const removeChannel = (d: Data, id: string, to: string): Data => {
  if (d.channels.length < 2 || id === to || !d.channels.some(c => c.id === to)) {
    return d
  }

  const move = <T extends { channelId: string }>(item: T): T =>
    item.channelId === id ? { ...item, channelId: to } : item

  return {
    ...d,
    channels: d.channels.filter(c => c.id !== id),
    tasks: d.tasks.map(move),
    goals: d.goals.map(move),
    trash: d.trash.map(item => ({ ...item, task: move(item.task) })),
    series: d.series.map(s => ({ ...s, template: move(s.template) })),
  }
}

/** Tối đa 30 ngày trong thùng rác. */
export const TRASH_DAYS = 30

export const trashDaysLeft = (at: number, now: number): number =>
  Math.max(
    0,
    Math.round(
      (keyStart(addDays(dateKey(at), TRASH_DAYS)) - keyStart(dateKey(now))) / (DAY * MINUTE),
    ),
  )
