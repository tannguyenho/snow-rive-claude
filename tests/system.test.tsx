import { expect, test } from 'claude-code/testing'

import { dueJobs } from '../hooks/day'
import { EMPTY } from '../hooks/model'
import {
  MINUTE,
  PANE,
  at,
  boardIn,
  call,
  click,
  engine,
  key,
  start,
  stored,
  titles,
  until,
  wide,
  windows,
  type Snapshot,
  type Ui,
} from './kit'

// ---- Phím trong pane -------------------------------------------------------

test('phím: chọn bằng mũi tên, đổi chỗ, xong, ưu tiên, nhân bản, xoá, hoàn tác', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  for (const title of ['Một', 'Hai', 'Ba']) {
    await call($, 'add_task', { title })
  }

  const ui = await $.ui.mount(wide())
  await key(ui, 'down')
  await key(ui, 'down')
  await key(ui, 'up', { meta: true })
  expect(await titles($)).toEqual(['Hai', 'Một', 'Ba'])
  await key(ui, 'down', { meta: true })
  expect(await titles($)).toEqual(['Một', 'Hai', 'Ba'])

  await key(ui, '1')
  expect((await call<Snapshot>($, 'today')).tasks[1]?.priority).toBe('urgent')
  await key(ui, 'd', { ctrl: true })
  expect(await titles($)).toHaveLength(4)
  await key(ui, 'z', { ctrl: true })
  await key(ui, ' ')
  const tasks = (await call<Snapshot>($, 'today')).tasks
  expect(tasks.map(t => [t.title, t.isDone])).toEqual([['Một', false], ['Ba', false], ['Hai', true]])

  await key(ui, 'up')
  await key(ui, 'd')
  expect(await titles($)).toEqual(['Một', 'Hai'])
  await key(ui, 'z', { ctrl: true })
  expect(await titles($)).toEqual(['Một', 'Ba', 'Hai'])

  await key(ui, 'delete')
  expect(await titles($)).toEqual(['Một', 'Hai'])
  await ui.unmount()
})

test('phím: mở popup, thêm việc, chuyển màn, tìm kiếm; có popup thì phím không chạm vào thẻ', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Một' })

  const ui = await $.ui.mount(wide())
  await key(ui, 'n')
  await ui.input({ key: 'add-title', text: 'Hai' })
  expect(await titles($)).toEqual(['Một', 'Hai'])

  await key(ui, 'down')
  await key(ui, 'return')
  expect(await ui.find({ key: 'title-1-show' })).toBeDefined()
  await key(ui, 'delete')
  expect(await titles($)).toEqual(['Một', 'Hai'])
  await ui.press({ key: 'popup-close' })

  await key(ui, '?')
  expect(await ui.find({ type: 'Text', text: /^Bảng phím tắt$/ })).toBeDefined()
  await ui.press({ key: 'popup-close' })
  await key(ui, 'f', { ctrl: true })
  await ui.input({ key: 'search', text: 'hai' })
  expect(await ui.find({ key: 'find-open-2' })).toBeDefined()
  await ui.press({ key: 'popup-close' })

  await key(ui, '2', { ctrl: true })
  expect((await boardIn(ui)).lanes.length).toBeGreaterThan(2)
  await ui.unmount()
})

test('phím trên lịch: đang chọn timebox thì Delete chỉ gỡ timebox', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Họp', startAt: '11:00' })

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-calendar' })
  const block = (await boardIn(ui)).block('1')
  await click(ui, { x: block.x + 1, y: block.y + 0.3 })
  await ui.press({ key: 'popup-close' })
  await key(ui, 'delete')
  await ui.unmount()
  const [task] = (await call<Snapshot>($, 'today')).tasks
  expect([task?.title, task?.isFixed]).toEqual(['Họp', undefined])
})

test('tên subtask: Enter là lưu, chưa Enter mà đóng popup thì chữ vẫn được lưu', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Đọc', subtasks: ['hello'] })
  const names = async (): Promise<string[] | undefined> =>
    (await call<Snapshot & { tasks: { subtasks?: { title: string }[] }[] }>($, 'today')).tasks[0]
      ?.subtasks?.map(x => x.title)
  const [sub] = (await call<Snapshot & { tasks: { subtasks: { id: string }[] }[] }>($, 'today'))
    .tasks[0]?.subtasks ?? []
  const id = `sub-${sub?.id}`

  const ui = await $.ui.mount(wide())
  await key(ui, 'down')
  await key(ui, 'return')
  await ui.press({ key: `${id}-show` })
  const field = await ui.find({ type: 'Input', key: id })
  expect((field?.props as { submitLabel?: string }).submitLabel).toBe(undefined)
  await ui.input({ key: id, text: 'xin chào' })
  expect(await names()).toEqual(['xin chào'])
  expect(await ui.find({ type: 'Input', key: id })).toBe(undefined)

  await ui.press({ key: `${id}-show` })
  await ui.input({ key: id, text: 'xin chào bạn', kind: 'change' })
  await ui.press({ key: 'popup-close' })
  expect(await names()).toEqual(['xin chào bạn'])
  await ui.unmount()
})

