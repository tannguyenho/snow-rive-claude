// Suy ra từ dữ liệu: việc của một ngày, timebox tạm, khối trên lịch, tổng, số liệu,
// tìm kiếm; và các bước đầu ngày mới, lời nhắc. Thuần.

import type {
  Bucket,
  Data,
  FocusLog,
  Goal,
  GoogleEvent,
  Job,
  Priority,
  ReminderKind,
  RitualKind,
  Search,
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
  keyStart,
  minuteOf,
  mondayOf,
  nextDayStart,
  rangeLabel,
  timeOn,
  toMinutes,
  weekDays,
  weekdayOf,
} from './dates'
import {
  TRASH_DAYS,
  actualMs,
  channelOf,
  closeRun,
  fold,
  hoursOn,
  isLate,
  logsNow,
} from './model'
import { generate } from './repeat'

// ---- Danh sách -------------------------------------------------------------

/** Việc hiện ké ở hôm nay: việc dở, và việc trong Lưu trữ đã tới hạn (ADR-0015). */
const isBorrowed = (task: Task, today: string): boolean =>
  !task.isDone &&
  (task.date === null
    ? task.due !== undefined && task.due.date <= today
    : task.date < today)

/** Ngày mà Kế hoạch của việc được tính vào: việc dở từ hôm trước dồn về hôm nay. */
export const plannedDay = (task: Task, today: string): string | null =>
  isBorrowed(task, today) ? today : task.date

/**
 * Việc của một ngày. Hôm nay có cả việc hiện ké, đứng đầu, cũ nhất ở trên. Nhóm đã
 * xong thì mới xong ở trên.
 */
export const tasksOn = (d: Data, key: string, today: string): { open: Task[]; done: Task[] } => {
  const borrowed =
    key === today
      ? d.tasks
          .filter(t => isBorrowed(t, today))
          .sort((a, b) => (a.date ?? a.due?.date ?? '').localeCompare(b.date ?? b.due?.date ?? ''))
      : []

  return {
    open: [...borrowed, ...d.tasks.filter(t => !t.isDone && t.date === key && key >= today)],
    done: d.tasks
      .filter(t => t.isDone && t.date === key)
      .reverse()
      .sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)),
  }
}

export const tasksIn = (d: Data, bucket: Bucket): Task[] =>
  d.tasks.filter(t => !t.isDone && t.date === null && (t.bucket ?? 'draft') === bucket)

// ---- Sự kiện Google --------------------------------------------------------

/** Sự kiện của các lịch đang chọn. Lịch bị ẩn vẫn chiếm giờ, nên vẫn có ở đây. */
const eventsOf = (d: Data): GoogleEvent[] => {
  const picked = new Set(d.google.calendars.filter(c => c.isOn).map(c => c.id))

  return d.google.isOn ? d.google.events.filter(e => picked.has(e.calendarId)) : []
}

/** Sự kiện hiện trên lịch của một ngày, sớm trước. */
export const eventsOn = (d: Data, key: string): GoogleEvent[] => {
  const base = keyStart(key)
  const end = nextDayStart(base)
  const shown = new Set(d.google.calendars.filter(c => c.isHidden !== true).map(c => c.id))

  return eventsOf(d)
    .filter(e => shown.has(e.calendarId) && e.from < end && e.to > base)
    .sort((a, b) => a.from - b.from || a.to - b.to)
}

/** Giờ bận vì sự kiện, đã gộp chỗ chồng nhau. */
const busyOf = (d: Data): Timebox[] =>
  eventsOf(d)
    .filter(e => e.isAllDay !== true && e.isFree !== true)
    .sort((a, b) => a.from - b.from)
    .reduce<Timebox[]>((list, e) => {
      const last = list.at(-1)

      return last !== undefined && e.from <= last.to
        ? [...list.slice(0, -1), { from: last.from, to: Math.max(last.to, e.to) }]
        : [...list, { from: e.from, to: e.to }]
    }, [])

// ---- Giờ -------------------------------------------------------------------

export const leftOf = (d: Data, task: Task, now: number): number =>
  Math.max(0, task.planMinutes - toMinutes(actualMs(d, task.id, now)))

export const isPastShutdown = (d: Data, now: number): boolean =>
  now >= timeOn(dateKey(now), hoursOn(d, dateKey(now)).shutdown)

/** Từ lúc nào còn xếp được việc vào ngày này. */
const openingOf = (d: Data, key: string, now: number): number => {
  const start = timeOn(key, hoursOn(d, key).workStart)

  return key === dateKey(now) ? Math.max(ceil5(now), start) : start
}

