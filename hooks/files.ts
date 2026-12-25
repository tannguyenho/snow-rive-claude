// Tệp trên máy: xuất CSV, xuất và nhập dữ liệu, tự sao lưu mỗi ngày.

import type { Data } from '../types'
import { clockTime, dateKey, isDateKey } from './dates'
import { type $, change, load, say, show, tweak } from './io'
import { closeRun, normalize } from './model'

const APP = 'snow-rise'
const VERSION = 1
/** Giữ ngần này bản tự sao lưu gần nhất. */
const KEPT = 7
const DAILY = /^snow-rise-\d{4}-\d{2}-\d{2}\.json$/
/** Tệp nhập lại được: bản xuất, bản tự sao lưu, bản cất trước khi nhập. */
const READABLE = /^(snow-rise-(du-lieu-)?|truoc-khi-nhap-)\d{4}-\d{2}-\d{2}(-\d+)?\.json$/

async function homeOf($: $): Promise<string> {
  const home = (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME'))

  if (home === undefined || home === '') {
    throw new Error('NO_HOME')
  }

  return home.replaceAll('\\', '/')
}

const downloads = (home: string): string => `${home}/Downloads`
const backups = (home: string): string => `${home}/Documents/Snow Rise`

/** Ghi một tệp mới. Trùng tên thì thêm số: không đè tệp đã có của người dùng. */
async function writeNew($: $, folder: string, name: string, content: string): Promise<string> {
  const dot = name.lastIndexOf('.')
  let file = name

  for (let i = 2; await $.fs.exists(`${folder}/${file}`); i += 1) {
    file = `${name.slice(0, dot)}-${i}${name.slice(dot)}`
  }

  await $.fs.write(`${folder}/${file}`, content)

  return file
}

/** Lưu một tệp vào Downloads và báo tên của nó. */
export async function saveFile($: $, name: string, content: string): Promise<void> {
  try {
    const file = await writeNew($, downloads(await homeOf($)), name, content)
    await say($, { text: `Đã lưu vào Downloads: ${file}` })
  } catch {
    await say($, { text: 'Chưa lưu được tệp vào Downloads' })
  }
}

// ---- Xuất và nhập ----------------------------------------------------------

/** Mọi việc, mục tiêu, bản ghi và cài đặt. Không có gì của Google, và timer đang chạy thì chốt lại. */
const dataText = (d: Data, now: number): string => {
  const { google: _google, undo: _undo, ...rest } = closeRun(d, now, true)

  return JSON.stringify({
    app: APP,
    version: VERSION,
    savedAt: `${dateKey(now)} ${clockTime(now)}`,
    data: { ...rest, running: null, rest: null, reminded: {}, waiting: [] },
  })
}

export async function exportData($: $): Promise<void> {
  const now = await $.clock.now()
  await saveFile($, `snow-rise-du-lieu-${dateKey(now)}.json`, dataText(await load($), now))
}

type Json = Record<string, unknown>

const isJson = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string'
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)
const isList = (value: unknown, isGood: (item: Json) => boolean): boolean =>
  Array.isArray(value) && value.every(item => isJson(item) && isGood(item))
const isSpan = (item: Json): boolean => isNumber(item.from) && isNumber(item.to)
const orNone = (value: unknown, isGood: (value: unknown) => boolean): boolean =>
  value === undefined || isGood(value)

const isTask = (t: Json): boolean =>
  isText(t.id) &&
  isText(t.title) &&
  isNumber(t.planMinutes) &&
  isText(t.channelId) &&
  isNumber(t.createdAt) &&
  typeof t.isDone === 'boolean' &&
  (t.date === null || isDateKey(t.date)) &&
  orNone(t.note, isText) &&
  orNone(t.boxes, x => isList(x, isSpan)) &&
  orNone(t.subtasks, x => isList(x, s => isText(s.id) && isText(s.title))) &&
  orNone(t.due, x => isJson(x) && isDateKey(x.date)) &&
  orNone(t.series, x => isJson(x) && isText(x.id) && isDateKey(x.date)) &&
  orNone(t.history, x => isList(x, h => isNumber(h.at) && isText(h.what)))

