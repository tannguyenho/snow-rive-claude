import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { normalize } from '../hooks/model'
import { remind } from '../hooks/day'
import {
  MINUTE,
  at,
  call,
  engine,
  start,
  titles,
  until,
  wide,
  windows,
  type Engine,
  type Snapshot,
  type Ui,
} from './kit'

/** Người dùng gõ lệnh ở ô nhập. */
const TYPED = {
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 80 },
} as const

const open = async ($: Engine, section: string): Promise<Ui> => {
  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-settings' })
  await ui.press({ key: `set-${section}` })

  return ui
}

const has = async (ui: Ui, key: string): Promise<boolean> => (await ui.find({ key })) !== undefined
const says = async (ui: Ui, text: RegExp): Promise<boolean> =>
  (await ui.find({ type: 'Text', text })) !== undefined

test('Cài đặt: chín mục, mỗi lần mở một mục, và nhớ mục khi quay lại', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-settings' })
  expect(await has(ui, 'hours-start')).toBe(true)

  for (const [section, key] of [
    ['new', 'new-plan'],
    ['google', 'google-connect'],
    ['channels', 'channel-new-2'],
    ['focus', 'focus-screen'],
    ['reminders', 'remind-dayStart'],
    ['keys', 'hotkey-toggle'],
    ['claude', 'job-new'],
    ['data', 'data-export'],
  ] as const) {
    await ui.press({ key: `set-${section}` })
    expect([section, await has(ui, key), await has(ui, 'hours-start')]).toEqual([section, true, false])
  }

  await ui.press({ key: 'go-today' })
  await ui.press({ key: 'go-settings' })
  expect(await has(ui, 'data-export')).toBe(true)
  await ui.unmount()
})

test('Thông báo: tắt thì ô giữ giá trị mà không bấm được; chọn được thứ của Nhắc cuối tuần', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  const ui = await open($, 'reminders')

  await ui.press({ key: 'remind-task-before' })
  await ui.press({ key: 'remind-task-before-30' })
  await ui.press({ key: 'remind-task' })
  expect([await has(ui, 'remind-task-before'), await says(ui, /^Trước 30 phút$/)]).toEqual([false, true])
  await ui.press({ key: 'remind-task' })
  expect(await has(ui, 'remind-task-before')).toBe(true)

  // Sự kiện Google là dòng riêng, có cả khi chưa kết nối lịch.
  await ui.press({ key: 'remind-event-before' })
  await ui.press({ key: 'remind-event-before-0' })
  expect(await says(ui, /^Đúng giờ$/)).toBe(true)

  await ui.press({ key: 'remind-weekEnd-day' })
  await ui.press({ key: 'remind-weekEnd-day-5' })
  await ui.press({ key: 'remind-weekEnd-at' })
  await ui.press({ key: 'remind-weekEnd-at-1005' })
  expect([await says(ui, /^Thứ Sáu$/), await says(ui, /^16:45$/)]).toEqual([true, true])
  await ui.unmount()
})

test('nhắc việc và nhắc sự kiện là hai công tắc riêng; dữ liệu cũ thì sự kiện theo nhắc việc', () => {
  const google = {
    isOn: true,
    calendars: [{ id: 'c', name: 'Lịch', color: '#fff', isOn: true }],
    events: [{ id: 'e', calendarId: 'c', title: 'Họp', from: at(24, 10), to: at(24, 11) }],
    syncedAt: 1,
    isPushing: false,
    pushed: [],
  }
  const task = {
    id: '1',
    title: 'Viết',
    planMinutes: 30,
    channelId: 'work',
    date: '2026-12-24',
    isDone: false,
    createdAt: 1,
    boxes: [{ from: at(24, 10), to: at(24, 10, 30) }],
  }
  const base = { tasks: [task], logs: [], nextId: 5, google }
  const kinds = (reminders: object, minute: number): string[] =>
    remind(normalize({ ...base, reminders }), at(24, 9, minute - 1), at(24, 9, minute)).list.map(r => r.kind)

  // Bản 0.7 chỉ có một dòng cho cả hai.
  expect(kinds({ task: { isOn: true, before: 30 } }, 30)).toEqual(['task', 'event'])
  expect(kinds({ task: { isOn: false, before: 30 } }, 30)).toEqual([])
  expect(kinds({ task: { isOn: false, before: 15 }, event: { isOn: true, before: 15 } }, 45)).toEqual(['event'])
  expect(kinds({ task: { isOn: true, before: 15 }, event: { isOn: true, before: 5 } }, 45)).toEqual(['task'])
})

