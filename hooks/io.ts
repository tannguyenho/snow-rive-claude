// Đọc ghi dữ liệu, trạng thái màn, popup, thông báo, tiếng chuông, và hai cửa sổ riêng.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, Timer } from 'claude-code'

import type {
  Actor,
  Data,
  HotkeyState,
  Job,
  Pip,
  Popup,
  ReminderKind,
  Screen,
  SettingsSection,
  Toast,
  Undo,
  View,
} from '../types'
import { COLOR } from './colors'
import { jobPrompt } from './prompts'
import { MINUTE, dateKey, duration, isDateKey } from './dates'
import { dueJobs, msToPlan, remind, startDay, tasksOn, type Reminder } from './day'
import {
  actualMs,
  addTask,
  autoPick,
  BUCKETS,
  channelOf,
  clampPlan,
  closeAway,
  closeRun,
  closeStale,
  EMPTY,
  normalize,
  parseTitle,
  planOf,
  PRIORITIES,
  record,
  setDone,
  setSubtaskDone,
  startFocus,
  stretchBox,
  undoChange,
  toggleTimer,
} from './model'
import { revertPiece } from './changes'
import { closeWin, makeWin, openWin, retireWin, sendWin } from './win'

export type $ = EngineInterface
export type Change = (d: Data, now: number) => Data

export const PANE = 'snow-rise-today'
const PANE_TITLE = 'Snow Rise'
/** Khoá trong `$.store`: dữ liệu sống qua các phiên. */
const STORE_KEY = 'data'
const PIP_KEY = 'pip'
const LAYOUT_KEY = 'layout'
const TOAST_MS = 6000
const UNDO_STEPS = 20
/** Quá ngần này không có nhịp nào thì coi như máy đã ngủ hay phiên đã tắt. */
const STALE_AFTER = 3 * MINUTE

// Bản sao trong phiên của dữ liệu ở `$.store`: ghi vào đây là vẽ lại pane và hàng.
// Đổi tag khi kiểu Data đổi.
const data = atom({ plugin: 'snow-rise', key: 'data' } as const, EMPTY, { shape: 'data-7' })

const FIRST_VIEW: View = {
  screen: 'today',
  day: null,
  side: 'calendar',
  sideDay: null,
  isNavOpen: null,
  popups: [],
  menu: null,
  month: null,
  field: null,
  span: 'week',
  zoom: 1,
  channels: [],
  driftChannels: [],
  driftPriorities: [],
  closedBuckets: [],
  search: { text: '', when: 'any', channels: [], priorities: [], hidesDone: false },
  stats: {
    unit: 'week',
    from: null,
    to: null,
    hasWeekend: true,
    channels: [],
    priorities: [],
    kind: 'all',
    mode: 'actual',
    color: 'channel',
    hasTable: false,
  },
  hidden: [],
  focusId: null,
  repeat: null,
  isPlain: false,
  mount: 0,
  hotkey: 'off',
  timerHotkey: 'off',
  section: 'hours',
  backups: null,
  isSyncing: false,
  welcome: null,
}

const view = atom({ plugin: 'snow-rise', key: 'view' } as const, FIRST_VIEW, { shape: 'view-10' })

const NO_TOAST: Toast | null = null
const toast = atom({ plugin: 'snow-rise', key: 'toast' } as const, NO_TOAST, { shape: 'toast-2' })

/** Đọc lúc vẽ: chỗ gọi hàm này vẽ lại khi dữ liệu đổi. */
export function readData($: $) {
  return read($, data)
}

export function readView($: $) {
  return read($, view)
}

export function readToast($: $) {
  return read($, toast)
}

export async function show($: $, patch: Partial<View> | ((v: View) => Partial<View>)) {
  let next = FIRST_VIEW
  await update($, view, before => {
    next = { ...before, ...(typeof patch === 'function' ? patch(before) : patch) }

    return next
  })
  await keepLayout($, next)
}

// Hai thanh bên, kiểu xem và mức phóng của lịch, menu Hiện lịch nhớ qua các phiên (FR-HN-01).
const layoutOf = ({ isNavOpen, side, span, zoom, hidden }: View) => ({
  isNavOpen,
  side,
  span,
  zoom,
  hidden,
})

/** Bố cục đã lưu lần cuối; `undefined` là chưa đọc, khi đó chưa ghi. */
let keptLayout: string | undefined

