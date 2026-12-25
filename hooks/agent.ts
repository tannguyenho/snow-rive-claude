// Claude gọi tool của Snow Rise: kiểm tham số, ghi, và trả bản đọc.

import type { Job } from '../types'
import { DAY, dateKey, hourLabel, mondayOf, parseHour, timeOn, weekdayName } from './dates'
import { MAX_JOBS } from './day'
import { type $, PIP_FAILED, agentChange, closePip, load, openPip, tick, tweak } from './io'
import {
  addGoal,
  addLog,
  addTask,
  closeRun,
  editLog,
  isLogSpan,
  patchGoal,
  removeLog,
  restoreTask,
  startFocus,
  startRest,
} from './model'
import { defaultRule, seriesOf, setRepeat, setWorkdays, stopRepeat } from './repeat'
import {
  BAD_DATE,
  aroundTask,
  badChannel,
  channelIn,
  dayIn,
  daySnapshot,
  driftSnapshot,
  editGoal,
  editSubtask,
  editTask,
  focusLog,
  goalView,
  minutes,
  readFields,
  rangeIn,
  ruleIn,
  searchSnapshot,
  statsSnapshot,
  text,
  texts,
  trashSnapshot,
  weekSnapshot,
  weekdays,
  type Input,
} from './tools'

type Reply = { result: string } | { deny: string }

// Kết quả của tool do mod đăng ký phải là chuỗi: Claude đọc JSON trong đó.
const answer = (result: unknown): Reply => ({ result: JSON.stringify(result) })
const deny = (reason: string): Reply => ({ deny: reason })

async function addOne($: $, input: Input): Promise<Reply> {
  const title = text(input.title)
  const planMinutes = minutes(input.planMinutes)
  const fields = readFields(await load($), input)

  if (title === undefined) {
    return deny('Thiếu title: tên việc.')
  }

  if (typeof fields === 'string') {
    return deny(fields)
  }

  const { place, goalId, channelId, priority, due, startAt } = fields
  const note = text(input.note)
  const subtasks = texts(input.subtasks)
  let id = ''
  const d = await agentChange($, (before, now) => {
    id = String(before.nextId)

    return addTask(
      before,
      now,
      {
        title,
        ...(planMinutes === undefined || planMinutes === 0 ? {} : { planMinutes }),
        ...(goalId == null ? {} : { goalId }),
        ...(channelId === undefined ? {} : { channelId }),
        ...(priority === undefined ? {} : { priority }),
        ...(due == null ? {} : { due }),
        ...(note === undefined ? {} : { note }),
        ...(subtasks === undefined ? {} : { subtasks }),
        // Claude thêm lần lượt từng việc: vào đầu danh sách thì thứ tự bị ngược.
        isTop: false,
      },
      place ?? { date: dateKey(now) },
      startAt,
    )
  })
  const { history: _history, ...added } = d.tasks.find(t => t.id === id) ?? { id }

  return answer({ added })
}

async function editOne($: $, input: Input): Promise<Reply> {
  const id = text(input.id)
  const current = await load($)
  const fields = readFields(current, input)
  const isTrashed = current.trash.some(t => t.task.id === id)

  if (id !== undefined && isTrashed && input.isDeleted === false) {
    const d = await agentChange($, before => restoreTask(before, id))

    return answer(aroundTask(d, await $.clock.now(), id))
  }

  if (id === undefined || !current.tasks.some(t => t.id === id)) {
    return deny(
      isTrashed
        ? 'Việc đang ở thùng rác. Khôi phục bằng isDeleted false trước khi sửa.'
        : `Không có việc với id ${String(input.id)}. Gọi today để lấy id.`,
    )
  }

  if (typeof fields === 'string') {
    return deny(fields)
  }

  const d = await agentChange($, (before, now) => editTask(before, now, id, input, fields))

  return answer(aroundTask(d, await $.clock.now(), id))
}

async function editPart($: $, input: Input): Promise<Reply> {
  const id = text(input.id)
  const subtaskId = text(input.subtaskId)
  const task = (await load($)).tasks.find(t => t.id === id)

  if (id === undefined || task === undefined) {
    return deny(`Không có việc với id ${String(input.id)}. Gọi today để lấy id.`)
  }

  if (subtaskId === undefined && text(input.title) === undefined) {
    return deny('Thêm subtask cần title.')
  }

  if (subtaskId !== undefined && !(task.subtasks ?? []).some(x => x.id === subtaskId)) {
    return deny(`Việc này không có subtask với id ${subtaskId}.`)
  }

  const d = await agentChange($, (before, now) => editSubtask(before, now, id, input))

  return answer({ subtasks: d.tasks.find(t => t.id === id)?.subtasks ?? [] })
}

