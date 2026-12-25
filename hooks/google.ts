// Lịch Google qua connector Google Calendar của Claude: kéo sự kiện về, và nếu người
// dùng bật thì đưa timebox lên lịch tên "Snow Rise". Mod không giữ token nào.

import type { Data, GoogleCalendar, GoogleEvent, Pushed, Task, Timebox } from '../types'
import { MINUTE, addMonths, clockTime, dateKey, keyStart } from './dates'
import { type $, load, repair, show, tweak } from './io'
import { NO_GOOGLE, patchTask } from './model'

/** Tên lịch riêng để nhận timebox; người dùng tự tạo bên Google. */
export const PUSH_CALENDAR = 'Snow Rise'
export const SYNC_EVERY = 5 * MINUTE
const PAGE = 250
const MAX_PAGES = 8
/** Mỗi lượt ghi tối đa ngần này sự kiện; còn lại để lượt sau. */
const MAX_WRITES = 40

const NO_CONNECTOR =
  'Claude chưa có connector Google Calendar. Thêm nó trong Settings › Connectors của Claude rồi thử lại.'

/** Connector không trả màu lịch, nên mod tự chia màu theo thứ tự. */
const COLORS = ['#64B5F6', '#81C784', '#FFD54F', '#F06292', '#4DB6AC', '#BA68C8', '#FFB74D']

type Json = Record<string, unknown>

const isJson = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isJson) : [])

/** Connector nào đọc được lịch Google: tên máy chủ, lấy từ tên tool. */
async function findServer($: $): Promise<string | undefined> {
  const names = new Set((await $.tool.list()).map(tool => tool.name))

  return [...names]
    .map(name => /^mcp__(.+)__list_events$/.exec(name)?.[1])
    .find(server => server !== undefined && names.has(`mcp__${server}__list_calendars`))
}

async function ask($: $, server: string, tool: string, args: Json): Promise<Json> {
  const { content, isError, structuredContent } = await $.mcp.call(server, tool, args)
  const raw = content.map(part => part.text ?? '').join('')

  if (isError) {
    throw new Error(raw.slice(0, 200))
  }

  const value: unknown = structuredContent ?? (raw === '' ? {} : JSON.parse(raw))

  return isJson(value) ? value : {}
}

const localIso = (ms: number): string => `${dateKey(ms)}T${clockTime(ms)}:00`

/** Từ đầu tháng trước tới hết ba tháng tới (FR-GC-10). */
export const windowOf = (now: number): { from: number; to: number } => {
  const first = `${dateKey(now).slice(0, 8)}01`

  return { from: keyStart(addMonths(first, -1)), to: keyStart(addMonths(first, 4)) }
}

/** Mốc của Google: có giờ thì `dateTime`, cả ngày thì `date`. */
const momentOf = (value: unknown): { at: number; isDay: boolean } | undefined => {
  const day = isJson(value) ? text(value.date) : undefined
  const time = isJson(value) ? text(value.dateTime) : undefined
  const at = time === undefined ? (day === undefined ? NaN : keyStart(day.slice(0, 10))) : Date.parse(time)

  return Number.isFinite(at) ? { at, isDay: time === undefined } : undefined
}

/** Link do người khác đặt vào sự kiện: chỉ nhận https, và không dài bất thường. */
const webLink = (value: unknown): string | undefined => {
  const link = text(value)

  return link !== undefined && link.length <= 1000 && /^https:\/\/\S+$/.test(link) ? link : undefined
}

/** Sự kiện của Google thành sự kiện của app; đã huỷ, đã từ chối hay hỏng thì bỏ. */
export const readEvent = (raw: Json, calendarId: string, prefix: string): GoogleEvent | undefined => {
  const start = momentOf(raw.start)
  const end = momentOf(raw.end)
  const id = text(raw.id)
  const mine = list(raw.attendees).find(person => person.self === true)
  const status = String(raw.status ?? '').toLowerCase()

  if (
    id === undefined ||
    start === undefined ||
    end === undefined ||
    status === 'cancelled' ||
    mine?.responseStatus === 'declined'
  ) {
    return undefined
  }

  const isFree =
    /transparent/i.test(String(raw.transparency ?? '')) ||
    /free/i.test(String(raw.availability ?? '')) ||
    /working_?location/i.test(String(raw.eventType ?? ''))
  const place = text(raw.location)
  const link = webLink(raw.htmlLink)
  const meet = webLink(raw.conferenceUrl)

  return {
    id: `${prefix}${id}`,
    calendarId,
    title: (text(raw.summary) ?? '(Không có tiêu đề)').slice(0, 200),
    from: start.at,
    to: Math.max(end.at, start.at),
    ...(start.isDay ? { isAllDay: true as const } : {}),
    ...(isFree ? { isFree: true as const } : {}),
    ...(place === undefined ? {} : { place: place.slice(0, 300) }),
    ...(link === undefined ? {} : { link }),
    ...(meet === undefined || meet === place ? {} : { meet }),
  }
}