async function keepLayout($: $, v: View) {
  const text = JSON.stringify(layoutOf(v))

  if (keptLayout !== undefined && keptLayout !== text) {
    keptLayout = text
    await $.store.set(LAYOUT_KEY, layoutOf(v))
  }
}

export async function restoreLayout($: $) {
  const saved = (await $.store.get(LAYOUT_KEY)) as Partial<View> | undefined
  const sides: unknown[] = ['today', 'calendar', 'goals', 'drift', 'search', null]
  const spans: unknown[] = ['day', 'three', 'workweek', 'week', 'month']
  const zooms: unknown[] = [1, 2, 3]
  let next = FIRST_VIEW
  await update($, view, before => {
    next = {
      ...before,
      ...(typeof saved?.isNavOpen === 'boolean' ? { isNavOpen: saved.isNavOpen } : {}),
      ...(saved?.side !== undefined && sides.includes(saved.side) ? { side: saved.side } : {}),
      ...(saved?.span !== undefined && spans.includes(saved.span) ? { span: saved.span } : {}),
      ...(saved?.zoom !== undefined && zooms.includes(saved.zoom) ? { zoom: saved.zoom } : {}),
      ...(Array.isArray(saved?.hidden)
        ? { hidden: saved.hidden.filter(x => x === 'snow' || x === 'done') }
        : {}),
    }

    return next
  })
  keptLayout = JSON.stringify(layoutOf(next))
}

/** Chờ bao lâu rồi dựng lại vùng kéo thả, sau mỗi lần lỗi liên tiếp. */
const REVIVE_AFTER = [1_000, 10_000, 60_000]
/** Lỗi cách nhau xa hơn chừng này thì đếm lại từ đầu. */
const CALM = 5 * MINUTE

let faults = { count: 0, at: 0, isWaiting: false }

/**
 * App gỡ vùng kéo thả khi máy bận quá 2 giây: vẽ tạm bằng thẻ thường, rồi dựng vùng mới. Ba lần
 * vẫn lỗi thì để thẻ thường tới khi sang màn khác.
 */
export async function revive($: $) {
  if (faults.isWaiting) {
    return
  }

  const now = await $.clock.now()
  const count = now - faults.at > CALM ? 0 : faults.count
  const wait = REVIVE_AFTER[count]

  faults = { count: count + 1, at: now, isWaiting: wait !== undefined }
  await show($, { isPlain: true })

  if (wait !== undefined) {
    $.clock.after(wait, () => {
      faults = { ...faults, isWaiting: false }
      void show($, v => ({ isPlain: false, mount: v.mount + 1 }))
    })
  }
}

/** Sang màn khác: về hôm nay, đóng popup và dropdown. */
export async function go($: $, screen: Screen, day: string | null = null) {
  await flush()

  // Đã thôi dựng lại vùng kéo thả thì màn mới là dịp thử lần nữa.
  if (!faults.isWaiting) {
    await show($, v => (v.isPlain ? { isPlain: false, mount: v.mount + 1 } : {}))
  }

  await show($, {
    screen,
    day,
    sideDay: null,
    popups: [],
    menu: null,
    month: null,
    field: null,
    repeat: null,
    focusId: null,
  })
}

export function openPane($: $, isFull = false) {
  return $.ui.open({
    id: PANE,
    title: PANE_TITLE,
    backgroundColor: COLOR.main,
    ...(isFull ? { placement: 'full' as const } : {}),
  })
}

/** Mở thẳng một mục của Cài đặt. */
export async function goSettings($: $, section: SettingsSection) {
  await go($, 'settings')
  await show($, { section })
}

/** Mở hay đóng một dropdown. */
export function toggleMenu($: $, key: string) {
  return show($, v => ({ menu: v.menu === key ? null : key, month: null }))
}

// ---- Popup -----------------------------------------------------------------

const CLOSED = { menu: null, month: null, field: null, repeat: null } as const

/** Chữ đang gõ ở ô tiêu đề của popup thêm việc, thêm mục tiêu, và lời nhắn của lịch chạy. */
export const typed = { text: '', more: '' }

/** Popup soạn dở khi bấm ra ngoài, để lần mở sau còn chữ. */
let kept: Popup | null = null

const isAdding = (popup: Popup) => popup.kind === 'add-task' || popup.kind === 'add-goal'