// ---- Tìm kiếm --------------------------------------------------------------

test('tìm kiếm: lọc theo ưu tiên và khoảng ngày', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Gấp hôm nay', priority: 'urgent' })
  await call($, 'add_task', { title: 'Gấp tuần sau', priority: 'urgent', date: '2026-12-29' })
  await call($, 'add_task', { title: 'Thường', date: '2026-12-28' })

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'side-search' })
  const found = async (): Promise<string[]> => {
    const all = await ui.findAll({ type: 'Button' })

    return all
      .map(b => String((b as { key?: string }).key ?? ''))
      .filter(k => k.startsWith('find-open-'))
  }
  expect(await found()).toEqual([])
  await ui.press({ key: 'search-priority' })
  await ui.press({ key: 'search-priority-urgent' })
  expect(await found()).toEqual(['find-open-1', 'find-open-2'])
  await ui.press({ key: 'search-when' })
  await ui.press({ key: 'search-when-range' })
  await ui.press({ key: 'search-day-2026-12-28' })
  await ui.press({ key: 'search-day-2026-12-31' })
  expect(await found()).toEqual(['find-open-2'])
  await ui.unmount()
})

// ---- Nhớ bố cục ------------------------------------------------------------

test('thanh bên, kiểu xem và Hiện lịch nhớ qua phiên', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  let ui = await $.ui.mount(wide())
  await ui.press({ key: 'side-goals' })
  await ui.press({ key: 'nav-toggle' })
  await ui.press({ key: 'go-calendar' })
  await ui.press({ key: 'span' })
  await ui.press({ key: 'span-day' })
  await ui.unmount()

  await start($)
  ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-calendar' })
  const { lanes } = await boardIn(ui)
  expect(lanes.filter(s => s.lane.kind === 'hours')).toHaveLength(1)
  // Thanh trái đang thu, thanh phải đang mở Mục tiêu.
  expect(await ui.find({ key: 'nav-toggle' })).toMatchObject({ props: { label: 'Mở thanh bên' } })
  await ui.unmount()
})

// ---- Rời máy, khay, thông báo ----------------------------------------------

test('khoá màn hình thì timer dừng ở lúc rời máy', async ($, on) => {
  const clock = engine(on, at(24, 9))
  const { quick, say } = windows(on)
  await start($)
  await call($, 'add_task', { title: 'Đọc', planMinutes: 60 })
  await call($, 'focus', { action: 'start', id: '1' })
  await until(async () => quick.sent.length > 0)
  await clock.advance(20 * MINUTE)
  say('quick', `away ${at(24, 9, 20)}\r\n`)
  const isStopped = async () => (await call<Snapshot>($, 'today')).running === null
  expect(await until(isStopped)).toBe(true)
  await clock.advance(30 * MINUTE)
  expect((await call<Snapshot>($, 'today')).tasks[0]?.actualMinutes).toBe(20)
})

test('máy ngủ không kịp báo: thức dậy thì chỉ tính tới nhịp cuối', async ($, on) => {
  engine(on, at(24, 12), stored({
    tasks: [{ id: '1', title: 'Đọc', isDone: false, createdAt: at(24, 8), planMinutes: 60, channelId: 'work', date: '2026-12-24' }],
    running: { taskId: '1', startedAt: at(24, 9), seenAt: at(24, 9, 25) },
  }))
  await start($)
  const today = await call<Snapshot>($, 'today')
  expect([today.running, today.tasks[0]?.actualMinutes]).toEqual([null, 25])
})