/** Mọi sự kiện của một lịch trong khoảng đang giữ. `isWhole` là đã đọc hết các trang. */
async function eventsIn($: $, server: string, calendar: GoogleCalendar, prefix: string, now: number) {
  const span = windowOf(now)
  const events: GoogleEvent[] = []
  let pageToken: string | undefined

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const answer = await ask($, server, 'list_events', {
      calendarId: calendar.id,
      startTime: localIso(span.from),
      endTime: localIso(span.to),
      orderBy: 'startTime',
      pageSize: PAGE,
      eventType: ['DEFAULT', 'OUT_OF_OFFICE', 'FOCUS_TIME', 'FROM_GMAIL', 'WORKING_LOCATION', 'BIRTHDAY'],
      ...(pageToken === undefined ? {} : { pageToken }),
    })
    events.push(
      ...list(answer.events).flatMap(raw => {
        const event = readEvent(raw, calendar.id, prefix)

        return event === undefined ? [] : [event]
      }),
    )
    pageToken = text(answer.nextPageToken)

    if (pageToken === undefined) {
      return { events, isWhole: true }
    }
  }

  return { events, isWhole: false }
}

/** Danh sách lịch mới, giữ lựa chọn cũ. Lịch mới thêm sau lần đầu thì chưa được chọn. */
export const mergeCalendars = (raw: Json[], old: GoogleCalendar[]): GoogleCalendar[] =>
  raw.flatMap((item, index) => {
    const id = text(item.id)

    if (id === undefined) {
      return []
    }

    const prior = old.find(c => c.id === id)
    const name = (text(item.summary) ?? id).slice(0, 80)

    return [
      {
        id,
        name,
        color: prior?.color ?? COLORS[index % COLORS.length] ?? '#64B5F6',
        // Lần đầu: chọn mọi lịch, trừ lịch nhận timebox.
        isOn: prior?.isOn ?? (old.length === 0 && name !== PUSH_CALENDAR),
        ...(prior?.isHidden === true ? { isHidden: true as const } : {}),
      },
    ]
  })

const reasonOf = (error: unknown): string =>
  `Google Calendar chưa trả lời: ${String((error as Error | undefined)?.message ?? error).slice(0, 120)}`

let isBusy = false

/** Kéo lịch và sự kiện; lỗi thì giữ bản đang có và ghi lý do. */
export async function syncGoogle($: $): Promise<void> {
  if (isBusy || !(await load($)).google.isOn) {
    return
  }

  isBusy = true
  await show($, { isSyncing: true })

  try {
    const server = await findServer($)

    if (server === undefined) {
      throw new Error('NO_CONNECTOR')
    }

    const now = await $.clock.now()
    const answer = await ask($, server, 'list_calendars', { pageSize: PAGE })
    const calendars = mergeCalendars(list(answer.calendars), (await load($)).google.calendars)
    const home = calendars.find(c => c.name === PUSH_CALENDAR)
    const { isPushing } = (await load($)).google
    const events: GoogleEvent[] = []

    for (const [index, calendar] of calendars.entries()) {
      // Lịch nhận timebox không vẽ lại thành sự kiện (FR-BL-34).
      if (calendar.isOn && !(isPushing && calendar.id === home?.id)) {
        events.push(...(await eventsIn($, server, calendar, `${index}-`, now)).events)
      }
    }

    await tweak($, d =>
      d.google.isOn
        ? {
            ...d,
            google: {
              ...withoutError(d.google),
              // Lựa chọn người dùng vừa đổi trong lúc chờ thì thắng.
              calendars: calendars.map(c => ({
                ...c,
                ...(d.google.calendars.find(x => x.id === c.id) ?? {}),
                name: c.name,
              })),
              events,
              syncedAt: now,
            },
          }
        : d,
    )

    if (isPushing && home !== undefined) {
      await pushBoxes($, server, home, now)
    }
  } catch (error) {
    const reason =
      (error as Error | undefined)?.message === 'NO_CONNECTOR' ? NO_CONNECTOR : reasonOf(error)
    await tweak($, d => ({ ...d, google: { ...d.google, error: reason } }))
  } finally {
    isBusy = false
    await show($, { isSyncing: false })
  }
}

const withoutError = ({ error: _error, ...google }: Data['google']): Data['google'] => google

/** Nhịp nền: chưa tới năm phút từ lượt trước (kể cả của phiên khác) thì thôi. */
export async function syncIfDue($: $): Promise<void> {
  const { google } = await load($)

  if (google.isOn && (await $.clock.now()) - (google.syncedAt ?? 0) >= SYNC_EVERY) {
    await syncGoogle($)
  }
}