/** Timebox tạm của một ngày: hàng suy ra từ danh sách, không lưu (ADR-0018). */
export const queue = (d: Data, key: string, now: number): Map<string, Timebox> => {
  const starts = new Map<string, Timebox>()

  if (key < dateKey(now)) {
    return starts
  }

  const end = timeOn(key, hoursOn(d, key).shutdown)
  const busy = [...d.tasks.flatMap(t => t.boxes ?? []), ...busyOf(d)].sort(
    (a, b) => a.from - b.from,
  )
  let cursor = openingOf(d, key, now)

  for (const task of d.tasks) {
    if (task.isDone || task.date !== key || task.boxes !== undefined) {
      continue
    }

    const size = task.planMinutes * MINUTE
    let from = cursor

    for (const box of busy) {
      if (box.to > from && box.from < from + size) {
        from = ceil5(box.to)
      }
    }

    if (from + size <= end) {
      starts.set(task.id, { from, to: from + size })
      cursor = from + size
    }
  }

  return starts
}

/** Ngày này còn bao nhiêu việc so với giờ làm việc còn lại. */
export const loadOf = (d: Data, key: string, now: number) => {
  const { open } = tasksOn(d, key, dateKey(now))
  const start = openingOf(d, key, now)
  const planned = open.reduce((sum, t) => sum + leftOf(d, t, now), 0)
  const end = timeOn(key, hoursOn(d, key).shutdown)
  const meetings = busyOf(d).filter(b => b.to > start && b.from < end)
  const taken = meetings.reduce(
    (sum, b) => sum + Math.min(b.to, end) - Math.max(b.from, start),
    0,
  )
  const room = Math.max(0, toMinutes(end - start - taken))
  // Gặp sự kiện trước khi xong thì lùi giờ xong lại bằng độ dài của nó.
  const finishAt = meetings.reduce(
    (at, b) => (b.from < at ? at + b.to - Math.max(b.from, start) : at),
    start + planned * MINUTE,
  )

  return {
    plannedMinutes: planned,
    finishAt,
    freeMinutes: Math.max(0, room - planned),
    overMinutes: Math.max(0, planned - room),
  }
}

/** Timebox đã đặt của việc trong một ngày, để hiện giờ trên dòng việc. */
export const boxOn = (task: Task, key: string): Timebox | undefined =>
  task.boxes?.find(b => dateKey(b.from) === key)

export const boxLabel = (box: Timebox): string => `${clockTime(box.from)}–${clockTime(box.to)}`

export type Block = {
  taskId: string
  /** Vị trí timebox trong việc; -1 là timebox tạm, -2 là bản ghi đã làm. */
  index: number
  title: string
  /** Phút từ 00:00 của ngày. */
  from: number
  to: number
  color: string
  isFaint: boolean
}

/** Khối trên lịch của một ngày: timebox đã đặt, timebox tạm, và bản ghi không có timebox. */
export const blocksOn = (
  d: Data,
  key: string,
  now: number,
  isShown: (task: Task) => boolean = () => true,
): Block[] => {
  const base = keyStart(key)
  const end = nextDayStart(base)
  const today = dateKey(now)
  const clip = (from: number, to: number): { from: number; to: number } => ({
    from: from <= base ? 0 : minuteOf(from),
    to: to >= end ? DAY : minuteOf(to),
  })
  const isHere = (span: Timebox): boolean => span.from < end && span.to > base
  const tasks = d.tasks.filter(isShown)
  const set = tasks.flatMap(task =>
    (task.boxes ?? []).flatMap((box, index) =>
      isHere(box)
        ? [
            {
              taskId: task.id,
              index,
              title: task.title,
              ...clip(box.from, box.to),
              color: channelOf(d, task.channelId).color,
              isFaint: task.isDone || key < today,
            },
          ]
        : [],
    ),
  )
  const temporary = [...queue(d, key, now)].flatMap(([id, box]) => {
    const task = tasks.find(t => t.id === id)

    return task === undefined
      ? []
      : [
          {
            taskId: id,
            index: -1,
            title: task.title,
            ...clip(box.from, box.to),
            color: channelOf(d, task.channelId).color,
            isFaint: false,
          },
        ]
  })
  // Việc làm trước khi có timebox (hay ghi tay) vẫn thấy được trên lịch.
  const logged = d.logs.flatMap(log => {
    const task = d.tasks.find(t => t.id === log.taskId)
    const span = { from: log.startedAt, to: log.endedAt }
    const isBoxed = task?.boxes?.some(b => b.from < span.to && b.to > span.from) === true

    return isBoxed || !isHere(span) || (task !== undefined && !isShown(task))
      ? []
      : [
          {
            taskId: log.taskId,
            index: -2,
            title: task?.title ?? log.title,
            ...clip(span.from, span.to),
            color: task === undefined ? '#77777C' : channelOf(d, task.channelId).color,
            isFaint: true,
          },
        ]
  })

  return [...set, ...temporary, ...logged].filter(b => b.to > b.from)
}