/** Trả lại chữ gõ dở cho popup cùng loại sắp mở. */
function resume(popup: Popup): Popup {
  typed.text = ''
  typed.more = ''

  if (kept === null || kept.kind !== popup.kind) {
    return popup
  }

  if (kept.kind === 'job') {
    const isSame = popup.kind === 'job' && popup.job.id === kept.job.id
    const next = isSame ? kept : popup
    kept = null

    return next
  }

  const text = 'text' in kept ? (kept.text ?? '') : ''
  typed.text = text
  kept = null

  return { ...popup, text } as Popup
}

export async function openPopup($: $, popup: Popup) {
  await flush()
  fields.clear()
  await show($, { popups: [resume(popup)], ...CLOSED })
}

/** Mở popup chồng lên popup đang mở; đóng nó thì quay lại (FR-MT-23). */
export async function pushPopup($: $, popup: Popup) {
  await flush()
  const next = resume(popup)
  await show($, v => ({ popups: [...v.popups, next], ...CLOSED }))
}

export async function closePopup($: $) {
  await flush()
  await show($, v => ({ popups: v.popups.slice(0, -1), ...CLOSED }))
  fields.clear()
}

/**
 * Bấm ra ngoài: như Esc ở ADR-0005, đóng cả chuỗi, riêng popup thêm nằm chồng thì chỉ đóng nó.
 * Chữ gõ dở được giữ cho lần mở sau.
 */
export async function leavePopup($: $, popup: Popup) {
  if (typed.text.trim() !== '' || typed.more.trim() !== '') {
    kept =
      popup.kind === 'job'
        ? {
            kind: 'job',
            job: {
              ...popup.job,
              name: typed.text === '' ? popup.job.name : typed.text,
              prompt: typed.more === '' ? popup.job.prompt : typed.more,
            },
          }
        : isAdding(popup)
          ? ({ ...popup, text: typed.text } as Popup)
          : null
  }

  await flush()
  await show($, v => ({ popups: isAdding(popup) ? v.popups.slice(0, -1) : [], ...CLOSED }))
  fields.clear()
}

/** Sửa popup đang mở, và đóng dropdown của nó. */
export function patchPopup($: $, fn: (popup: Popup) => Popup, isMenuKept = false) {
  return show($, v => {
    const top = v.popups.at(-1)

    return {
      popups: top === undefined ? v.popups : [...v.popups.slice(0, -1), fn(top)],
      ...(isMenuKept ? {} : { menu: null, month: null }),
    }
  })
}

// ---- Ô chữ tự lưu ----------------------------------------------------------
// Ô nhập giữ chữ đang gõ chừng nào `value` vẽ ra không đổi. Nên ô luôn vẽ lại chữ lúc
// mở popup, chữ mới nằm ở nháp, và nháp được ghi một giây sau lần gõ cuối.

type Draft = { text: string; save: (text: string) => Promise<unknown>; timer: Timer }

const drafts = new Map<string, Draft>()
const fields = new Map<string, { shown: string; saved: string; round: number }>()

/** `key` và `value` của một ô: đổi `key` khi chữ bị nơi khác sửa, để ô vẽ lại. */
export const fieldOf = (id: string, current: string): { key: string; value: string } => {
  const field = fields.get(id)
  const isStale = field !== undefined && field.saved !== current && !drafts.has(id)
  const next =
    field === undefined || isStale
      ? { shown: current, saved: current, round: (field?.round ?? -1) + 1 }
      : field
  fields.set(id, next)

  return { key: next.round === 0 ? id : `${id}~${next.round}`, value: next.shown }
}

export function draft(
  $: $,
  id: string,
  text: string,
  clean: (text: string) => string,
  save: (text: string) => Promise<unknown>,
) {
  drafts.get(id)?.timer.cancel()
  drafts.set(id, {
    text,
    save: async raw => {
      const field = fields.get(id)

      if (field !== undefined && clean(raw) !== '') {
        field.saved = clean(raw)
      }

      await save(raw)
    },
    timer: $.clock.after(1000, () => void flush(id)),
  })
}

/** Ghi nháp còn chờ: của một ô, hay của mọi ô. */
export async function flush(id?: string) {
  const waiting = [...drafts].filter(([key]) => id === undefined || key === id)

  for (const [key, item] of waiting) {
    item.timer.cancel()
    drafts.delete(key)
    await item.save(item.text)
  }
}

/** Mở một ô để sửa: chữ mới nhất, và con trỏ ở trong ô. */
export async function editField($: $, id: string) {
  await flush()
  fields.delete(id)
  await show($, { menu: `edit-${id}`, month: null, field: null })
  await focusOn($, id)
}