export async function connectGoogle($: $): Promise<void> {
  await tweak($, d => ({ ...d, google: { ...NO_GOOGLE, isOn: true } }))
  await syncGoogle($)
  const { google } = await load($)

  // Chưa có connector thì chưa kết nối gì: giữ lý do, về nút Kết nối.
  if (google.syncedAt === null) {
    await tweak($, d => ({ ...d, google: { ...d.google, isOn: false } }))
  }
}

/** Thôi dùng lịch Google: xoá bản sao ở máy, và dọn những timebox mod đã đưa lên. */
export async function disconnectGoogle($: $): Promise<void> {
  const { google } = await load($)
  await tweak($, d => ({ ...d, google: NO_GOOGLE }))
  await recall($, google)
}

/** Bật thì đưa timebox lên ngay; tắt thì gỡ những gì đã đưa. Timebox trong app còn nguyên. */
export async function setPushing($: $, isPushing: boolean): Promise<void> {
  const { google } = await load($)
  await tweak($, d => ({
    ...d,
    google: { ...d.google, isPushing, pushed: isPushing ? d.google.pushed : [] },
  }))

  if (isPushing) {
    await syncGoogle($)
  } else {
    await recall($, google)
  }
}

/** Gỡ khỏi Google những timebox chưa diễn ra mà mod đã tạo; không để lại kế hoạch cũ. */
async function recall($: $, { calendars, pushed }: Data['google']): Promise<void> {
  const now = await $.clock.now()
  const home = calendars.find(c => c.name === PUSH_CALENDAR)
  const server = pushed.some(p => p.to > now) ? await findServer($) : undefined

  if (server === undefined || home === undefined) {
    return
  }

  for (const { eventId } of pushed.filter(p => p.to > now)) {
    try {
      await ask($, server, 'delete_event', {
        calendarId: home.id,
        eventId,
        notificationLevel: 'NONE',
      })
    } catch {
      // Sự kiện đã bị xoá bên Google, hoặc đang mất mạng: người dùng tự xoá được.
    }
  }
}

export async function pickCalendar($: $, id: string, isOn: boolean): Promise<void> {
  await tweak($, d => ({
    ...d,
    google: {
      ...d.google,
      calendars: d.google.calendars.map(c => (c.id === id ? { ...c, isOn } : c)),
      events: isOn ? d.google.events : d.google.events.filter(e => e.calendarId !== id),
    },
  }))

  if (isOn) {
    await syncGoogle($)
  }
}

export function hideCalendar($: $, id: string, isHidden: boolean) {
  return tweak($, d => ({
    ...d,
    google: {
      ...d.google,
      calendars: d.google.calendars.map(({ isHidden: was, ...c }) => {
        const next = c.id === id ? isHidden : was === true

        return next ? { ...c, isHidden: true as const } : c
      }),
    },
  }))
}

// ---- Đưa timebox lên Google ------------------------------------------------

type Slot = { task: Task; box: Timebox }

/** Việc phải làm để lịch Snow Rise bên Google khớp với timebox trong app. */
export type PushPlan = {
  create: Slot[]
  update: { slot: Slot; eventId: string }[]
  /** Bên app đã gỡ: xoá sự kiện của mod. */
  remove: Pushed[]
  /** Bên Google đã dời hay xoá, bên app chưa đổi: app theo Google. */
  moved: { pushed: Pushed; to: Timebox }[]
  dropped: Pushed[]
  keep: Pushed[]
}

const isAt = (a: Timebox, b: Timebox): boolean => a.from === b.from && a.to === b.to

/** So ba bên: timebox trong app, bản đã đưa lần trước, và sự kiện đang có bên Google. */
export const planPush = (
  d: Data,
  remote: GoogleEvent[],
  isWhole: boolean,
  now: number,
): PushPlan => {
  const plan: PushPlan = { create: [], update: [], remove: [], moved: [], dropped: [], keep: [] }
  const slots: Slot[] = d.tasks.flatMap(task =>
    (task.boxes ?? []).filter(box => box.to > now).map(box => ({ task, box })),
  )
  const free = new Set(slots)
  const take = (isMatch: (slot: Slot) => boolean): Slot | undefined => {
    const slot = [...free].find(isMatch)

    if (slot !== undefined) {
      free.delete(slot)
    }

    return slot
  }
  // Sự kiện đã qua thì để yên bên Google.
  const pushed = d.google.pushed.filter(p => p.to > now)
  const same = new Map(
    pushed.map(p => [p, take(({ task, box }) => task.id === p.taskId && isAt(box, p))]),
  )

  for (const p of pushed) {
    const event = remote.find(e => e.id === p.eventId)
    const own = same.get(p)

    if (own !== undefined) {
      if (event === undefined) {
        // Danh sách đọc chưa hết thì chưa thể nói là đã bị xoá.
        plan[isWhole ? 'dropped' : 'keep'].push(p)
      } else if (!isAt(event, p)) {
        plan.moved.push({ pushed: p, to: { from: event.from, to: event.to } })
      } else if (own.task.title !== p.title) {
        plan.update.push({ slot: own, eventId: p.eventId })
      } else {
        plan.keep.push(p)
      }

      continue
    }

    // Bên app đã đổi giờ: app thắng.
    const next = take(({ task }) => task.id === p.taskId)

    if (next === undefined) {
      if (event !== undefined) {
        plan.remove.push(p)
      }
    } else if (event === undefined) {
      plan.create.push(next)
    } else {
      plan.update.push({ slot: next, eventId: p.eventId })
    }
  }

  plan.create.push(...free)

  return plan
}