// ---- Tổng ------------------------------------------------------------------

/** Tổng Kế hoạch và Thực tế của một danh sách ngày (FR-HN-11). */
export const totalsOf = (
  d: Data,
  tasks: Task[],
  now: number,
  key?: string,
): { planMinutes: number; actualMinutes: number } => {
  const logs = logsNow(d, now)
  const spent = (task: Task): number => {
    const mine = logs.filter(l => l.taskId === task.id)

    // Việc xong mà chưa có bản ghi nào thì Kế hoạch được tính là đã làm.
    return mine.length === 0
      ? task.isDone
        ? task.planMinutes
        : 0
      : toMinutes(
          mine
            .filter(l => key === undefined || dateKey(l.startedAt) === key)
            .reduce((sum, l) => sum + l.endedAt - l.startedAt, 0),
        )
  }

  return {
    planMinutes: tasks.reduce((sum, t) => sum + t.planMinutes, 0),
    actualMinutes: tasks.reduce((sum, t) => sum + spent(t), 0),
  }
}

// ---- Mục tiêu --------------------------------------------------------------

/** Mục tiêu của một tuần: từ tuần bắt đầu, tới hết tuần nó hoàn thành. */
export const goalsOf = (d: Data, monday: string): Goal[] =>
  d.goals.filter(
    g =>
      g.week <= monday &&
      (!g.isDone || g.doneAt === undefined || mondayOf(dateKey(g.doneAt)) >= monday),
  )

/** Cột mục tiêu ở Hôm nay khi xem ngày `day` (FR-MT-10). */
export const goalsOn = (d: Data, day: string): Goal[] =>
  d.goals.filter(
    g =>
      g.week <= mondayOf(day) &&
      (!g.isDone || g.doneAt === undefined || dateKey(g.doneAt) >= day),
  )

/**
 * Việc hiện dưới mục tiêu: việc chưa xong, và việc xong (trong tuần `monday` nếu có).
 * Mỗi việc lặp chỉ hiện lần gần nhất từ hôm nay, cộng các lần dở.
 */
export const goalTasks = (d: Data, goalId: string, today: string, monday?: string): Task[] => {
  const seen = new Set<string>()
  const mine = d.tasks.filter(t => t.goalId === goalId)
  const open = mine
    .filter(t => !t.isDone)
    .filter(t => {
      if (t.series === undefined || t.series.date < today) {
        return true
      }

      const nearest = mine
        .filter(o => !o.isDone && o.series?.id === t.series?.id && (o.series?.date ?? '') >= today)
        .reduce((best, o) => ((o.series?.date ?? '') < (best.series?.date ?? '') ? o : best))

      return nearest === t && !seen.has(t.series.id) && seen.add(t.series.id) !== undefined
    })
  const done = mine
    .filter(
      t =>
        t.isDone && (monday === undefined || (t.date !== null && mondayOf(t.date) === monday)),
    )
    .sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))

  return [...open, ...done]
}

export const goalTotals = (d: Data, goalId: string, now: number) => {
  const mine = d.tasks.filter(t => t.goalId === goalId)

  return {
    ...totalsOf(d, mine, now),
    leftMinutes: mine.filter(t => !t.isDone).reduce((sum, t) => sum + leftOf(d, t, now), 0),
  }
}

/** Thực tế của mục tiêu trong một ngày (FR-MT-27). */
export const goalOn = (d: Data, goalId: string, key: string, now: number): number => {
  const mine = d.tasks.filter(t => t.goalId === goalId)
  const ids = new Set(mine.map(t => t.id))
  const logs = logsNow(d, now).filter(l => ids.has(l.taskId))
  const withLog = new Set(logs.map(l => l.taskId))

  return (
    toMinutes(
      logs
        .filter(l => dateKey(l.startedAt) === key)
        .reduce((sum, l) => sum + l.endedAt - l.startedAt, 0),
    ) +
    mine
      .filter(t => t.isDone && t.date === key && !withLog.has(t.id))
      .reduce((sum, t) => sum + t.planMinutes, 0)
  )
}