/** Sửa xong: ghi nháp rồi về chữ thường. */
export async function closeField($: $, id: string) {
  await flush(id)
  fields.delete(id)
  await show($, v => (v.menu === `edit-${id}` ? { menu: null } : {}))
}

/** Bỏ chữ đang gõ, về chữ cũ. */
export const dropDraft = (id: string): void => {
  drafts.get(id)?.timer.cancel()
  drafts.delete(id)
}

export async function focusOn($: $, key: string) {
  try {
    await $.ui.focus({ requestId: PANE, key })
  } catch {
    // Không đặt được con trỏ thì người dùng tự bấm vào ô.
  }
}

// ---- Thông báo trong pane --------------------------------------------------

let toastRound = 0
let toastTimer: Timer | undefined

export async function say($: $, message: Omit<Toast, 'round'>) {
  toastRound += 1
  const round = toastRound
  toastTimer?.cancel()
  await update($, toast, () => ({ ...message, round }))
  toastTimer = $.clock.after(TOAST_MS, () => void hush($, round))
}

export async function hush($: $, round?: number) {
  await update($, toast, now => (round === undefined || now?.round === round ? null : now))
}

// ---- Dữ liệu ---------------------------------------------------------------

export async function load($: $): Promise<Data> {
  return normalize(await $.store.get(STORE_KEY))
}

type Act = {
  by: Actor
  /** Vào chồng Hoàn tác, với nhãn này. */
  undo?: { label: string; isTime?: boolean }
}

const SYSTEM: Act = { by: 'system' }

// Bước gần nhất nằm trong dữ liệu, sống qua các phiên; các bước cũ hơn chỉ ở bộ nhớ.
let older: Undo[] = []
// Lần ghi đầu của Claude sau mỗi prompt mở một bước Hoàn tác mới.
let isNewTurn = true

export const beginTurn = (): void => {
  isNewTurn = true
}

const settle = (before: Data, after: Data, { by, undo }: Act): Data => {
  if (undo === undefined) {
    if (after.undo === null) {
      older = []
    }

    return after
  }

  if (by === 'agent' && !isNewTurn && before.undo?.by === 'agent') {
    return {
      ...after,
      undo: {
        ...before.undo,
        count: before.undo.count + 1,
        nextId: after.nextId,
        ...(undo.isTime === true ? { isTime: true } : {}),
      },
    }
  }

  isNewTurn = isNewTurn && by !== 'agent'

  if (before.undo !== null) {
    older = [before.undo, ...older].slice(0, UNDO_STEPS - 1)
  }

  return {
    ...after,
    undo: {
      before: planOf(before),
      by,
      label: undo.label,
      count: 1,
      nextId: after.nextId,
      ...(undo.isTime === true ? { isTime: true } : {}),
    },
  }
}

async function writeNow($: $, fn: Change, act: Act): Promise<Data> {
  const now = await $.clock.now()
  const before = await load($)
  const changed = fn(before, now)
  const after =
    changed === before ? before : settle(before, record(before, changed, now, act.by), act)

  if (after !== before) {
    await $.store.set(STORE_KEY, after)
  }

  await update($, data, () => after)
  armBell($, after, now)
  await sendPip($, after)
  await sendQuick($, after)

  // Tự hiện chỉ cho lần chạy này: phiên sau không tự mở lại.
  if (after.focus.showsPip && before.running === null && after.running !== null) {
    void openPip($, false)
  }

  return after
}

// Nhịp mỗi phút, nút bấm, hai cửa sổ và Claude có thể ghi cùng lúc. Mỗi lần ghi là đọc
// rồi ghi lại cả khối, nên phải xếp hàng, không thì lần sau đè mất lần trước.
let line: Promise<unknown> = Promise.resolve()

function write($: $, fn: Change, act: Act): Promise<Data> {
  const next = line.then(() => writeNow($, fn, act))
  line = next.catch(() => undefined)

  return next
}

type Note = {
  /** Câu báo kèm nút Hoàn tác; không trả gì thì không báo. */
  say?: string | ((before: Data, after: Data) => string | undefined)
  /** Thay đổi sửa bản ghi thời gian. */
  isTime?: boolean
}