test('Việc mới: Kế hoạch và chỗ đứng mặc định; Claude thêm nhiều việc thì vẫn đúng thứ tự', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Việc cũ', planMinutes: 20 })
  const ui = await open($, 'new')
  await ui.press({ key: 'new-plan' })
  await ui.press({ key: 'new-plan-45' })
  await ui.press({ key: 'new-order-top' })

  await $.command.run({ command: 'viec', args: 'Việc gõ tay', ...TYPED })
  await call($, 'add_task', { title: 'Claude một' })
  await call($, 'add_task', { title: 'Claude hai' })
  expect(await titles($)).toEqual(['Việc gõ tay', 'Việc cũ', 'Claude một', 'Claude hai'])
  expect((await call<Snapshot>($, 'today')).tasks.map(t => t.planMinutes)).toEqual([45, 20, 45, 45])

  // Trong popup vẫn chọn lại được cho riêng một việc.
  await ui.press({ key: 'add' })
  await ui.press({ key: 'add-order' })
  await ui.press({ key: 'add-order-end' })
  await ui.input({ key: 'add-title', text: 'Xuống cuối' })
  expect((await titles($)).at(-1)).toBe('Xuống cuối')
  await ui.unmount()
})

test('Tập trung: ▶ không đổi màn, giờ nghỉ 10 phút, PiP tự hiện khi timer chạy', async ($, on) => {
  engine(on, at(24, 9))
  const { pip } = windows(on)
  await start($)
  await call($, 'add_task', { title: 'Viết' })
  const ui = await open($, 'focus')
  await ui.press({ key: 'focus-screen' })
  await ui.press({ key: 'focus-rest-10' })
  expect(pip.opened).toBe(0)
  await ui.press({ key: 'focus-pip' })

  await call($, 'focus', { action: 'start', id: '1' })
  expect(await until(async () => pip.opened === 1)).toBe(true)
  await ui.press({ key: 'go-focus' })
  expect(await says(ui, /^Nghỉ 10 phút$/)).toBe(true)
  await ui.press({ key: 'focus-rest' })
  expect((await call<Snapshot>($, 'today')).restUntil).toBe('09:10')
  expect(await until(async () => pip.sent.some(x => x.title === 'Nghỉ 10 phút'))).toBe(true)
  await ui.unmount()
})

test('phím bật dừng timer: chạy, dừng, tiếp tục đúng việc vừa làm; không trùng phím thêm việc', async ($, on) => {
  const clock = engine(on, at(24, 9))
  const { quick, say } = windows(on)
  await start($)
  await call($, 'add_task', { title: 'Đầu danh sách' })
  await call($, 'add_task', { title: 'Đang làm' })
  const ui = await open($, 'keys')
  expect(quick.sent.at(-1)).toMatchObject({ timerKeys: '' })
  await ui.press({ key: 'timer-toggle' })
  expect(quick.sent.at(-1)).toMatchObject({ keys: 'ctrl+alt+n', timerKeys: 'ctrl+alt+p' })

  // Chọn đúng phím của Thêm việc nhanh thì không nhận.
  await ui.press({ key: 'timer-key' })
  await ui.press({ key: 'timer-key-n' })
  expect(quick.sent.at(-1)).toMatchObject({ timerKeys: 'ctrl+alt+p' })
  expect(await says(ui, /đang dùng cho Thêm việc nhanh/)).toBe(true)

  say('quick', 'timer-taken\r\n')
  expect(await until(() => says(ui, /Ứng dụng khác đang dùng phím này/))).toBe(true)
  say('quick', 'timer-on\r\n')

  const running = async () => (await call<Snapshot>($, 'today')).running?.id
  // Chưa từng chạy việc nào thì phím không làm gì.
  say('quick', 'timer\r\n')
  await clock.advance(1000)
  expect(await running()).toBe(undefined)

  await call($, 'focus', { action: 'start', id: '2' })
  await clock.advance(10 * MINUTE)
  say('quick', 'timer\r\n')
  expect(await until(async () => (await running()) === undefined)).toBe(true)
  say('quick', 'timer\r\n')
  expect(await until(async () => (await running()) === '2')).toBe(true)
  await ui.unmount()
})

test('Tự mở Snow Rise: tắt thì vào phiên không mở pane', async ($, on) => {
  const opened: string[] = []
  const data = { tasks: [], logs: [], running: null, nextId: 1, isWelcomed: true, opensPane: false }
  engine(on, at(24, 9), { data }, opened)
  await start($)
  expect(opened).toEqual([])
  await $.command.run({ command: 'viec', args: '', ...TYPED })
  expect(opened).toEqual(['snow-rise-today'])
})

// ---- Tệp -------------------------------------------------------------------

/** Ổ đĩa giả: chỉ có những tệp test đặt vào. */
const disk = (on: On, files: Record<string, string> = {}) => {
  const all = new Map(Object.entries(files))
  const at = (path: string): string => path.replaceAll('\\', '/')
  on('env.get', () => ({ value: 'C:\\me' }))
  on('fs.exists', (_, e) => ({ value: all.has(at(e.path)) }))
  on('fs.read', (_, e) => ({ value: all.get(at(e.path)) ?? '' }))
  on('fs.write', (_, e) => {
    all.set(at(e.path), e.text)

    return { value: undefined }
  })
  on('fs.remove', (_, e) => {
    all.delete(at(e.path))

    return { value: undefined }
  })
  on('fs.list', (_, e) => ({
    value: [...all.keys()]
      .filter(path => path.startsWith(`${at(String(e.path))}/`))
      .map(path => ({
        name: path.slice(path.lastIndexOf('/') + 1),
        kind: 'file' as const,
        size: 1,
        mtimeMs: 1,
        isLink: false,
      })),
  }))

  return all
}