async function repeatOne($: $, input: Input): Promise<Reply> {
  const id = text(input.id)
  const current = await load($)
  const task = current.tasks.find(t => t.id === id)
  const at = input.at === undefined ? undefined : parseHour(input.at)

  if (id === undefined || task === undefined || task.isDone) {
    return deny(`Không có việc chưa xong với id ${String(input.id)}.`)
  }

  if (input.isStopped === true) {
    const seriesId = seriesOf(current, task)?.id

    if (seriesId === undefined) {
      return deny('Việc này không lặp.')
    }

    const d = await agentChange($, (before, now) => stopRepeat(before, now, seriesId))

    return answer(aroundTask(d, await $.clock.now(), id))
  }

  const rule = ruleIn(input, kind => defaultRule(kind, task.date ?? dateKey(task.createdAt)))

  if (typeof rule === 'string' || (input.at !== undefined && at === undefined)) {
    return deny(typeof rule === 'string' ? rule : 'at phải dạng HH:MM.')
  }

  const d = await agentChange($, (before, now) => setRepeat(before, now, id, rule, at))

  return answer(aroundTask(d, await $.clock.now(), id))
}

async function logOne($: $, input: Input): Promise<Reply> {
  const now = await $.clock.now()
  const current = await load($)
  const logId = text(input.logId)
  const id = text(input.id)
  const old = current.logs.find(l => l.id === logId)

  if (logId !== undefined && old === undefined) {
    return deny(`Không có bản ghi với logId ${logId}. Gọi focus_log để lấy id.`)
  }

  if (old !== undefined && input.isDeleted === true) {
    const d = await agentChange($, before => removeLog(before, old.id), true)

    return answer(focusLog(d, now, dateKey(old.startedAt)))
  }

  if (old === undefined && !current.tasks.some(t => t.id === id)) {
    return deny(`Không có việc với id ${String(input.id)}. Gọi today để lấy id.`)
  }

  const date =
    input.date === undefined && old !== undefined ? dateKey(old.startedAt) : dayIn(input, now)
  const from = parseHour(input.from)
  const to = input.to === '24:00' ? DAY : parseHour(input.to)

  if (date === null || from === undefined || to === undefined) {
    return deny(`Cần from và to dạng HH:MM. ${BAD_DATE}`)
  }

  const start = timeOn(date, from)
  const end = timeOn(date, to)

  if (!isLogSpan(start, end, now)) {
    return deny('from phải trước to, trong một ngày, và to không sau bây giờ.')
  }

  const d = await agentChange(
    $,
    (before, at) =>
      old === undefined
        ? addLog(before, at, id ?? '', start, end)
        : editLog(before, at, old.id, start, end),
    true,
  )

  return answer(focusLog(d, now, date))
}

async function addAim($: $, input: Input): Promise<Reply> {
  const title = text(input.title)
  const now = await $.clock.now()
  const date = dayIn(input, now)
  const current = await load($)
  const channelId = channelIn(current, input.channel)
  const note = text(input.note)

  if (title === undefined || date === null) {
    return deny(title === undefined ? 'Thiếu title: tên mục tiêu.' : BAD_DATE)
  }

  if (text(input.channel) !== undefined && channelId === undefined) {
    return deny(badChannel(current))
  }

  let id = ''
  const d = await agentChange($, (before, at) => {
    id = String(before.nextId)
    const after = addGoal(before, at, title, mondayOf(date), channelId)

    return note === undefined ? after : patchGoal(after, id, { note })
  })
  const goal = d.goals.find(g => g.id === id)

  return answer({ added: goal === undefined ? null : goalView(d, goal, now) })
}