/** Người dùng sửa: ghi, hoàn tác được, và báo nếu thay đổi khó thấy. */
export async function change($: $, fn: Change, note: Note = {}): Promise<Data> {
  let text: string | undefined
  const d = await write(
    $,
    (before, now) => {
      const after = fn(before, now)

      if (after !== before) {
        text = typeof note.say === 'function' ? note.say(before, after) : note.say
      }

      return after
    },
    { by: 'user', undo: { label: '', ...(note.isTime === true ? { isTime: true } : {}) } },
  )

  if (text !== undefined) {
    await say($, { text, canUndo: true })
  }

  return d
}

/** Bấm giờ và cài đặt: ghi, không vào chồng Hoàn tác. */
export function tweak($: $, fn: Change): Promise<Data> {
  return write($, fn, { by: 'user' })
}

/** Claude ghi: cả lượt là một bước Hoàn tác. */
export function agentChange($: $, fn: Change, isTime = false): Promise<Data> {
  return write($, fn, {
    by: 'agent',
    undo: { label: '', ...(isTime ? { isTime: true } : {}) },
  })
}

export async function undoLast($: $): Promise<void> {
  await flush()
  await write(
    $,
    (d, now) => {
      if (d.undo === null) {
        return d
      }

      const [next = null, ...rest] = older
      older = rest

      return { ...undoChange(d, now), undo: next }
    },
    { by: 'user' },
  )
  await hush($)
}

/** Trả một thứ Claude vừa đổi về như trước; hết thay đổi thì bỏ luôn bước Hoàn tác. */
export async function undoPiece($: $, key: string): Promise<void> {
  const after = await write($, (d, now) => revertPiece(d, now, key), { by: 'user' })

  if (after.undo === null) {
    await closePopup($)
  }
}

// ---- Nhịp mỗi phút ---------------------------------------------------------

let lastTick = 0

/** Đầu ngày mới, timer còn sống, lời nhắc tới giờ; và vẽ lại để số phút nhảy. */
export async function tick($: $): Promise<Data> {
  let due: Reminder[] = []
  let jobs: Job[] = []
  const d = await write(
    $,
    (before, now) => {
      // Lời nhắc lỡ vì máy ngủ hay Claude Code tắt thì thôi, không nhắc bù.
      const from = lastTick === 0 ? now : Math.max(lastTick, now - 2 * MINUTE)
      lastTick = now
      const run = before.running
      // Máy vừa ngủ dậy: timer dừng từ lúc còn thấy người dùng.
      const alive =
        run === null
          ? before
          : now - run.seenAt > STALE_AFTER
            ? closeStale(before)
            : stretchBox({ ...before, running: { ...run, seenAt: now } }, now)
      const { d: reminded, list } = remind(startDay(alive, now), from, now)
      const { d: after, list: ready } = dueJobs(reminded, from, now)
      due = list
      jobs = ready

      return after
    },
    SYSTEM,
  )

  for (const reminder of due) {
    await announce($, reminder)
  }

  for (const job of jobs) {
    void sendJob($, job)
  }

  return d
}

/** Lần đầu của phiên: đóng timer treo rồi chạy một nhịp. */
export function repair($: $, fn: Change): Promise<Data> {
  return write($, fn, SYSTEM)
}

/** Thông báo mở gì: "task:12", "event:0-abc", hay tên một nghi thức. */
/** Lịch chạy nổ lúc không ai nhìn, nên gửi không được thì phải để lại dòng báo. */
async function sendJob($: $, job: Job) {
  try {
    await $.prompt.submit({ text: jobPrompt(job.name, job.prompt) })
  } catch {
    await say($, { text: `Lịch chạy "${job.name}" chưa gửi được` })
  }
}

const targetOf = ({ kind, id }: Reminder): string => (id === undefined ? kind : `${kind}:${id}`)

const RITUAL_SCREENS: Partial<Record<ReminderKind, Screen>> = {
  dayStart: 'plan-day',
  dayEnd: 'close-day',
  weekEnd: 'review-week',
}

/** Bấm vào thông báo: mở đúng việc, sự kiện hay nghi thức mà nó nhắc. */
export async function openTarget($: $, target: string) {
  const at = target.indexOf(':')
  const kind = (at < 0 ? target : target.slice(0, at)) as ReminderKind
  const id = at < 0 ? '' : target.slice(at + 1)
  const screen = RITUAL_SCREENS[kind]
  await openPane($)

  if (screen !== undefined) {
    await go($, screen)
  } else if (kind === 'task' || kind === 'event') {
    await go($, 'today')
    await openPopup($, { kind, id })
  }
}