async function pushBoxes($: $, server: string, home: GoogleCalendar, now: number): Promise<void> {
  const { events, isWhole } = await eventsIn($, server, home, '', now)
  const plan = planPush(await load($), events, isWhole, now)
  const kept: Pushed[] = [...plan.keep]
  const quiet = { calendarId: home.id, notificationLevel: 'NONE' }
  const bodyOf = ({ task, box }: Slot): Json => ({
    summary: task.title,
    startTime: localIso(box.from),
    endTime: localIso(box.to),
  })
  const recordOf = ({ task, box }: Slot, eventId: string): Pushed => ({
    taskId: task.id,
    eventId,
    title: task.title,
    ...box,
  })
  let writes = 0

  try {
    for (const { slot, eventId } of plan.update) {
      if (writes < MAX_WRITES) {
        writes += 1
        await ask($, server, 'update_event', { ...quiet, eventId, ...bodyOf(slot) })
        kept.push(recordOf(slot, eventId))
      } else {
        kept.push(...(await load($)).google.pushed.filter(p => p.eventId === eventId))
      }
    }

    for (const p of plan.remove) {
      if (writes < MAX_WRITES) {
        writes += 1
        await ask($, server, 'delete_event', { ...quiet, eventId: p.eventId })
      } else {
        kept.push(p)
      }
    }

    for (const slot of plan.create.slice(0, Math.max(0, MAX_WRITES - writes))) {
      // Lần trước ghi rồi mà app chưa kịp nhớ: nhận lại sự kiện đó, không tạo thêm.
      const twin = events.find(
        e =>
          e.title === slot.task.title &&
          isAt(e, slot.box) &&
          ![...kept, ...plan.dropped].some(p => p.eventId === e.id),
      )
      const made =
        twin ?? (await ask($, server, 'create_event', { ...quiet, ...bodyOf(slot) }))
      const eventId = text((made as Json).id) ?? text((isJson((made as Json).event) ? ((made as Json).event as Json) : {}).id)

      if (eventId !== undefined) {
        kept.push(recordOf(slot, eventId))
      }
    }
  } finally {
    // Kể cả khi dừng giữa chừng: nhớ những gì đã ghi, để lần sau không ghi trùng.
    await repair($, d => settlePush(d, plan, kept))
  }
}

/** Nhớ những gì đã đưa lên, và áp thay đổi từ Google vào timebox (FR-GC-20). */
export const settlePush = (d: Data, plan: PushPlan, kept: Pushed[]): Data => {
  const change = (after: Data, p: Pushed, to: Timebox | undefined): Data =>
    patchTask(after, p.taskId, task => ({
      ...task,
      boxes: (task.boxes ?? [])
        .flatMap(box => (isAt(box, p) ? (to === undefined ? [] : [to]) : [box]))
        .sort((a, b) => a.from - b.from),
    }))
  const moved = plan.moved.reduce((after, { pushed, to }) => {
    const next = change(after, pushed, to)

    // Sang ngày khác bên Google thì việc cũng sang ngày đó.
    return dateKey(to.from) === dateKey(pushed.from)
      ? next
      : patchTask(next, pushed.taskId, task =>
          task.isDone || task.date === null ? task : { ...task, date: dateKey(to.from) },
        )
  }, d)
  const after = plan.dropped.reduce((next, p) => change(next, p, undefined), moved)

  return {
    ...after,
    google: {
      ...after.google,
      pushed: [
        ...kept,
        ...plan.moved.map(({ pushed, to }) => ({ ...pushed, ...to })),
      ],
    },
  }
}

/** Sự kiện không kèm trang riêng thì mở lịch Google đúng ngày của nó. */
export const googleDayUrl = (ms: number): string =>
  `https://calendar.google.com/calendar/r/day/${dateKey(ms).split('-').map(Number).join('/')}`