async function editAim($: $, input: Input): Promise<Reply> {
  const id = text(input.id)
  const now = await $.clock.now()
  const date = dayIn(input, now)
  const current = await load($)
  const channelId = channelIn(current, input.channel)

  if (id === undefined || !current.goals.some(g => g.id === id)) {
    return deny(`Không có mục tiêu với id ${String(input.id)}. Gọi week để lấy id.`)
  }

  if (date === null) {
    return deny(BAD_DATE)
  }

  if (text(input.channel) !== undefined && channelId === undefined) {
    return deny(badChannel(current))
  }

  const week = input.date === undefined ? undefined : mondayOf(date)
  const d = await agentChange($, (before, at) => editGoal(before, at, id, input, week, channelId))
  const goal = d.goals.find(g => g.id === id)

  return answer(goal === undefined ? { deleted: id } : { goal: goalView(d, goal, now) })
}

async function runFocus($: $, input: Input): Promise<Reply> {
  const id = text(input.id)
  const current = await load($)

  if (input.action === 'stop' || input.action === 'rest') {
    if (input.action === 'rest' && current.running === null) {
      return deny('Chưa có việc nào đang chạy để nghỉ.')
    }

    const isRest = input.action === 'rest'
    const d = await tweak($, (before, now) => (isRest ? startRest(before, now) : closeRun(before, now)))

    return answer(daySnapshot(d, await $.clock.now()))
  }

  const task = current.tasks.find(t => t.id === id)

  if (id === undefined || task === undefined || task.isDone) {
    return deny(`Không có việc chưa xong với id ${String(input.id)}.`)
  }

  const d = await tweak($, (before, now) => startFocus(before, now, id))

  return answer(daySnapshot(d, await $.clock.now()))
}

async function setSchedule($: $, input: Input): Promise<Reply> {
  const current = await load($)
  const days = weekdays(input.workdays)
  const own = weekdays([input.weekday])?.[0]

  if (input.weekday !== undefined && own === undefined) {
    return deny('weekday là số từ 0 (Chủ Nhật) tới 6 (Thứ Bảy).')
  }

  const hours = (own === undefined ? undefined : current.dayHours[String(own)]) ?? current.hours

  if (own !== undefined && input.isCleared === true) {
    const d = await tweak($, before => {
      const { [String(own)]: _old, ...rest } = before.dayHours

      return { ...before, dayHours: rest }
    })

    return answer(daySnapshot(d, await $.clock.now()))
  }

  const next = {
    workStart: parseHour(input.workStart) ?? hours.workStart,
    shutdown: parseHour(input.shutdown) ?? hours.shutdown,
  }
  const isSame = next.workStart === hours.workStart && next.shutdown === hours.shutdown

  if ((isSame && days === undefined) || next.workStart >= next.shutdown) {
    return deny(
      'Cần workStart hoặc shutdown dạng "HH:MM" khác giờ đang đặt, hay workdays; giờ bắt đầu phải trước giờ kết thúc.',
    )
  }

  const d = await tweak($, (before, now) => {
    const after =
      own === undefined
        ? { ...before, hours: next }
        : { ...before, dayHours: { ...before.dayHours, [String(own)]: next } }

    return days === undefined ? after : setWorkdays(after, now, days)
  })

  return answer(daySnapshot(d, await $.clock.now()))
}

const MAX_MEMORY = 100

async function remember($: $, input: Input): Promise<Reply> {
  const { memory } = await load($)
  const id = text(input.id)
  const words = text(input.text)

  if (id !== undefined && !memory.some(m => m.id === id)) {
    return deny(`Không có ghi nhớ với id ${id}. Gọi today để lấy id.`)
  }

  if (words !== undefined && words.length > 500) {
    return deny('Ghi nhớ tối đa 500 ký tự.')
  }

  if (words === undefined && !(id !== undefined && input.isDeleted === true)) {
    return deny('Thiếu text: điều cần nhớ.')
  }

  if (id === undefined && memory.length >= MAX_MEMORY) {
    return deny(`Đã đủ ${MAX_MEMORY} ghi nhớ. Xoá bớt trước khi thêm.`)
  }

  const d = await tweak($, before =>
    id === undefined
      ? {
          ...before,
          nextId: before.nextId + 1,
          memory: [{ id: String(before.nextId), text: words ?? '' }, ...before.memory],
        }
      : {
          ...before,
          memory:
            input.isDeleted === true
              ? before.memory.filter(m => m.id !== id)
              : before.memory.map(m => (m.id === id ? { ...m, text: words ?? m.text } : m)),
        },
  )

  return answer({ memory: d.memory })
}

const jobView = (job: Job) => ({
  id: job.id,
  name: job.name,
  prompt: job.prompt,
  at: hourLabel(job.at),
  weekdays: job.days.map(weekdayName),
  isOn: job.isOn,
})