async function announce($: $, reminder: Reminder) {
  const { kind, title, text, id } = reminder
  const target = targetOf(reminder)
  await say($, {
    text: title,
    detail: text,
    target,
    ...(kind === 'task' && id !== undefined ? { startId: id } : {}),
  })

  // Thông báo của khay bấm vào được; của Claude Code thì chỉ để đọc.
  if (hasTrayIcon && quick.child !== undefined) {
    await sendWin($, quick, { notify: { title, text, target } })

    return
  }

  try {
    await $.ui.notify(text, { title })
  } catch {
    // Không có kênh thông báo thì còn dòng báo trong pane.
  }
}

// ---- Chuông ----------------------------------------------------------------

let bell: { key: string; at: number; timer: Timer } | undefined

/** Hẹn chuông lúc Thực tế chạm Kế hoạch, hay lúc hết giờ nghỉ. */
function armBell($: $, d: Data, now: number) {
  const left = msToPlan(d, now)
  const next =
    d.running !== null && left !== undefined
      ? { key: `run-${d.running.taskId}`, at: now + left }
      : d.rest !== null && d.rest.until > now
        ? { key: `rest-${d.rest.until}`, at: d.rest.until }
        : undefined
  const old = bell
  // Nhịp mỗi phút có thể tới đúng lúc chuông tới hạn, trước cả chuông.
  const isDue =
    old !== undefined &&
    old.at <= now &&
    old.key === (d.running !== null ? `run-${d.running.taskId}` : `rest-${d.rest?.until ?? 0}`)
  old?.timer.cancel()
  bell = undefined

  if (isDue) {
    void ring($, d)
  } else if (next !== undefined && d.hasBell) {
    bell = { ...next, timer: $.clock.after(next.at - now, () => void ringNow($)) }
  }
}

async function ringNow($: $) {
  bell = undefined
  await ring($, await load($))
}

export async function ring($: $, d: Data) {
  if (!d.hasBell) {
    return
  }

  // Cửa sổ thêm việc đang chạy thì nó phát: chắc có tiếng trên Windows.
  if (quick.child !== undefined) {
    await sendWin($, quick, { play: `${$.plugin.root}/sounds/bell.wav` })

    return
  }

  try {
    await $.audio.play({ asset: 'sounds/bell.wav' })
  } catch {
    // Không phát được thì im.
  }
}

// ---- Cửa sổ PiP ------------------------------------------------------------

export const PIP_FAILED = 'Không mở được cửa sổ PiP. Cửa sổ này chỉ chạy trên Windows.'

const pip = makeWin('pip/pip.ps1')

async function loadPip($: $): Promise<Pip> {
  const saved = (await $.store.get(PIP_KEY)) as Partial<Pip> | undefined

  return { ...saved, isOpen: saved?.isOpen === true }
}

async function savePip($: $, patch: Partial<Pip>): Promise<void> {
  await $.store.set(PIP_KEY, { ...(await loadPip($)), ...patch })
}

/** Dòng PiP đang giữ: việc, hay subtask của nó, chạy lần cuối. */
type Row = { taskId: string; subtaskId?: string }

let pipRow: Row | undefined

/** "5" là việc 5, "5:2" là subtask 2 của việc 5. */
const rowOf = (id: string): Row => {
  const [taskId = '', subtaskId] = id.split(':')

  return subtaskId === undefined ? { taskId } : { taskId, subtaskId }
}

/** Subtask chưa xong từ dòng đó trở xuống; hết thì về việc của nó (tap-trung.md 3.5). */
const openRow = (d: Data, row: Row): Row | undefined => {
  const task = d.tasks.find(t => t.id === row.taskId)

  if (task === undefined || task.isDone || task.date === null) {
    return undefined
  }

  const list = task.subtasks ?? []
  const at = list.findIndex(s => s.id === row.subtaskId)
  const next = at < 0 ? undefined : list.slice(at).find(s => !s.isDone)

  return next === undefined ? { taskId: task.id } : { taskId: task.id, subtaskId: next.id }
}