/** Đọc một tệp đã xuất. Sai chỗ nào thì bỏ cả tệp: nhận một nửa là mất việc mà không ai biết. */
export const readData = (text: string): Partial<Data> | undefined => {
  let file: unknown

  try {
    file = JSON.parse(text)
  } catch {
    return undefined
  }

  const d = isJson(file) && file.app === APP && isJson(file.data) ? file.data : undefined

  return d !== undefined &&
    isNumber(d.nextId) &&
    isList(d.tasks, isTask) &&
    isList(
      d.logs,
      l => isText(l.taskId) && isText(l.title) && isNumber(l.startedAt) && isNumber(l.endedAt),
    ) &&
    isList(
      d.goals ?? [],
      g => isText(g.id) && isText(g.title) && isDateKey(g.week) && typeof g.isDone === 'boolean',
    ) &&
    isList(d.channels, c => isText(c.id) && isText(c.name) && isNumber(c.color)) &&
    (d.channels as unknown[]).length > 0 &&
    isList(d.series ?? [], x => isText(x.id) && isJson(x.rule) && isJson(x.template)) &&
    isList(d.trash ?? [], x => isNumber(x.at) && isJson(x.task) && isTask(x.task)) &&
    isList(d.memory ?? [], m => isText(m.id) && isText(m.text)) &&
    isList(
      d.jobs ?? [],
      j => isText(j.id) && isText(j.name) && isText(j.prompt) && isNumber(j.at) && Array.isArray(j.days),
    ) &&
    orNone(d.hours, x => isJson(x) && isNumber(x.workStart) && isNumber(x.shutdown)) &&
    orNone(d.workdays, x => Array.isArray(x) && x.every(isNumber))
    ? (d as Partial<Data>)
    : undefined
}

/** Các tệp nhập lại được, mới nhất trước: ở Downloads và ở thư mục tự sao lưu. */
export async function findBackups($: $): Promise<{ name: string; path: string }[]> {
  const found: { name: string; path: string; at: number }[] = []

  try {
    const home = await homeOf($)

    for (const folder of [downloads(home), backups(home)]) {
      try {
        for (const file of await $.fs.list(folder)) {
          if (file.kind === 'file' && READABLE.test(file.name)) {
            found.push({ name: file.name, path: `${folder}/${file.name}`, at: file.mtimeMs })
          }
        }
      } catch {
        // Chưa có thư mục này.
      }
    }
  } catch {
    return []
  }

  return found
    .sort((a, b) => b.at - a.at || b.name.localeCompare(a.name))
    .slice(0, 12)
    .map(({ name, path }) => ({ name, path }))
}

/**
 * Thay toàn bộ việc, mục tiêu, bản ghi và cài đặt bằng thứ trong tệp (SRS CLD-13). Dữ liệu đang
 * có được cất vào thư mục sao lưu trước; cất không được thì không nhập.
 */
export async function importData($: $, path: string): Promise<void> {
  await show($, { menu: null })
  let text = ''

  try {
    text = await $.fs.read(path)
  } catch {
    // Như tệp hỏng.
  }

  const read = readData(text)

  if (read === undefined) {
    await say($, { text: 'Tệp này không phải dữ liệu Snow Rise' })

    return
  }

  const now = await $.clock.now()

  try {
    await writeNew(
      $,
      backups(await homeOf($)),
      `truoc-khi-nhap-${dateKey(now)}.json`,
      dataText(await load($), now),
    )
  } catch {
    await say($, { text: 'Chưa nhập: không cất được dữ liệu đang có' })

    return
  }

  await change(
    $,
    (d, at) => {
      const next = normalize(read)

      return {
        // Kết nối, phím tắt, cửa sổ là của máy này: giữ nguyên.
        ...closeRun(d, at),
        tasks: next.tasks,
        goals: next.goals,
        logs: next.logs,
        rest: null,
        running: null,
        channels: next.channels,
        series: next.series,
        trash: next.trash,
        nextId: Math.max(d.nextId, next.nextId),
        hours: next.hours,
        dayHours: next.dayHours,
        workdays: next.workdays,
        reminders: next.reminders,
        defaults: next.defaults,
        memory: next.memory,
        rituals: next.rituals,
        // Lịch chạy gửi lời nhắn cho Claude: từ tệp vào thì tắt sẵn, người dùng tự bật.
        jobs: next.jobs.map(job => ({ ...job, isOn: false })),
      }
    },
    { say: 'Đã nhập dữ liệu' },
  )
}

// ---- Tự sao lưu ------------------------------------------------------------

/** Ngày đã thử mà không được: đợi sang ngày mới, không báo mỗi phút. */
let failedOn = ''

/** Mỗi ngày một bản, giữ bảy bản gần nhất. */
export async function backUp($: $): Promise<void> {
  const d = await load($)
  const now = await $.clock.now()
  const today = dateKey(now)

  if (!d.backup.isOn || d.backup.last === today || failedOn === today) {
    return
  }

  try {
    const folder = backups(await homeOf($))
    await $.fs.write(`${folder}/snow-rise-${today}.json`, dataText(d, now))
    await tweak($, before => ({ ...before, backup: { ...before.backup, last: today } }))
    // Chỉ xoá đúng tệp do chỗ này đặt tên.
    const mine = (await $.fs.list(folder))
      .filter(file => file.kind === 'file' && DAILY.test(file.name))
      .map(file => file.name)
      .sort()

    for (const name of mine.slice(0, -KEPT)) {
      await $.fs.remove(`${folder}/${name}`)
    }
  } catch {
    failedOn = today
    await say($, { text: 'Chưa sao lưu được vào Documents' })
  }
}