/** Lịch chạy tự gửi lời nhắn về sau, nên lịch Claude đặt luôn chờ người dùng bật. */
async function setJob($: $, input: Input): Promise<Reply> {
  const { jobs } = await load($)
  const id = text(input.id)
  const old = jobs.find(job => job.id === id)
  const at = input.at === undefined ? old?.at : parseHour(input.at)
  const name = text(input.name) ?? old?.name
  const prompt = text(input.prompt) ?? old?.prompt
  const days = input.weekdays === undefined ? old?.days : weekdays(input.weekdays)

  if (id === undefined && input.name === undefined && input.prompt === undefined) {
    return answer({ jobs: jobs.map(jobView) })
  }

  if (id !== undefined && old === undefined) {
    return deny(`Không có lịch chạy với id ${id}.`)
  }

  if (id !== undefined && input.isDeleted === true) {
    const d = await tweak($, before => ({ ...before, jobs: before.jobs.filter(x => x.id !== id) }))

    return answer({ jobs: d.jobs.map(jobView) })
  }

  if (name === undefined || prompt === undefined || at === undefined) {
    return deny('Cần name, prompt và at dạng HH:MM.')
  }

  if (input.weekdays !== undefined && days === undefined) {
    return deny('weekdays là các số từ 0 (Chủ Nhật) tới 6 (Thứ Bảy).')
  }

  if (old === undefined && jobs.length >= MAX_JOBS) {
    return deny(`Đã đủ ${MAX_JOBS} lịch chạy.`)
  }

  const next = {
    name: name.slice(0, 80),
    prompt: prompt.slice(0, 2000),
    at,
    days: days ?? [0, 1, 2, 3, 4, 5, 6],
    isOn: false,
  }
  const d = await tweak($, before =>
    old === undefined
      ? {
          ...before,
          nextId: before.nextId + 1,
          jobs: [...before.jobs, { id: String(before.nextId), ...next }],
        }
      : { ...before, jobs: before.jobs.map(x => (x.id === old.id ? { ...x, ...next } : x)) },
  )

  return answer({
    jobs: d.jobs.map(jobView),
    note: 'Lịch vừa đặt đang tắt. Người dùng bật nó ở Snow Rise › Cài đặt › Claude.',
  })
}

/** Chạy một tool của Snow Rise theo tên ngắn. */
export async function runTool($: $, name: string, input: Input): Promise<Reply> {
  const now = await $.clock.now()

  switch (name) {
    case 'today':
    case 'week':
    case 'focus_log': {
      const date = dayIn(input, now)

      if (date === null) {
        return deny(BAD_DATE)
      }

      const d = await tick($)

      return answer(
        name === 'today'
          ? daySnapshot(d, now, date)
          : name === 'week'
            ? weekSnapshot(d, now, date)
            : focusLog(d, now, date),
      )
    }
    case 'stats': {
      const range = rangeIn(input, now)

      if (range === null) {
        return deny(BAD_DATE)
      }

      const d = await tick($)
      const channelId = channelIn(d, input.channel)

      return text(input.channel) !== undefined && channelId === undefined
        ? deny(badChannel(d))
        : answer(statsSnapshot(d, now, range, channelId))
    }
    case 'drift':
      return answer(driftSnapshot(await load($), now))
    case 'search':
      return answer(searchSnapshot(await load($), now, text(input.text) ?? ''))
    case 'trash':
      return answer(trashSnapshot(await load($), now))
    case 'add_task':
      return addOne($, input)
    case 'update_task':
      return editOne($, input)
    case 'update_subtask':
      return editPart($, input)
    case 'set_repeat':
      return repeatOne($, input)
    case 'log_time':
      return logOne($, input)
    case 'add_goal':
      return addAim($, input)
    case 'update_goal':
      return editAim($, input)
    case 'focus':
      return runFocus($, input)
    case 'set_hours':
      return setSchedule($, input)
    case 'remember':
      return remember($, input)
    case 'schedule':
      return setJob($, input)
    case 'pip':
      if (input.isOpen === false) {
        await closePip($)

        return answer({ isOpen: false })
      }

      return (await openPip($)) ? answer({ isOpen: true }) : deny(PIP_FAILED)
    default:
      return deny(`Snow Rise không có tool ${name}.`)
  }
}