// ---- Số liệu ---------------------------------------------------------------

export type DayStats = {
  key: string
  actualMinutes: number
  planMinutes: number
  goalMinutes: number
  doneCount: number
}

/** Số liệu từng ngày của một tuần. Kế hoạch là của việc xếp hay xong ngày đó. */
export const weekStats = (d: Data, monday: string, now: number): DayStats[] => {
  const today = dateKey(now)
  const logs = logsNow(d, now)
  const goalOf = new Map(d.tasks.map(t => [t.id, t.goalId]))
  const logged = new Set(logs.map(l => l.taskId))
  const sum = (list: FocusLog[]): number =>
    toMinutes(list.reduce((all, l) => all + l.endedAt - l.startedAt, 0))

  return weekDays(monday).map(key => {
    const { open, done } = tasksOn(d, key, today)
    const mine = logs.filter(l => dateKey(l.startedAt) === key)
    // Việc xong mà không bấm giờ thì Kế hoạch được tính là đã làm (ADR-0004).
    const untimed = done.filter(t => !logged.has(t.id))
    const planOf = (tasks: Task[]): number => tasks.reduce((all, t) => all + t.planMinutes, 0)

    return {
      key,
      actualMinutes: sum(mine) + planOf(untimed),
      planMinutes: planOf([...open, ...done]),
      goalMinutes:
        sum(mine.filter(l => goalOf.get(l.taskId) !== undefined)) +
        planOf(untimed.filter(t => t.goalId !== undefined)),
      doneCount: done.length,
    }
  })
}

// ---- Tìm kiếm --------------------------------------------------------------

const isWhen = (task: Task, { when, from, to }: Search, today: string): boolean => {
  const monday = mondayOf(today)

  switch (when) {
    case 'any':
      return true
    case 'none':
      return task.date === null
    case 'today':
      return task.date === today
    case 'past':
      return task.date !== null && task.date < today
    case 'week':
      return task.date !== null && mondayOf(task.date) === monday
    case 'next-week':
      return task.date !== null && mondayOf(task.date) === addDays(monday, 7)
    case 'range':
      return (
        from === undefined || (task.date !== null && task.date >= from && task.date <= (to ?? from))
      )
  }
}

/** Có hỏi gì chưa: chưa thì không liệt kê cả kho việc. */
export const isAsking = ({ text, when, from, channels, priorities }: Search): boolean =>
  fold(text) !== '' ||
  (when === 'range' ? from !== undefined : when !== 'any') ||
  channels.length + priorities.length > 0

/**
 * Tìm trong tiêu đề, bỏ dấu và hoa thường. Việc chưa xong gần hôm nay nhất ở trên,
 * rồi Lưu trữ, rồi việc đã xong; tối đa 50 (viec.md mục 3.13).
 */
export const searchTasks = (
  d: Data,
  search: Search,
  today: string,
): Task[] => {
  const { channels, priorities, hidesDone } = search
  const key = fold(search.text)

  if (!isAsking(search)) {
    return []
  }

  const rank = (task: Task): number =>
    task.isDone
      ? 2e15 - (task.doneAt ?? 0)
      : task.date === null
        ? 1e14
        : Math.abs(keyStart(task.date) - keyStart(today))

  return d.tasks
    .filter(
      t =>
        fold(t.title).includes(key) &&
        isWhen(t, search, today) &&
        (channels.length === 0 || channels.includes(t.channelId)) &&
        (priorities.length === 0 || priorities.includes(t.priority ?? 'medium')) &&
        !(hidesDone && t.isDone),
    )
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 50)
}

/** Bộ lọc của Lưu trữ. */
export const isInDrift = (
  task: Task,
  channels: string[],
  priorities: Priority[],
): boolean =>
  (channels.length === 0 || channels.includes(task.channelId)) &&
  (priorities.length === 0 || priorities.includes(task.priority ?? 'medium'))

// ---- Đầu ngày mới ----------------------------------------------------------

/** Việc dở trôi vào Lưu trữ sau ngần này ngày làm việc bị hoãn. */
const DRIFT_AFTER = 4