test('khay: bấm biểu tượng thì mở Hôm nay, bấm thông báo thì mở đúng việc', async ($, on) => {
  const clock = engine(on, at(24, 9, 30))
  const { quick, say } = windows(on)
  await start($)
  await call($, 'add_task', { title: 'Họp nhóm', startAt: '10:00' })
  await until(async () => quick.sent.length > 0)
  expect(quick.sent[0]).toMatchObject({ tray: true, keys: 'ctrl+alt+n', place: 'today' })
  say('quick', 'tray on\r\n')

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-stats' })
  say('quick', 'open\r\n')
  expect(await until(async () => (await ui.find({ type: 'Client', key: 'board' })) !== undefined)).toBe(true)

  await clock.advance(16 * MINUTE)
  const note = quick.sent.find(message => message.notify !== undefined)
  expect(note).toEqual({
    notify: { title: 'Họp nhóm', text: '10:00–10:30 · sau 15 phút', target: 'task:1' },
  })
  say('quick', 'notified task:1\r\n')
  expect(await until(async () => (await ui.find({ key: 'title-1-show' })) !== undefined)).toBe(true)
  await ui.unmount()
})

// ---- Hoàn tác từng thứ, dọn Lưu trữ ----------------------------------------

test('hoàn tác riêng từng thay đổi của Claude, phần còn lại giữ nguyên', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'add' })
  await ui.input({ key: 'add-title', text: 'Của tôi' })

  await call($, 'add_task', { title: 'Claude thêm' })
  await call($, 'update_task', { id: '1', title: 'Claude đổi tên', planMinutes: 90 })
  await call($, 'add_goal', { title: 'Mục tiêu mới' })
  await ui.press({ key: 'undo' })
  expect(await ui.find({ type: 'Text', text: /Tên: Của tôi → Claude đổi tên · Kế hoạch: 0:30 → 1:30/ })).toBeDefined()
  await ui.press({ key: 'undo-task:1' })
  expect(await titles($)).toEqual(['Của tôi', 'Claude thêm'])
  await ui.press({ key: 'undo-goal:3' })
  await ui.press({ key: 'undo-task:2' })
  expect(await titles($)).toEqual(['Của tôi'])
  // Hết thay đổi thì popup và nút biến mất.
  expect(await ui.find({ key: 'popup-close' })).toBe(undefined)
  await ui.unmount()
})

test('Lưu trữ: việc nằm lâu được đưa ra hỏi, chọn Giữ thì bốn tuần sau mới hỏi lại', async ($, on) => {
  const old = (id: string, bucket: string, day: number) => ({
    id,
    title: `Việc ${id}`,
    isDone: false,
    createdAt: at(day, 9),
    planMinutes: 30,
    channelId: 'work',
    date: null,
    bucket,
  })
  engine(on, at(24, 9), stored({
    tasks: [old('1', 'someday', 2), old('2', 'draft', 2), old('3', 'soon', 23), old('4', 'month', 10)],
  }))
  await start($)
  const review = async () =>
    (await call<{ toReview: { id: string }[] }>($, 'drift')).toReview.map(t => t.id)
  expect(await review()).toEqual(['1', '4'])
  await call($, 'update_task', { id: '1', isKept: true })
  expect(await review()).toEqual(['4'])

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-drift' })
  expect(await ui.find({ key: 'tidy' })).toBeDefined()
  await ui.unmount()
})

// ---- Lịch chạy, ghi nhớ ----------------------------------------------------

test('lịch chạy: Claude đặt thì đang tắt; bật rồi tới giờ thì gửi lời nhắn một lần', async ($, on) => {
  const clock = engine(on, at(24, 7, 50))
  const prompts: string[] = []
  on('prompt.submit', (_, e) => {
    prompts.push(e.text)

    return { text: e.text }
  })
  await start($)
  const made = await call<{ jobs: { id: string; isOn: boolean }[] }>($, 'schedule', {
    name: 'Sáng',
    prompt: 'Tóm tắt hôm nay',
    at: '08:00',
  })
  expect(made.jobs).toMatchObject([{ id: '1', isOn: false }])
  await clock.advance(5 * MINUTE)

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-settings' })
  await ui.press({ key: 'set-claude' })
  await ui.press({ key: 'job-1-toggle' })
  await clock.advance(20 * MINUTE)
  expect(prompts).toHaveLength(1)
  expect(prompts[0]).toMatch(/Tóm tắt hôm nay/)

  // Sửa trong popup, rồi tắt mọi lịch chạy.
  await ui.press({ key: 'job-1' })
  await ui.input({ key: 'job-name', text: 'Buổi sáng', kind: 'change' })
  await ui.press({ key: 'job-day-0' })
  await ui.press({ key: 'job-save' })
  expect(await ui.find({ type: 'Text', text: /^Buổi sáng$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /T2–T7 · 08:00/ })).toBeDefined()
  await ui.unmount()
})