/** Thứ PiP hiện: dòng đang chạy, giờ nghỉ, dòng vừa dừng, không thì việc kế tiếp. */
export const glance = (d: Data, now: number, last?: Row) => {
  const today = dateKey(now)
  const { open, done } = tasksOn(d, today, today)

  if (d.running === null && d.rest !== null) {
    return { state: 'rest', row: d.rest.taskId, title: `Nghỉ ${d.focus.restMinutes} phút`, until: d.rest.until }
  }

  const row =
    d.running ??
    (last === undefined ? undefined : openRow(d, last)) ??
    (open[0] === undefined ? undefined : { taskId: open[0].id })
  const task = d.tasks.find(t => t.id === row?.taskId)

  if (row === undefined || task === undefined) {
    const title = done.length > 0 ? '🎉 Hoàn thành mọi công việc' : 'Chưa có việc nào'

    return { state: 'empty', row: '', title }
  }

  const subtask = task.subtasks?.find(s => s.id === row.subtaskId)
  const { planMinutes = 0 } = subtask ?? task

  return {
    state: d.running === null ? 'next' : 'focus',
    row: subtask === undefined ? task.id : `${task.id}:${subtask.id}`,
    title: (subtask ?? task).title,
    ...(d.running === null ? {} : { startedAt: d.running.startedAt }),
    loggedMs: actualMs({ ...d, running: null }, task.id, now, subtask?.id),
    planMinutes,
    plan: planMinutes === 0 ? '--:--' : duration(planMinutes),
  }
}

async function sendPip($: $, d: Data): Promise<void> {
  if (d.running !== null) {
    pipRow = d.running
  }

  if (pip.child === undefined) {
    return
  }

  const { x, y } = await loadPip($)
  await sendWin($, pip, { ...glance(d, await $.clock.now(), pipRow), x, y })
}

export async function closePip($: $): Promise<void> {
  await savePip($, { isOpen: false })
  await closeWin($, pip)
}

/** Một lệnh từ cửa sổ PiP: người dùng vừa bấm nút hoặc kéo nó đi. */
async function runPipLine($: $, text: string): Promise<void> {
  const [verb, first = '', second = ''] = text.split(' ')

  const { taskId, subtaskId } = rowOf(first)

  if (verb === 'start') {
    await tweak($, (d, now) => startFocus(d, now, taskId, subtaskId))
  } else if (verb === 'stop') {
    await tweak($, (d, now) => closeRun(d, now))
  } else if (verb === 'done') {
    await change($, (d, now) =>
      subtaskId === undefined
        ? setDone(d, now, taskId, true)
        : setSubtaskDone(d, now, taskId, subtaskId, true),
    )
  } else if (verb === 'open') {
    await go($, 'focus')
    await show($, { focusId: taskId === '' ? null : taskId })
  } else if (verb === 'settings') {
    await goSettings($, 'focus')
  } else if (verb === 'move' && Number.isFinite(Number(first)) && Number.isFinite(Number(second))) {
    await savePip($, { x: Number(first), y: Number(second) })
  } else if (verb === 'close') {
    await closePip($)
  }
}

/** Mở PiP; `false` khi máy không mở được (không phải Windows). */
export async function openPip($: $, isKept = true): Promise<boolean> {
  const wasOpen = pip.child !== undefined

  if (!(await openWin($, pip, text => runPipLine($, text)))) {
    return false
  }

  if (!wasOpen) {
    if (isKept) {
      await savePip($, { isOpen: true })
    }

    await sendPip($, await load($))
  }

  return true
}

export async function togglePip($: $): Promise<string> {
  if (pip.child !== undefined) {
    await closePip($)

    return 'Đã đóng cửa sổ PiP.'
  }

  return (await openPip($)) ? 'Đã mở cửa sổ PiP.' : PIP_FAILED
}

/** Lần trước để PiP mở thì phiên này mở lại, đúng chỗ cũ. */
export async function restorePip($: $): Promise<void> {
  if ((await loadPip($)).isOpen) {
    void openPip($)
  }
}

// ---- Cửa sổ thêm việc nhanh ------------------------------------------------
// Chạy ngầm để nghe phím tắt toàn máy; bấm phím thì hiện bảng thêm việc.

const quick = makeWin('quick/quick.ps1')
/** Biểu tượng khay chỉ có ở một phiên: phiên mở trước. */
let hasTrayIcon = false

async function sendQuick($: $, d: Data): Promise<void> {
  if (quick.child === undefined) {
    return
  }

  const auto = autoPick(d, '')
  await sendWin(
    $,
    quick,
    {
      keys: d.quickAdd.isOn ? d.quickAdd.keys : '',
      timerKeys: d.timerKey.isOn ? d.timerKey.keys : '',
      isTop: d.defaults.isTop,
      tray: d.hasTray,
      place: d.quickAdd.place,
      today: dateKey(await $.clock.now()),
      channelId: auto.channelId,
      channels: d.channels.map(c => ({ id: c.id, name: c.name, color: channelOf(d, c.id).color })),
      goals: d.goals.filter(g => !g.isDone).map(g => ({ id: g.id, title: g.title })),
    },
    false,
  )
}