/** 00:00 ngay sau ngày làm việc thứ tư bị hoãn; chưa đủ thì không có. */
const driftDay = (d: Data, task: Task, today: string): string | undefined => {
  let count = 0

  for (let key = task.date ?? today; key < today; key = addDays(key, 1)) {
    count += d.workdays.includes(weekdayOf(key)) ? 1 : 0

    if (count === DRIFT_AFTER) {
      return addDays(key, 1)
    }
  }

  return undefined
}

/** Việc dở quá bốn ngày làm việc thì về cuối ngăn Nháp (drift.md mục 3.10). */
const driftOld = (before: Data, now: number): Data => {
  const today = dateKey(now)
  const old = before.tasks
    .filter(
      t =>
        !t.isDone &&
        t.date !== null &&
        t.date < today &&
        t.series === undefined &&
        !isLate(t, now) &&
        driftDay(before, t, today) !== undefined,
    )
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))

  return old.reduce((d, task) => {
    const stopped = d.running?.taskId === task.id ? closeRun(d, now) : d
    const day = driftDay(d, task, today) ?? today
    const seen = d.lastDay === null ? day : addDays(d.lastDay, 1)
    const { boxes, ...rest } = stopped.tasks.find(t => t.id === task.id) ?? task
    const kept = boxes?.filter(b => b.from <= now) ?? []
    const moved: Task = {
      ...rest,
      ...(kept.length === 0 ? {} : { boxes: kept }),
      date: null,
      bucket: 'draft',
      filedAt: now,
      history: [
        ...(task.history ?? []),
        { at: keyStart(day > seen ? day : seen), by: 'system', what: 'Trôi vào Lưu trữ' },
      ],
    }

    return { ...stopped, tasks: [...stopped.tasks.filter(t => t.id !== task.id), moved] }
  }, before)
}

/** Dọn thùng rác, trôi vào Lưu trữ, sinh lần lặp. Chạy một lần mỗi ngày. */
export const startDay = (d: Data, now: number): Data => {
  const today = dateKey(now)

  if (d.lastDay === today) {
    return d
  }

  const kept = d.trash.filter(item => item.at >= dayStart(now) - TRASH_DAYS * DAY * MINUTE)
  const after = generate(driftOld({ ...d, trash: kept }, now), now)

  return {
    ...after,
    lastDay: today,
    waiting: [],
    // Thay đổi của hệ thống không hoàn tác được, và không hoàn tác ngược qua nó.
    undo: after.tasks === d.tasks ? d.undo : null,
  }
}

/** Đã chọn Giữ thì bốn tuần sau mới hỏi lại. */
const KEEP_DAYS = 28

/**
 * Việc nên hỏi Giữ hay Bỏ (FR-DRIFT-30): không ở Nháp, vào ngăn từ trước tuần này, và
 * chưa được chọn Giữ trong bốn tuần gần đây.
 */
export const toReview = (d: Data, now: number): Task[] => {
  const monday = keyStart(mondayOf(dateKey(now)))

  return d.tasks.filter(
    t =>
      !t.isDone &&
      t.date === null &&
      (t.bucket ?? 'draft') !== 'draft' &&
      (t.filedAt ?? t.createdAt) < monday &&
      (t.keptAt === undefined ||
        keyStart(mondayOf(dateKey(t.keptAt))) <= monday - KEEP_DAYS * DAY * MINUTE),
  )
}

// ---- Lời nhắc --------------------------------------------------------------

export type Reminder = { kind: ReminderKind; title: string; text: string; id?: string }

/** Ngày hay tuần có gì để tổng kết không (thong-bao.md mục 3.4). */
const hasWork = (d: Data, keys: string[]): boolean =>
  d.tasks.some(t => t.date !== null && keys.includes(t.date)) ||
  d.logs.some(l => keys.includes(dateKey(l.startedAt)))

/**
 * Lời nhắc tới giờ trong khoảng `(from, now]`. Lỡ thì thôi, không nhắc bù. Đang chạy
 * timer thì không nhắc việc tới giờ, còn ba lời nhắc ngày, tuần chờ timer dừng.
 */