const JOB = { id: '9', name: 'Sáng', prompt: 'Lập kế hoạch', at: 480, days: [1], isOn: true }

test('Dữ liệu: xuất rồi nhập lại thì đủ; lịch chạy trong tệp vào ở trạng thái tắt', async ($, on) => {
  engine(on, at(24, 9), {
    data: { tasks: [], logs: [], running: null, nextId: 20, isWelcomed: true, jobs: [JOB] },
  })
  const files = disk(on)
  await start($)
  await call($, 'add_task', { title: 'Giữ lại', planMinutes: 50 })
  const ui = await open($, 'data')
  await ui.press({ key: 'data-export' })
  const name = 'C:/me/Downloads/snow-rise-du-lieu-2026-12-24.json'
  expect(await until(async () => files.has(name))).toBe(true)

  await call($, 'update_task', { id: '20', title: 'Đã đổi' })
  await call($, 'add_task', { title: 'Thêm sau' })
  await ui.press({ key: 'data-import' })
  await ui.press({ key: 'data-import-snow-rise-du-lieu-2026-12-24.json' })
  expect(await until(async () => (await titles($)).join() === 'Giữ lại')).toBe(true)
  // Trước khi thay, dữ liệu đang có được cất lại.
  expect([...files.keys()].some(x => /Documents\/Snow Rise\/truoc-khi-nhap-/.test(x))).toBe(true)

  await ui.press({ key: 'set-claude' })
  expect(await ui.find({ type: 'Button', key: 'job-9-toggle' })).toMatchObject({
    props: { label: 'Bật: Sáng' },
  })
  await ui.press({ key: 'undo' })
  expect(await titles($)).toEqual(['Đã đổi', 'Thêm sau'])
  await ui.unmount()
})

test('Dữ liệu: tệp hỏng hay không phải của Snow Rise thì không đổi gì', async ($, on) => {
  engine(on, at(24, 9))
  const bad = {
    'snow-rise-du-lieu-2026-01-01.json': 'không phải json',
    'snow-rise-du-lieu-2026-01-02.json': '{"app":"khác","data":{}}',
    'snow-rise-du-lieu-2026-01-03.json': JSON.stringify({
      app: 'snow-rise',
      version: 1,
      data: { tasks: [{ id: 5, title: null }], logs: [], nextId: 3 },
    }),
  }
  disk(on, Object.fromEntries(Object.entries(bad).map(([name, text]) => [`C:/me/Downloads/${name}`, text])))
  await start($)
  await call($, 'add_task', { title: 'Còn nguyên' })
  const ui = await open($, 'data')

  for (const name of Object.keys(bad)) {
    await ui.press({ key: 'data-import' })
    await ui.press({ key: `data-import-${name}` })
    expect(await until(() => says(ui, /không phải dữ liệu Snow Rise/))).toBe(true)
    expect(await titles($)).toEqual(['Còn nguyên'])
  }

  await ui.unmount()
})

test('Tự sao lưu: mỗi ngày một tệp, giữ bảy bản, không đụng tệp khác', async ($, on) => {
  const folder = 'C:/me/Documents/Snow Rise'
  const old = Array.from({ length: 8 }, (_, i) => `${folder}/snow-rise-2026-12-1${i}.json`)
  const clock = engine(on, at(24, 23, 30))
  const files = disk(on, {
    ...Object.fromEntries(old.map(path => [path, 'cũ'])),
    [`${folder}/ghi-chu.txt`]: 'của người dùng',
  })
  await start($)
  await clock.advance(2 * MINUTE)
  expect(files.size).toBe(9)

  const ui = await open($, 'data')
  await ui.press({ key: 'data-backup' })
  expect(await until(async () => files.has(`${folder}/snow-rise-2026-12-24.json`))).toBe(true)
  expect(await until(async () => files.size === 8)).toBe(true)
  expect(files.has(`${folder}/ghi-chu.txt`)).toBe(true)
  expect(files.has(old[1] ?? '')).toBe(false)
  expect(files.has(old[7] ?? '')).toBe(true)

  // Đã sao lưu hôm nay thì thôi, sang ngày mới thì có bản mới.
  files.delete(`${folder}/snow-rise-2026-12-24.json`)
  await clock.advance(3 * MINUTE)
  expect(files.has(`${folder}/snow-rise-2026-12-24.json`)).toBe(false)
  await clock.advance(35 * MINUTE)
  expect(await until(async () => files.has(`${folder}/snow-rise-2026-12-25.json`))).toBe(true)
  await ui.unmount()
})