test('lịch chạy: đúng thứ, một lần mỗi ngày, máy tắt qua giờ thì bỏ, tắt chung thì không chạy', async () => {
  const job = { id: '1', name: 'Sáng', prompt: 'x', at: 8 * 60, days: [4], isOn: true }
  const d = { ...EMPTY, jobs: [job] }
  // 24/12/2026 là Thứ Năm.
  const first = dueJobs(d, at(24, 7, 59), at(24, 8))
  expect(first.list).toHaveLength(1)
  expect(dueJobs(first.d, at(24, 8), at(24, 8, 1)).list).toEqual([])
  expect(dueJobs(d, at(25, 7, 59), at(25, 8)).list).toEqual([])
  expect(dueJobs(d, at(24, 9), at(24, 9, 1)).list).toEqual([])
  expect(dueJobs({ ...d, isJobsOn: false }, at(24, 7, 59), at(24, 8)).list).toEqual([])
})

test('ghi nhớ: người dùng và Claude cùng thêm, có trong tool today', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-settings' })
  await ui.press({ key: 'set-claude' })
  await ui.press({ key: 'memory-add' })
  await ui.input({ key: 'memory-new-0', text: 'Sáng chỉ làm việc khó' })
  await call($, 'remember', { text: 'Không họp thứ Sáu' })
  type Day = Snapshot & { memory: { id: string; text: string }[] }
  expect((await call<Day>($, 'today')).memory.map(m => m.text)).toEqual([
    'Không họp thứ Sáu',
    'Sáng chỉ làm việc khó',
  ])
  await ui.press({ key: 'memory-1-delete' })
  expect((await call<Day>($, 'today')).memory).toHaveLength(1)
  await ui.unmount()
})

// ---- Giới thiệu ------------------------------------------------------------

test('lần đầu mở: ba màn giới thiệu, kéo chọn giờ làm; người đã có việc thì không gặp', async ($, on) => {
  engine(on, at(24, 7), {})
  await start($)
  const ui: Ui = await $.ui.mount(wide())
  expect(await ui.find({ type: 'Text', text: /Snow Rise xin chào!/ })).toBeDefined()
  await ui.press({ key: 'welcome-next' })

  const slider = await ui.find({ type: 'Client', key: 'slider' })
  const { width } = (slider?.props as { props: { width: number } }).props
  const x = (hour: number): number => 1 + (hour / 24) * (width - 2)
  const point = async (type: 'down' | 'move' | 'up', hour: number) =>
    ui.pointer({
      type,
      x: Math.floor(x(hour)),
      y: 3,
      fine: { x: x(hour), y: 3.4 },
      ...(type === 'move' ? {} : { button: 'left' as const }),
      in: 'slider',
    })
  await point('down', 9)
  await point('move', 8)
  await point('up', 8)
  await ui.press({ key: 'welcome-next' })
  expect(await ui.find({ key: 'welcome-google' })).toBeDefined()
  await ui.press({ key: 'welcome-next' })
  expect(await ui.find({ type: 'Client', key: 'board' })).toBeDefined()
  expect((await call<Snapshot & { workStart: string }>($, 'today')).workStart).toBe('08:00')

  // Mở lại từ Cài đặt.
  await ui.press({ key: 'go-settings' })
  await ui.press({ key: 'set-keys' })
  await ui.press({ key: 'open-welcome' })
  expect(await ui.find({ key: 'welcome-next' })).toBeDefined()
  await ui.unmount()
})

test('màn mới vẽ được ở pane hẹp và terminal', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Họp', startAt: '11:00' })
  for (const mount of [PANE, { ...wide(), surface: 'terminal' as const }]) {
    const ui = await $.ui.mount(mount)
    await ui.press({ key: 'go-calendar' })
    await ui.press({ key: 'span' })
    await ui.press({ key: 'span-month' })
    await ui.press({ key: 'calendars' })
    await ui.press({ key: 'calendars' })
    await ui.press({ key: 'go-settings' })
    await ui.press({ key: 'set-claude' })
    await ui.press({ key: 'job-new' })
    await ui.press({ key: 'popup-close' })
    await ui.press({ key: 'set-keys' })
    await ui.press({ key: 'open-keys' })
    await ui.press({ key: 'popup-close' })
    await ui.press({ key: 'open-welcome' })
    await ui.press({ key: 'welcome-next' })
    await ui.press({ key: 'welcome-next' })
    await ui.press({ key: 'welcome-next' })
    await ui.unmount()
  }
})