export const remind = (
  before: Data,
  from: number,
  now: number,
): { d: Data; list: Reminder[] } => {
  const today = dateKey(now)
  const { dayStart: morning, dayEnd, weekEnd, task, event } = before.reminders
  const isBusy = before.running !== null || before.rest !== null
  const isNow = (at: number): boolean => at > from && at <= now
  const isWorkday = before.workdays.includes(weekdayOf(today))
  const monday = mondayOf(today)
  const kinds: {
    kind: RitualKind
    once: string
    isOn: boolean
    at: number
    hasData: boolean
    title: string
    text: string
  }[] = [
    {
      kind: 'dayStart',
      once: today,
      isOn: morning.isOn && isWorkday,
      at: timeOn(today, morning.at),
      hasData: true,
      title: 'Bạn đã sẵn sàng?',
      text: 'Bắt đầu ngày mới nào!',
    },
    {
      kind: 'dayEnd',
      once: today,
      isOn: dayEnd.isOn && isWorkday,
      at: timeOn(today, Math.min(DAY - 1, Math.max(0, hoursOn(before, today).shutdown - dayEnd.before))),
      hasData: hasWork(before, [today]),
      title: 'Tổng kết ngày thôi!',
      text: 'Xem hôm nay của bạn thế nào?',
    },
    {
      kind: 'weekEnd',
      once: monday,
      isOn: weekEnd.isOn && weekdayOf(today) === weekEnd.weekday,
      at: timeOn(today, weekEnd.at),
      hasData: hasWork(before, weekDays(monday)),
      title: 'Tổng kết tuần vừa rồi của bạn đã sẵn sàng!',
      text: rangeLabel(monday, addDays(monday, 6)),
    },
  ]
  let { reminded, waiting } = before
  const list: Reminder[] = []

  for (const { kind, once, isOn, at, hasData, title, text } of kinds) {
    const isWaiting = waiting.includes(kind)

    if (isBusy && isOn && isNow(at) && reminded[kind] !== once && !isWaiting) {
      waiting = [...waiting, kind]
    } else if (!isBusy && (isWaiting || (isOn && isNow(at) && reminded[kind] !== once))) {
      waiting = waiting.filter(k => k !== kind)
      reminded = { ...reminded, [kind]: once }

      if (hasData && isOn) {
        list.push({ kind, title, text })
      }
    }
  }

  const leadOf = (minutes: number): string =>
    minutes === 0 ? '' : ` · sau ${minutes === 60 ? '1 giờ' : `${minutes} phút`}`
  const isDue = (span: Timebox, minutes: number): boolean =>
    isNow(span.from - minutes * MINUTE) && span.from >= now - MINUTE

  if (task.isOn && !isBusy) {
    for (const t of before.tasks) {
      for (const box of t.isDone ? [] : (t.boxes ?? [])) {
        if (isDue(box, task.before)) {
          const text = `${boxLabel(box)}${leadOf(task.before)}`
          list.push({ kind: 'task', title: t.title, text, id: t.id })
        }
      }
    }
  }

  if (event.isOn && !isBusy) {
    // Sự kiện cả ngày, nơi làm việc và lịch đang ẩn thì không nhắc.
    for (const e of eventsOn(before, today)) {
      if (e.isAllDay !== true && e.isFree !== true && isDue(e, event.before)) {
        const text = `${boxLabel(e)}${leadOf(event.before)}`
        list.push({ kind: 'event', title: e.title, text, id: e.id })
      }
    }
  }

  return {
    d: reminded === before.reminded && waiting === before.waiting
      ? before
      : { ...before, reminded, waiting },
    list,
  }
}

/** Việc còn mấy mili giây nữa thì Thực tế chạm Kế hoạch; đã vượt thì không có. */
export const msToPlan = (d: Data, now: number): number | undefined => {
  const run = d.running
  const task = d.tasks.find(t => t.id === run?.taskId)
  const left = task === undefined ? 0 : task.planMinutes * MINUTE - actualMs(d, task.id, now)

  return left > 0 ? left : undefined
}

// ---- Lịch chạy -------------------------------------------------------------

export const MAX_JOBS = 10

/** Lịch chạy tới giờ trong khoảng (from, now]; mỗi lịch một lần mỗi ngày, lỡ thì thôi. */
export const dueJobs = (d: Data, from: number, now: number): { d: Data; list: Job[] } => {
  const today = dateKey(now)
  const list = d.isJobsOn
    ? d.jobs.filter(job => {
        const at = timeOn(today, job.at)

        return (
          job.isOn &&
          job.lastRun !== today &&
          job.days.includes(weekdayOf(today)) &&
          at > from &&
          at <= now
        )
      })
    : []

  return list.length === 0
    ? { d, list }
    : {
        d: { ...d, jobs: d.jobs.map(job => (list.includes(job) ? { ...job, lastRun: today } : job)) },
        list,
      }
}