/** Việc gõ ở cửa sổ thêm việc: chỉ nhận thứ đúng dạng. */
const readQuick = (raw: unknown, d: Data, today: string) => {
  const input = raw as Record<string, unknown> | null
  const parsed = parseTitle(typeof input?.title === 'string' ? input.title : '')

  if (input === null || parsed.title === '') {
    return undefined
  }

  const bucket = BUCKETS.find(b => b.id === input.bucket)?.id
  const priority = PRIORITIES.find(p => p.id === input.priority)?.id
  const planMinutes =
    typeof input.planMinutes === 'number' && input.planMinutes > 0
      ? clampPlan(input.planMinutes)
      : parsed.planMinutes

  return {
    place:
      bucket === undefined
        ? { date: isDateKey(input.date) && input.date >= today ? input.date : today }
        : { bucket },
    task: {
      title: parsed.title,
      ...(planMinutes === undefined ? {} : { planMinutes }),
      ...(d.channels.some(c => c.id === input.channelId)
        ? { channelId: String(input.channelId) }
        : {}),
      ...(d.goals.some(g => g.id === input.goalId) ? { goalId: String(input.goalId) } : {}),
      ...(priority === undefined ? {} : { priority }),
      ...(typeof input.isTop === 'boolean' ? { isTop: input.isTop } : {}),
    },
  }
}

async function runQuickLine($: $, text: string): Promise<void> {
  const [verb = ''] = text.split(' ')

  if (verb === 'on' || verb === 'taken') {
    await show($, { hotkey: verb })
  } else if (verb === 'timer-on' || verb === 'timer-taken') {
    await show($, { timerHotkey: verb === 'timer-on' ? 'on' : 'taken' })
  } else if (verb === 'timer') {
    await tweak($, (d, now) => toggleTimer(d, now, pipRow))
  } else if (verb === 'tray') {
    hasTrayIcon = text === 'tray on'
  } else if (verb === 'open') {
    await openPane($)
    await go($, 'today')
  } else if (verb === 'notified') {
    await openTarget($, text.slice(9))
  } else if (verb === 'away') {
    // Khoá màn hình hay máy ngủ: timer dừng ở lúc rời máy, không báo gì (FR-TT-18).
    const at = Number(text.slice(5))

    if (Number.isFinite(at)) {
      await repair($, (d, now) => closeAway(d, Math.min(now, at)))
    }
  } else if (verb === 'add') {
    let raw: unknown = null

    try {
      raw = JSON.parse(text.slice(4))
    } catch {
      return
    }

    await change(
      $,
      (d, now) => {
        const input = readQuick(raw, d, dateKey(now))

        return input === undefined ? d : addTask(d, now, input.task, input.place)
      },
      {
        say: (before, after) =>
          `Đã thêm: ${after.tasks.find(t => t.id === String(before.nextId))?.title ?? ''}`,
      },
    )
  }
}

/** Bật, tắt tiến trình nền, hay đổi phím và khay, theo cài đặt. */
export async function syncQuick($: $): Promise<HotkeyState> {
  const d = await load($)

  if (!d.quickAdd.isOn && !d.timerKey.isOn && !d.hasTray) {
    hasTrayIcon = false
    await retireWin($, quick, { quit: true })
    await show($, { hotkey: 'off', timerHotkey: 'off' })

    return 'off'
  }

  if (!(await openWin($, quick, text => runQuickLine($, text)))) {
    await show($, { hotkey: 'failed', timerHotkey: 'failed' })

    return 'failed'
  }

  if (!d.quickAdd.isOn || !d.timerKey.isOn) {
    await show($, {
      ...(d.quickAdd.isOn ? {} : { hotkey: 'off' }),
      ...(d.timerKey.isOn ? {} : { timerHotkey: 'off' }),
    })
  }

  await sendQuick($, d)

  return 'on'
}

/** Hiện cửa sổ thêm việc như vừa bấm phím tắt. */
export async function showQuick($: $): Promise<boolean> {
  if (quick.child === undefined) {
    return false
  }

  await sendWin($, quick, { show: true })

  return true
}
