import type { JsonValue } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { isRuleDay } from '../hooks/repeat'
import type { Rule } from '../types'
import {
  MINUTE,
  PANE,
  at,
  boardIn,
  call,
  click,
  drag,
  engine,
  grip,
  start,
  stored,
  titles,
  until,
  wide,
  windows,
  type Drift,
  type Log,
  type Snapshot,
} from './kit'

// ---- Việc và tập trung -----------------------------------------------------

test('thêm việc bằng popup, tập trung 25 phút, rồi Claude đọc được Thực tế', async ($, on) => {
  const clock = engine(on, at(24, 9))
  await start($)

  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'p0-add-2026-12-24' })
  await ui.input({ key: 'add-title', text: 'Viết báo cáo 30p' })
  expect(await ui.find({ key: 'add-title' })).toBe(undefined)

  await ui.press({ key: 'p0-start-1' })
  // Bấm ▶ thì mở Tập trung.
  expect(await ui.find({ key: 'focus-stop' })).toBeDefined()
  await clock.advance(25 * MINUTE)
  await ui.press({ key: 'focus-stop' })
  await ui.unmount()

  const today = await call<Snapshot>($, 'today')
  expect(today.running).toBe(null)
  expect(today.tasks).toEqual([
    {
      id: '1',
      title: 'Viết báo cáo',
      isDone: false,
      planMinutes: 30,
      actualMinutes: 25,
      channel: 'Công việc',
      // Bấm ▶ thì chỗ trên Lịch được giữ lại.
      startAt: '09:00',
      endAt: '09:30',
      isFixed: true,
    },
  ])

  const log = await call<Log>($, 'focus_log')
  expect(log.entries).toMatchObject([
    { taskId: '1', title: 'Viết báo cáo', from: '09:00', to: '09:25', minutes: 25 },
  ])
})

test('Claude thêm việc, bắt đầu, đánh dấu xong; việc xong dừng timer', async ($, on) => {
  const clock = engine(on, at(24, 14))
  await start($)

  await call($, 'add_task', { title: 'Gọi khách hàng', planMinutes: 15 })
  const running = await call<Snapshot>($, 'focus', { action: 'start', id: '1' })
  expect(running.running?.id).toBe('1')

  await clock.advance(10 * MINUTE)
  const done = await call<Snapshot>($, 'update_task', { id: '1', isDone: true })

  expect(done.running).toBe(null)
  expect(done.tasks[0]).toMatchObject({ isDone: true, actualMinutes: 10 })
})

test('bản ghi qua 00:00 được tách thành hai ngày', async ($, on) => {
  const clock = engine(on, at(24, 23, 50))
  await start($)

  await call($, 'add_task', { title: 'Đọc sách' })
  await call($, 'focus', { action: 'start', id: '1' })
  await clock.advance(20 * MINUTE)
  await call($, 'focus', { action: 'stop' })

  const first = await call<Log>($, 'focus_log', { date: '2026-12-24' })
  const second = await call<Log>($, 'focus_log', { date: '2026-12-25' })

  expect(first.entries.map(l => [l.from, l.to, l.minutes])).toEqual([['23:50', '24:00', 10]])
  expect(second.entries.map(l => [l.from, l.to, l.minutes])).toEqual([['00:00', '00:10', 10]])
})

test('timer treo vì Claude Code đã tắt được đóng ở lần cuối còn chạy', async ($, on) => {
  // Dữ liệu bản 1 lưu: chưa có giờ làm việc, Kế hoạch, channel, ngày.
  const old = {
    tasks: [{ id: '1', title: 'Việc cũ', isDone: false, createdAt: at(23, 8) }],
    running: { taskId: '1', startedAt: at(23, 9), seenAt: at(23, 9, 40) },
    nextId: 2,
  }
  engine(on, at(23, 11), stored(old))
  await start($)

  const today = await call<Snapshot>($, 'today')
  expect(today.running).toBe(null)
  expect(today.tasks[0]).toMatchObject({ actualMinutes: 40, planMinutes: 30, channel: 'Công việc' })
})

test('giờ dự kiến nối nhau từ giờ bắt đầu làm, và đổi vị trí thì giờ đổi theo', async ($, on) => {
  engine(on, at(24, 7))
  await start($)

  await call($, 'add_task', { title: 'Trả lời tin nhắn', planMinutes: 30 })
  await call($, 'add_task', { title: 'Viết báo cáo tuần', planMinutes: 60 })
  const moved = await call<Snapshot>($, 'update_task', { id: '2', position: 1 })

  expect(moved.tasks.map(t => [t.title, t.startAt])).toEqual([
    ['Viết báo cáo tuần', '09:00'],
    ['Trả lời tin nhắn', '10:00'],
  ])
  expect(moved.finishAt).toBe('10:30')
  expect(moved.freeMinutes).toBe(390)

  const last = await call<Snapshot>($, 'update_task', { id: '2', position: 2 })
  expect(last.tasks.map(t => t.title)).toEqual(['Trả lời tin nhắn', 'Viết báo cáo tuần'])
})

test('nghỉ 5 phút: timer dừng, tiếp tục thì chạy lại đúng việc', async ($, on) => {
  const clock = engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60 })

  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'go-focus' })
  await ui.press({ key: 'focus-start' })
  await clock.advance(10 * MINUTE)
  await ui.press({ key: 'focus-rest' })
  expect((await call<Snapshot>($, 'today')).running).toBe(null)
  expect((await call<Snapshot>($, 'today')).restUntil).toBe('09:15')
  await clock.advance(5 * MINUTE)
  await ui.press({ key: 'rest-resume' })
  await ui.unmount()

  expect((await call<Snapshot>($, 'today')).running?.id).toBe('1')
  expect((await call<Log>($, 'focus_log')).totalMinutes).toBe(10)
})

test('hàng trên ô nhập: việc đang chạy, giờ nghỉ, và khi rảnh thì không có gì', async ($, on) => {
  engine(on, at(24, 9))
  on('ui.render', { component: 'AbovePrompt' }, (under, e) => {
    const { Text } = under.ui.resolve(e)

    return <Text>trống</Text>
  })
  await start($)
  await call($, 'add_task', { title: 'Viết báo cáo' })

  const row = await $.ui.mount({
    plugin: 'snow-rise',
    component: 'AbovePrompt',
    surface: 'desktop',
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 5, bodyColumns: 80 },
  } as never)
  expect(await row.find({ key: 'stop' })).toBe(undefined)
  await call($, 'focus', { action: 'start', id: '1' })
  expect(await row.find({ type: 'Text', text: /Viết báo cáo/ })).toBeDefined()
  await call($, 'focus', { action: 'rest' })
  expect(await row.find({ type: 'Text', text: /Nghỉ tới 09:05/ })).toBeDefined()
  await row.press({ key: 'resume' })
  await row.press({ key: 'stop' })
  expect(await row.find({ key: 'stop' })).toBe(undefined)
  await row.unmount()
})

test('dữ liệu quá lớn cho vùng kéo thả thì vẽ thẻ thường, không hỏng pane', async ($, on) => {
  const tasks = Array.from({ length: 700 }, (_, i) => ({
    id: String(i + 1),
    title: `Việc số ${i + 1} có tên khá dài để dữ liệu phình ra`,
    isDone: false,
    createdAt: at(24, 8),
    date: '2026-12-24',
  }))
  engine(on, at(24, 9), stored({ tasks, nextId: 1000 }))
  await start($)

  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Client', key: 'board' })).toBe(undefined)
  expect(await ui.find({ key: 'open-1' })).toBeDefined()
  await ui.unmount()
})

// ---- Popup -----------------------------------------------------------------

test('popup Thêm việc: chọn ngày, Kế hoạch trong danh sách, channel, ưu tiên; Enter là lưu', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Việc có sẵn' })

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'add' })
  await ui.press({ key: 'add-date' })
  await ui.press({ key: 'add-date-to-Ngày mai' })
  await ui.press({ key: 'add-plan' })
  await ui.press({ key: 'add-plan-90' })
  await ui.press({ key: 'add-channel' })
  await ui.press({ key: 'add-channel-home' })
  await ui.press({ key: 'add-priority' })
  await ui.press({ key: 'add-priority-urgent' })
  // Không còn nút lưu hay dòng mẹo cạnh các ô chọn.
  expect(await ui.find({ key: 'add-more' })).toBe(undefined)
  expect(await ui.find({ type: 'Text', text: /MẸO/ })).toBe(undefined)
  await ui.input({ key: 'add-title', text: 'Mua quà' })
  expect(await ui.find({ key: 'add-title' })).toBe(undefined)
  await ui.unmount()

  const friday = await call<Snapshot>($, 'today', { date: '2026-12-25' })
  expect(friday.tasks).toMatchObject([
    { title: 'Mua quà', planMinutes: 90, channel: 'Cá nhân', priority: 'urgent' },
  ])
  expect(await titles($)).toEqual(['Việc có sẵn'])
})

test('popup Thêm việc: để trống thì không lưu; đầu danh sách; trùng tên thì theo việc cũ', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Tập thể dục', planMinutes: 45, channel: 'cá nhân' })

  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'add' })
  await ui.input({ key: 'add-title', text: '   ' })
  expect(await ui.find({ key: 'add-title' })).toBeDefined()
  await ui.press({ key: 'add-order' })
  await ui.press({ key: 'add-order-top' })
  await ui.input({ key: 'add-title', text: 'tap the duc' })
  await ui.unmount()

  const today = await call<Snapshot>($, 'today')
  expect(today.tasks).toMatchObject([
    { title: 'tap the duc', planMinutes: 45, channel: 'Cá nhân' },
    { title: 'Tập thể dục' },
  ])
})

test('Chi tiết việc: sửa tên, subtask, ghi chú, hạn chót; để trống tên thì giữ tên cũ', async ($, on) => {
  const clock = engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Viết báo cáo' })

  const ui = await $.ui.mount(wide())
  const { card } = await boardIn(ui)
  await click(ui, grip(card('1')))
  // Đọc là chữ trơn; bấm vào tên mới thành ô nhập, và không có nút lưu.
  expect(await ui.findAll({ type: 'Input' })).toEqual([])
  await ui.press({ key: 'title-1-show' })
  await ui.input({ key: 'title-1', text: '  ' })
  await ui.press({ key: 'title-1-show' })
  await ui.input({ key: 'title-1', text: 'Viết báo cáo tuần' })
  expect(await ui.find({ key: 'title-1' })).toBe(undefined)
  await ui.press({ key: 'sub-add' })
  await ui.input({ key: 'sub-new-0', text: 'Lấy số liệu' })
  await ui.input({ key: 'sub-new-1', text: 'Vẽ biểu đồ' })
  await ui.input({ key: 'sub-new-2', text: '' })
  await ui.press({ key: 'sub-2-check' })
  await ui.press({ key: 'note-1-show' })
  await ui.input({ key: 'note-1', text: 'Gửi trước 5 giờ', kind: 'change' })
  await clock.advance(1500)
  await ui.press({ key: 'task-due' })
  await ui.press({ key: 'due-2026-12-24' })
  await ui.press({ key: 'due-at-1020' })
  await ui.press({ key: 'popup-close' })
  expect(await ui.find({ key: 'popup-close' })).toBe(undefined)
  await ui.unmount()

  expect((await call<Snapshot>($, 'today')).tasks[0]).toMatchObject({
    title: 'Viết báo cáo tuần',
    note: 'Gửi trước 5 giờ',
    due: '24/12 17:00',
    subtasks: [
      { id: '2', title: 'Lấy số liệu', isDone: true },
      { id: '3', title: 'Vẽ biểu đồ', isDone: false },
    ],
  })
})

test('chuyển vào thùng rác không hỏi lại; Hoàn tác, hay khôi phục từ Thùng rác', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Viết báo cáo' })

  const ui = await $.ui.mount(wide())
  const remove = async (): Promise<void> => {
    await click(ui, grip((await boardIn(ui)).card('1')))
    await ui.press({ key: 'task-more' })
    await ui.press({ key: 'task-trash' })
  }

  await remove()
  expect(await titles($)).toEqual([])
  expect(await ui.find({ type: 'Text', text: /Đã chuyển vào thùng rác/ })).toBeDefined()
  await ui.press({ key: 'toast-undo' })
  expect(await titles($)).toEqual(['Viết báo cáo'])

  await remove()
  await ui.press({ key: 'go-trash' })
  await ui.press({ key: 'restore-1' })
  await ui.unmount()
  expect(await titles($)).toEqual(['Viết báo cáo'])
})

// ---- Kéo thả ---------------------------------------------------------------

test('Bảng: kéo việc sang cột khác, đổi thứ tự trong cột, và Hoàn tác', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  for (const title of ['Một', 'Hai', 'Ba']) {
    await call($, 'add_task', { title })
  }

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-board' })

  // Kéo thẻ thứ ba lên trên thẻ đầu.
  let { card, lane } = await boardIn(ui)
  await drag(ui, grip(card('3')), { x: grip(card('1')).x, y: card('1').y + 0.1 })
  expect(await titles($)).toEqual(['Ba', 'Một', 'Hai'])

  // Sang cột Thứ Sáu, còn trống.
  ;({ card, lane } = await boardIn(ui))
  const friday = lane('2026-12-25')
  await drag(ui, grip(card('1')), { x: friday.x + friday.w / 2, y: friday.bodyY + 1 })
  expect(await titles($)).toEqual(['Ba', 'Hai'])
  expect(await titles($, '2026-12-25')).toEqual(['Một'])
  expect(await ui.find({ type: 'Text', text: /Đã chuyển sang 25 tháng 12/ })).toBeDefined()

  await ui.press({ key: 'toast-undo' })
  expect(await titles($)).toEqual(['Ba', 'Một', 'Hai'])
  await ui.unmount()
})

test('kéo việc vào ngăn Lưu trữ ở thanh phải, rồi kéo ngược ra', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Học vẽ' })

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-board' })
  await ui.press({ key: 'side-drift' })
  let { card, lane } = await boardIn(ui)
  const month = lane('month')
  await drag(ui, grip(card('1')), { x: month.x + 5, y: month.y + 1 })

  const drift = await call<Drift>($, 'drift')
  expect(drift.buckets.find(b => b.bucket === 'month')?.tasks.map(t => t.title)).toEqual(['Học vẽ'])

  ;({ card, lane } = await boardIn(ui))
  const today = lane('2026-12-24')
  await drag(ui, grip(card('1')), { x: today.x + 4, y: today.bodyY + 2 })
  await ui.unmount()
  expect(await titles($)).toEqual(['Học vẽ'])
})

test('kéo việc vào giờ trên Lịch thì thành timebox, kéo mép dưới thì Kế hoạch đổi', async ($, on) => {
  engine(on, at(24, 8))
  await start($)
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60 })

  const ui = await $.ui.mount(wide())
  let spots = await boardIn(ui)
  const { rows } = spots.board.hours
  const hours = spots.lanes.find(spot => spot.lane.kind === 'hours')

  if (hours === undefined) {
    throw new Error('Không có lịch ở thanh phải')
  }

  const yOf = (hour: number): number =>
    hours.bodyY + (hour - spots.board.hours.first / 60) * rows
  await drag(ui, grip(spots.card('1')), { x: hours.x + 5, y: yOf(14) + 0.01 })
  expect((await call<Snapshot>($, 'today')).tasks[0]).toMatchObject({
    startAt: '14:00',
    endAt: '15:00',
    isFixed: true,
  })

  spots = await boardIn(ui)
  const block = spots.block('1')
  const edge = block.y + block.h - 0.1
  await drag(ui, { x: block.x + 4, y: edge }, { x: block.x + 4, y: edge + rows / 2 })
  expect((await call<Snapshot>($, 'today')).tasks[0]).toMatchObject({
    endAt: '15:30',
    planMinutes: 90,
  })

  // Bấm vào giờ trống thì mở popup thêm việc ở giờ đó.
  await click(ui, { x: hours.x + 5, y: yOf(16) + 0.05 })
  await ui.input({ key: 'add-title', text: 'Họp nhóm' })
  await ui.unmount()
  expect((await call<Snapshot>($, 'today')).tasks[1]).toMatchObject({
    title: 'Họp nhóm',
    startAt: '16:00',
    isFixed: true,
  })
})

test('kéo việc vào mục tiêu thì gắn; thả ra ngoài thì không đổi gì', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_goal', { title: 'Ra bản 1.0' })
  await call($, 'add_task', { title: 'Viết báo cáo' })

  const ui = await $.ui.mount(wide())
  const { card, lane } = await boardIn(ui)
  await drag(ui, grip(card('2')), { x: 200, y: 1 })
  expect((await call<Snapshot>($, 'today')).tasks[0]?.goalId).toBe(undefined)
  const goal = lane('1')
  await drag(ui, grip(card('2')), { x: goal.x + 5, y: goal.y + 1 })
  await ui.unmount()
  expect((await call<Snapshot>($, 'today')).tasks[0]?.goalId).toBe('1')
})

test('vùng kéo thả gửi thứ sai dạng thì mod bỏ qua', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Viết báo cáo' })

  const ui = await $.ui.mount(wide())
  const wrongs: JsonValue[] = [
    null,
    'x',
    { type: 'drop', id: '1' },
    { type: 'drop', id: '1', target: { kind: 'day', date: '2026-02-31' } },
    { type: 'drop', id: '1', target: { kind: 'bucket', bucket: 'nope' } },
    { type: 'drop', id: '1', target: { kind: 'hour', date: '2026-12-24', minutes: 9000 } },
    { type: 'drop', id: '99', target: { kind: 'day', date: '2026-12-25', after: null } },
    { type: 'size', id: '1', index: 4, date: '2026-12-24', to: 700 },
  ]

  for (const wrong of wrongs) {
    await ui.post(wrong, { in: 'board' })
  }

  await ui.unmount()
  expect((await call<Snapshot>($, 'today')).tasks).toMatchObject([
    { title: 'Viết báo cáo', planMinutes: 30 },
  ])
})

// ---- Màn -------------------------------------------------------------------

test('mọi màn đều vẽ được, ở pane hẹp, pane rộng và terminal', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_goal', { title: 'Ra bản 1.0' })
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60, goalId: '1' })
  await call($, 'add_task', { title: 'Học vẽ', bucket: 'someday' })
  await call($, 'focus', { action: 'start', id: '2' })

  const screens: [string, RegExp][] = [
    ['week', /^Tuần này$/],
    ['board', /^Thứ Năm$/],
    ['calendar', /^Viết báo cáo$|T5/],
    ['focus', /^Viết báo cáo$/],
    ['stats', /^Số liệu$/],
    ['plan-day', /^Hôm nay bạn muốn làm gì\?$/],
    ['close-day', /^Tổng kết ngày$/],
    ['plan-week', /^Tuần này bạn muốn đạt được gì\?$/],
    ['review-week', /^Nhìn lại tuần$/],
    ['drift', /^Học vẽ$/],
    ['trash', /^Thùng rác$/],
    ['settings', /^Lịch làm việc$/],
    ['today', /^Viết báo cáo$/],
  ]

  for (const mount of [PANE, wide(), { ...wide(), surface: 'terminal' as const }]) {
    const ui = await $.ui.mount(mount)
    const has = async (text: RegExp): Promise<boolean> =>
      (await ui.find({ type: 'Text', text })) !== undefined ||
      ((await ui.find({ type: 'Client', key: 'board' })) !== undefined &&
        (await ui.find({ type: 'Text', text, in: 'board' })) !== undefined)

    for (const [screen, text] of screens) {
      await ui.press({ key: `go-${screen}` })
      expect([mount.surface, screen, await has(text)]).toEqual([mount.surface, screen, true])
    }

    await ui.unmount()
  }
})

/** Màu mà app desktop không hiểu: chỉ mã # và rgb(); tên khác thì viền thành trắng. */
const oddColors = (node: unknown): string[] => {
  if (Array.isArray(node)) return node.flatMap(oddColors)
  if (typeof node !== 'object' || node === null) return []

  return Object.entries(node).flatMap(([key, value]) =>
    /color$/i.test(key) && typeof value === 'string'
      ? /^(#[0-9a-f]{6}([0-9a-f]{2})?|rgba?\(.+\))$/i.test(value)
        ? []
        : [`${key}: ${value}`]
      : oddColors(value),
  )
}

type Drawn = string | { type: string; props?: Record<string, unknown>; children?: Drawn[] }

/** Phần tử có vẽ ra gì nhìn thấy được không, tính như app desktop tính. */
const paints = (node: Drawn): boolean => {
  if (typeof node === 'string') return node.trim() !== ''
  if (['Button', 'Input', 'Select', 'Svg', 'Image', 'Client', 'Code'].includes(node.type)) return true

  const { backgroundColor, borderStyle } = node.props ?? {}

  return (
    typeof backgroundColor === 'string' ||
    (node.type === 'Box' && typeof borderStyle === 'string') ||
    (node.children ?? []).some(paints)
  )
}

/** Nút không vẽ ra gì: app desktop thay cả nút bằng chữ của `label`, nên bấm chỗ khác không ăn. */
const blankButtons = (node: unknown): unknown[] => {
  if (Array.isArray(node)) return node.flatMap(blankButtons)
  if (typeof node !== 'object' || node === null) return []

  const { type, props, children } = node as Exclude<Drawn, string>
  const isBlank = type === 'Button' && children !== undefined && children.length > 0 && !children.some(paints)

  return [...(isBlank ? [props?.key ?? props?.label] : []), ...blankButtons(children)]
}

/** Ô nhập đứng trần: không nằm trong khối cắt mép có nền lót, nên lộ khung và vòng xanh của app. */
const bareFields = (node: unknown, isWrapped = false): unknown[] => {
  if (Array.isArray(node)) return node.flatMap(child => bareFields(child, isWrapped))
  if (typeof node !== 'object' || node === null) return []

  const { type, props, children } = node as Exclude<Drawn, string>

  if (type === 'Input') return isWrapped && Number(props?.rows) >= 2 ? [] : [props?.key]

  const isWrap =
    type === 'Box' && props?.overflow === 'hidden' && typeof props.backgroundColor === 'string'

  // Khối lệch ra ngoài nằm ngay trong khối cắt; các lớp khác thì tính lại từ đầu.
  return bareFields(children, isWrap || (isWrapped && props?.position === 'absolute'))
}

const nodesOf = (node: unknown): Exclude<Drawn, string>[] =>
  Array.isArray(node)
    ? node.flatMap(nodesOf)
    : typeof node !== 'object' || node === null
      ? []
      : [node as Exclude<Drawn, string>, ...nodesOf((node as Exclude<Drawn, string>).children)]

const textIn = (node: unknown): string =>
  typeof node === 'string'
    ? node
    : Array.isArray(node)
      ? node.map(textIn).join('')
      : typeof node === 'object' && node !== null
        ? textIn((node as Exclude<Drawn, string>).children)
        : ''

/**
 * Nút trong `Client` có thứ khác ngoài chữ, `Text`, `Box`: app desktop bỏ cả ruột nút rồi viết
 * `label` ra thay.
 */
const labelOnly = (board: unknown): unknown[] =>
  nodesOf(board)
    .filter(
      ({ type, children = [] }) =>
        type === 'Button' &&
        (!children.some(paints) ||
          nodesOf(children).some(
            node =>
              !['Text', 'Box'].includes(node.type) || node.props?.position === 'absolute',
          )),
    )
    .map(({ props }) => props?.key ?? props?.label)

/** Nút trần mà chữ sát mép: rê vào thì lớp sáng của app dính vào chữ. */
const tightButtons = (node: unknown): unknown[] =>
  nodesOf(node)
    .filter(({ type, props, children }) => {
      const first = children?.[0]
      const box = typeof first === 'object' && first.type === 'Box' ? (first.props ?? {}) : {}

      return (
        type === 'Button' &&
        props?.plain === true &&
        textIn(children).trim() !== '' &&
        !(Number(box.paddingX ?? box.padding ?? 0) >= 0.6 || box.width !== undefined && box.width !== '100%')
      )
    })
    .map(({ props }) => props?.key)

/** Khoảng hở trên và dưới nội dung của từng thẻ; trong `Client`, đơn vị dọc là cả dòng. */
const cardGaps = (board: unknown): { key: unknown; top: number; bottom: number }[] =>
  nodesOf(board)
    .filter(({ props }) => /card-\d+$/.test(String(props?.key)))
    .map(({ props, children }) => {
      const top = Number(props?.paddingTop ?? 0)
      const rows = nodesOf(children).filter(row => (children ?? []).includes(row))
      const content = rows.reduce((sum, row) => sum + Number(row.props?.height), 0)

      return { key: props?.key, top, bottom: Number(props?.height) - top - content }
    })

test('thẻ trong vùng kéo thả: nội dung nằm giữa, biểu tượng vẽ bằng Svg', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_goal', { title: 'Ra bản 1.0' })
  await call($, 'add_task', { title: 'hello', planMinutes: 30 })
  await call($, 'add_task', {
    title: 'Viết báo cáo',
    planMinutes: 60,
    goalId: '1',
    priority: 'urgent',
    dueDate: '2026-12-24',
    subtasks: ['Lấy số liệu'],
  })

  for (const mount of [wide(), PANE]) {
    const ui = await $.ui.mount(mount)

    for (const screen of ['today', 'board', 'drift']) {
      await ui.press({ key: `go-${screen}` })
      const board = await ui.drawn({ in: 'board' })
      const gaps = cardGaps(board)

      if (screen !== 'drift') expect(gaps.length).toBeGreaterThan(1)
      expect(gaps.filter(gap => Math.abs(gap.top - gap.bottom) > 0.2)).toEqual([])
      expect(textIn(board)).not.toMatch(/[✓⚑☰◎↻▶❚▸▾]/)
    }
    await ui.unmount()
  }
})

test('vùng kéo thả: không nút nào bị app thay bằng chữ của label', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_goal', { title: 'Ra bản 1.0' })
  await call($, 'add_task', { title: 'hello', planMinutes: 30, goalId: '1' })
  await call($, 'add_task', { title: 'Để sau', bucket: 'draft' })
  await call($, 'focus', { action: 'start', id: '2' })

  let buttons = 0

  for (const mount of [wide(), PANE]) {
    const ui = await $.ui.mount(mount)
    const look = async (where: string): Promise<void> => {
      const board = await ui.drawn({ in: 'board' })
      buttons += nodesOf(board).filter(({ type }) => type === 'Button').length
      expect({ where, bad: labelOnly(board) }).toEqual({ where, bad: [] })
    }

    for (const screen of ['today', 'board', 'calendar', 'drift', 'plan-day']) {
      await ui.press({ key: `go-${screen}` })
      await look(screen)

      for (const side of ['side-today', 'side-calendar', 'side-goals', 'side-drift']) {
        if ((await ui.find({ key: side })) !== undefined) {
          await ui.press({ key: side })
          if ((await ui.find({ key: 'board' })) !== undefined) await look(`${screen} ${side}`)
        }
      }
    }
    await ui.unmount()
  }
  expect(buttons).toBeGreaterThan(60)
})

test('Bảng nhiều việc đủ thuộc tính: vẫn kéo thả được, chỉ bỏ biểu tượng phụ', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_goal', { title: 'Ra bản thử Snow Rise' })
  const fill = async (count: number): Promise<void> => {
    for (let i = 0; i < count; i += 1) {
      await call($, 'add_task', {
        title: `Viết báo cáo tuần cho nhóm số ${i}`,
        date: `2026-12-${24 + (i % 3)}`,
        planMinutes: 60,
        goalId: '1',
        priority: 'high',
        dueDate: '2026-12-26',
        subtasks: ['Lấy số liệu'],
      })
    }
  }
  const look = async (): Promise<{ size: number; pictures: number; cards: number }> => {
    const ui = await $.ui.mount(wide())
    await ui.press({ key: 'go-board' })
    const board = await ui.drawn({ in: 'board' })
    await ui.unmount()

    return {
      size: JSON.stringify(board).length,
      pictures: nodesOf(board).filter(({ type }) => type === 'Svg').length,
      cards: cardGaps(board).length,
    }
  }

  await fill(9)
  const few = await look()
  expect(few.cards).toBe(9)
  expect(few.pictures).toBeGreaterThan(9 * 4)

  await fill(31)
  const many = await look()
  expect(many.cards).toBe(40)
  expect(many.pictures).toBeLessThan(40 * 2)
  expect(many.size).toBeLessThan(95_000)
})

test('thanh trái thu gọn: biểu tượng to hơn lúc có chữ đi kèm', async ($, on) => {
  engine(on, at(24, 9))
  await start($)

  const size = async (mount: Parameters<typeof $.ui.mount>[0]): Promise<number> => {
    const ui = await $.ui.mount(mount)
    const [svg] = nodesOf(await ui.find({ key: 'go-today' })).filter(({ type }) => type === 'Svg')
    await ui.unmount()

    return Number(/width="(\d+)"/.exec(String(svg?.props?.source))?.[1])
  }

  expect(await size(wide())).toBe(16)
  expect(await size(PANE)).toBe(20)
})

test('chữ bấm được không sát mép nền hover, ở mọi màn và popup', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_goal', { title: 'Ra bản 1.0' })
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60, goalId: '1', subtasks: ['Lấy số liệu'] })
  await call($, 'add_task', { title: 'Học vẽ', bucket: 'someday' })
  await call($, 'log_time', { id: '2', from: '08:00', to: '08:30' })

  const ui = await $.ui.mount(wide())
  const check = async (at: string): Promise<void> => {
    const board = (await ui.find({ type: 'Client', key: 'board' })) === undefined ? null : await ui.drawn({ in: 'board' })
    expect([at, tightButtons(await ui.drawn()), tightButtons(board)]).toEqual([at, [], []])
  }

  for (const screen of ['today', 'week', 'board', 'calendar', 'focus', 'stats', 'plan-day', 'close-day', 'plan-week', 'review-week', 'drift', 'trash', 'settings']) {
    await ui.press({ key: `go-${screen}` })
    await check(screen)
  }

  await ui.press({ key: 'go-today' })
  const { card } = await boardIn(ui)
  await click(ui, grip(card('2')))
  await check('Chi tiết việc')
  await ui.press({ key: 'task-goal-open' })
  await check('Chi tiết mục tiêu')
  await ui.unmount()
})

test('mọi ô nhập đều không khung: Thêm việc, tên, ghi chú, subtask, tìm kiếm, Cài đặt', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_goal', { title: 'Ra bản 1.0' })
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60, goalId: '1' })

  const ui = await $.ui.mount(wide())
  const check = async (key: string): Promise<void> => {
    expect([key, await ui.find({ key })]).not.toEqual([key, undefined])
    expect([key, bareFields(await ui.drawn())]).toEqual([key, []])
  }

  await ui.press({ key: 'add' })
  await check('add-title')
  await ui.press({ key: 'shade' })

  const { card } = await boardIn(ui)
  await click(ui, grip(card('2')))
  await ui.press({ key: 'title-2-show' })
  await check('title-2')
  await ui.press({ key: 'note-2-show' })
  await check('note-2')
  await ui.press({ key: 'sub-add' })
  await check('sub-new-0')
  await ui.press({ key: 'shade' })

  await ui.press({ key: 'go-plan-day' })
  await check('wish')
  await ui.press({ key: 'go-settings' })
  await ui.press({ key: 'set-channels' })
  await check('channel-new-2')
  await ui.press({ key: 'set-claude' })
  await ui.press({ key: 'memory-add' })
  await check('memory-new-0')
  await ui.press({ key: 'job-new' })
  await check('job-prompt')
  await ui.unmount()
})

test('ô nhập cao dần theo chữ rồi thôi; đổi chiều cao không làm mất chữ; tên chỉ một dòng', async ($, on) => {
  engine(on, at(24, 9))
  await start($)

  const ui = await $.ui.mount(PANE)
  const rows = async (): Promise<unknown> => (await ui.find({ key: 'add-title' }))?.props?.rows
  const type = (text: string) => ui.input({ key: 'add-title', text, kind: 'change' })
  const long = 'chuẩn bị tài liệu cho buổi họp nhóm tuần sau '

  await ui.press({ key: 'add' })
  expect(await rows()).toBe(2)
  await type(long.repeat(3))
  expect(await rows()).toBe(3)
  await type(long.repeat(20))
  expect(await rows()).toBe(4)
  // Giá trị vẽ ra không đổi, nên app giữ nguyên chữ đang gõ.
  expect((await ui.find({ key: 'add-title' }))?.props?.value).toBe('')
  await type('Mua')
  expect(await rows()).toBe(2)

  await ui.input({ key: 'add-title', text: 'Mua quà\n  cho mẹ' })
  expect(await titles($)).toEqual(['Mua quà cho mẹ'])
  await ui.unmount()
})

test('mọi màu đều là mã app hiểu được, ở mọi màn', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_goal', { title: 'Ra bản 1.0' })
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60, goalId: '1' })
  await call($, 'add_task', { title: 'Học vẽ', bucket: 'someday' })

  const ui = await $.ui.mount(wide())
  for (const screen of ['today', 'week', 'board', 'calendar', 'focus', 'stats', 'plan-day', 'drift', 'settings']) {
    await ui.press({ key: `go-${screen}` })
    const board = (await ui.find({ type: 'Client', key: 'board' })) === undefined ? null : await ui.drawn({ in: 'board' })
    expect([screen, oddColors(await ui.drawn()), oddColors(board)]).toEqual([screen, [], []])
    expect([screen, blankButtons(await ui.drawn()), blankButtons(board)]).toEqual([screen, [], []])
  }

  // Lịch Tháng.
  await ui.press({ key: 'go-calendar' })
  await ui.press({ key: 'span' })
  await ui.press({ key: 'span-month' })
  expect(oddColors(await ui.drawn({ in: 'board' }))).toEqual([])
  await ui.unmount()
})

test('bấm ra ngoài popup thì đóng: cả chuỗi, riêng popup Thêm việc nằm chồng thì chỉ đóng nó', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_goal', { title: 'Ra bản 1.0' })
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60, goalId: '1' })

  const ui = await $.ui.mount(wide())
  const popups = async (): Promise<boolean> => (await ui.find({ key: 'shade' })) !== undefined
  const { card } = await boardIn(ui)

  // Chi tiết việc: phần nền là một nút nhìn thấy được, phủ hết pane; bấm là đóng.
  await click(ui, grip(card('2')))
  expect(blankButtons(await ui.drawn())).toEqual([])
  await ui.press({ key: 'shade' })
  expect(await popups()).toBe(false)

  // Từ việc mở sang bản ghi thời gian: bấm ra ngoài đóng cả hai.
  await click(ui, grip(card('2')))
  await ui.press({ key: 'task-more' })
  await ui.press({ key: 'task-logs' })
  await ui.press({ key: 'shade' })
  expect(await popups()).toBe(false)

  // Từ mục tiêu mở Thêm việc: lần đầu đóng Thêm việc, lần sau đóng mục tiêu.
  await ui.press({ key: 'go-week' })
  await ui.press({ key: 'goal-open-1' })
  await ui.press({ key: 'goal-popup-add' })
  expect(await ui.find({ key: 'add-title' })).toBeDefined()
  await ui.press({ key: 'shade' })
  expect(await ui.find({ key: 'add-title' })).toBe(undefined)
  expect(await popups()).toBe(true)
  await ui.press({ key: 'shade' })
  expect(await popups()).toBe(false)
  await ui.unmount()
})

test('bấm ra ngoài khi đang gõ dở thì lần mở sau còn chữ; đã lưu thì ô trống lại', async ($, on) => {
  engine(on, at(24, 9))
  await start($)

  const ui = await $.ui.mount(wide())
  const shown = async (): Promise<unknown> => (await ui.find({ key: 'add-title' }))?.props?.value

  await ui.press({ key: 'add' })
  await ui.input({ key: 'add-title', text: 'Mua quà 45p', kind: 'change' })
  await ui.press({ key: 'shade' })
  expect(await titles($)).toEqual([])

  await ui.press({ key: 'add' })
  expect(await shown()).toBe('Mua quà 45p')
  await ui.input({ key: 'add-title', text: 'Mua quà 45p' })
  expect((await call<Snapshot>($, 'today')).tasks).toMatchObject([{ title: 'Mua quà', planMinutes: 45 }])

  // Đã lưu rồi thì lần sau trống.
  await ui.press({ key: 'add' })
  expect(await shown()).toBe('')
  await ui.unmount()
})

test('Lịch: các kiểu xem, và Tháng bấm vào ngày thì mở ngày đó', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Họp', date: '2026-12-28', startAt: '10:00' })

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-calendar' })
  const days = async (): Promise<number> =>
    (await boardIn(ui)).lanes.filter(spot => spot.lane.kind === 'hours').length

  expect(await days()).toBe(7)
  await ui.press({ key: 'span' })
  await ui.press({ key: 'span-workweek' })
  expect(await days()).toBe(5)
  await ui.press({ key: 'span' })
  await ui.press({ key: 'span-month' })
  const cell = (await boardIn(ui)).lane('2026-12-28')
  expect(cell.rows.map(spot => [spot.row.time, spot.row.title])).toEqual([['10:00', 'Họp']])
  // Số ngày nằm giữa ô.
  await click(ui, { x: cell.x + cell.w / 2, y: cell.y + 0.5 })
  const { lanes } = await boardIn(ui)
  expect(lanes.filter(spot => spot.lane.kind === 'hours').map(spot => spot.lane.id)).toEqual([
    '2026-12-28',
  ])
  await ui.unmount()
})

test('không có vùng kéo thả (terminal, hay nó lỗi) thì vẽ thẻ thường, vẫn bấm được', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Gọi khách hàng', planMinutes: 30 })

  const ui = await $.ui.mount({ ...wide(), surface: 'terminal' })
  expect(await ui.find({ type: 'Client' })).toBe(undefined)
  await ui.press({ key: 'p1-check-1' })
  expect((await call<Snapshot>($, 'today')).tasks[0]?.isDone).toBe(true)
  await ui.press({ key: 'p1-check-1' })
  await ui.press({ key: 'p1-start-1' })
  await ui.unmount()
  expect((await call<Snapshot>($, 'today')).running?.id).toBe('1')
})

test('thanh phải: bấm biểu tượng đang mở thì đóng; pane hẹp thì không có', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Học vẽ', bucket: 'draft' })

  const ui = await $.ui.mount(wide())
  const sides = async (): Promise<string[]> =>
    (await boardIn(ui)).board.panels.filter(p => p.isSide === true).map(p => p.lanes[0]?.kind ?? '')

  expect(await sides()).toEqual(['hours'])
  await ui.press({ key: 'side-calendar' })
  expect(await sides()).toEqual([])
  await ui.press({ key: 'side-drift' })
  expect(await sides()).toEqual(['bucket'])

  // Vào Tập trung thì thanh trái thu lại.
  expect(await ui.find({ type: 'Text', text: /^Snow Rise$/ })).toBeDefined()
  await ui.press({ key: 'go-focus' })
  expect(await ui.find({ type: 'Text', text: /^Snow Rise$/ })).toBe(undefined)
  await ui.unmount()

  const narrow = await $.ui.mount(PANE)
  await narrow.press({ key: 'go-today' })
  expect(await narrow.find({ key: 'side-calendar' })).toBe(undefined)
  await narrow.unmount()
})

test('Tìm kiếm: không phân biệt dấu, tìm cả Lưu trữ', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Học vẽ', bucket: 'someday' })
  await call($, 'add_task', { title: 'Đọc sách' })

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'side-search' })
  expect(await ui.find({ key: 'find-card-1' })).toBe(undefined)
  await ui.input({ key: 'search', text: 'hoc ve', kind: 'change' })
  expect(await ui.find({ key: 'find-card-1' })).toBeDefined()
  expect(await ui.find({ key: 'find-card-2' })).toBe(undefined)
  await ui.unmount()

  const found = await call<{ tasks: object[] }>($, 'search', { text: 'doc' })
  expect(found.tasks).toMatchObject([{ title: 'Đọc sách', date: '2026-12-24' }])
})

// ---- Hoàn tác --------------------------------------------------------------

test('Hoàn tác đưa danh sách về trước lượt Claude ghi, rồi lùi tiếp từng bước của người dùng', async ($, on) => {
  engine(on, at(24, 9))
  await start($)

  const ui = await $.ui.mount(wide())
  for (const title of ['Tôi thêm 1', 'Tôi thêm 2']) {
    await ui.press({ key: 'add' })
    await ui.input({ key: 'add-title', text: title })
  }

  await call($, 'add_task', { title: 'Claude thêm 1' })
  await call($, 'add_task', { title: 'Claude thêm 2' })
  expect(await ui.find({ type: 'Text', text: /Claude đã thay đổi 2 mục/ })).toBeDefined()

  await ui.press({ key: 'undo' })
  await ui.press({ key: 'undo-all' })
  expect(await titles($)).toEqual(['Tôi thêm 1', 'Tôi thêm 2'])
  await ui.press({ key: 'undo' })
  expect(await titles($)).toEqual(['Tôi thêm 1'])
  await ui.press({ key: 'undo' })
  expect(await titles($)).toEqual([])
  expect(await ui.find({ key: 'undo' })).toBe(undefined)
  await ui.unmount()
})

// ---- Lưu trữ, ngày mới, lặp ------------------------------------------------

test('cất việc đang tập trung vào Lưu trữ thì timer dừng, thời gian còn nguyên', async ($, on) => {
  const clock = engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Học vẽ' })
  await call($, 'focus', { action: 'start', id: '1' })
  await clock.advance(5 * MINUTE)
  await call($, 'update_task', { id: '1', bucket: 'month' })

  const today = await call<Snapshot>($, 'today')
  expect(today.running).toBe(null)
  expect(today.tasks).toEqual([])
  expect((await call<Log>($, 'focus_log')).totalMinutes).toBe(5)
})

test('việc xong nằm ở ngày xong; việc quá hạn trong Lưu trữ hiện ké hôm nay', async ($, on) => {
  engine(
    on,
    at(24, 8),
    stored({
      tasks: [
        { id: '1', title: 'Đã xong hôm qua', isDone: true, createdAt: at(22, 8), doneAt: at(23, 15) },
        {
          id: '2',
          title: 'Quá hạn',
          isDone: false,
          createdAt: at(22, 8),
          date: null,
          bucket: 'soon',
          due: { date: '2026-12-23' },
        },
      ],
    }),
  )
  await start($)

  expect(await titles($, '2026-12-23')).toEqual(['Đã xong hôm qua'])
  expect((await call<Snapshot>($, 'today')).tasks).toMatchObject([
    { title: 'Quá hạn', plannedDate: null, bucket: 'soon' },
  ])
})

test('lặp lại: sinh các lần theo thứ, bỏ một lần, đổi qua ngày mới, và dừng', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Tổng kết', planMinutes: 15 })

  const ui = await $.ui.mount(wide())
  await click(ui, grip((await boardIn(ui)).card('1')))
  await ui.press({ key: 'task-more' })
  await ui.press({ key: 'task-repeat' })
  await ui.press({ key: 'rule-weekly' })
  await ui.press({ key: 'rule-day-1' })
  await ui.press({ key: 'rule-save' })

  // Thứ Năm (ngày của việc) và Thứ Hai.
  expect(await titles($, '2026-12-28')).toEqual(['Tổng kết'])
  expect(await titles($, '2026-12-31')).toEqual(['Tổng kết'])
  expect(await titles($, '2026-12-29')).toEqual([])

  await ui.press({ key: 'task-more' })
  await ui.press({ key: 'task-skip' })
  await ui.unmount()
  expect(await titles($)).toEqual([])

  const next = await call<Snapshot>($, 'today', { date: '2026-12-28' })
  const id = next.tasks[0]?.id
  expect(next.tasks[0]?.repeat).toBeDefined()
  await call($, 'set_repeat', { id, isStopped: true })
  expect(await titles($, '2026-12-31')).toEqual([])
})

test('quy tắc lặp theo tháng và năm: ngày 31, thứ cuối tháng, 29/2', () => {
  const days = (rule: Rule, from: string, keys: string[]): string[] =>
    keys.filter(key => isRuleDay(rule, from, key, [1, 2, 3, 4, 5]))

  // Tháng thiếu ngày 31 thì rơi vào ngày cuối tháng.
  expect(
    days({ kind: 'monthly', day: 31, every: 1 }, '2026-12-31', [
      '2026-11-30',
      '2026-12-31',
      '2027-01-30',
      '2027-01-31',
      '2027-02-28',
      '2027-04-30',
    ]),
  ).toEqual(['2026-12-31', '2027-01-31', '2027-02-28', '2027-04-30'])
  expect(
    days({ kind: 'monthly', day: 5, every: 2 }, '2026-12-05', ['2027-01-05', '2027-02-05']),
  ).toEqual(['2027-02-05'])
  // Thứ Sáu cuối cùng, và Thứ Hai thứ nhất.
  expect(
    days({ kind: 'nth', nth: 5, weekday: 5, every: 1 }, '2026-12-25', [
      '2027-01-22',
      '2027-01-29',
      '2027-02-26',
    ]),
  ).toEqual(['2027-01-29', '2027-02-26'])
  expect(
    days({ kind: 'nth', nth: 1, weekday: 1, every: 1 }, '2026-12-07', ['2027-01-04', '2027-01-11']),
  ).toEqual(['2027-01-04'])
  expect(
    days({ kind: 'yearly', month: 2, day: 29 }, '2024-02-29', [
      '2025-02-28',
      '2028-02-28',
      '2028-02-29',
    ]),
  ).toEqual(['2025-02-28', '2028-02-29'])
  expect(
    days({ kind: 'daily', every: 3 }, '2026-12-25', ['2026-12-27', '2026-12-28', '2026-12-31']),
  ).toEqual(['2026-12-28', '2026-12-31'])
  // Thứ Bảy không nằm trong lịch làm việc.
  expect(days({ kind: 'workdays' }, '2026-12-25', ['2026-12-26', '2026-12-28'])).toEqual([
    '2026-12-28',
  ])
})

test('nhân bản: nằm ngay dưới bản gốc, chưa xong, subtask làm lại từ đầu', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60, subtasks: ['Lấy số liệu'] })
  await call($, 'add_task', { title: 'Gửi thư' })
  const before = await call<Snapshot>($, 'today')
  await call($, 'update_subtask', {
    id: '1',
    subtaskId: before.tasks[0]?.subtasks?.[0]?.id,
    isDone: true,
  })

  const ui = await $.ui.mount(wide())
  await click(ui, grip((await boardIn(ui)).card('1')))
  await ui.press({ key: 'task-more' })
  await ui.press({ key: 'task-duplicate' })
  await ui.unmount()

  const { tasks } = await call<Snapshot>($, 'today')
  expect(tasks.map(t => t.title)).toEqual(['Viết báo cáo', 'Viết báo cáo', 'Gửi thư'])
  expect(tasks[1]?.planMinutes).toBe(60)
  expect(tasks[1]?.subtasks?.map(s => s.isDone)).toEqual([false])
  expect(tasks[1]?.subtasks?.[0]?.id === tasks[0]?.subtasks?.[0]?.id).toBe(false)
})

// ---- Mục tiêu --------------------------------------------------------------

test('mục tiêu: việc gắn vào, tổng thời gian, hoàn thành', async ($, on) => {
  const clock = engine(on, at(24, 9))
  await start($)
  await call($, 'add_goal', { title: 'Ra bản 1.0' })
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60, goalId: '1' })
  await call($, 'focus', { action: 'start', id: '2' })
  await clock.advance(20 * MINUTE)
  await call($, 'focus', { action: 'stop' })

  type Week = {
    goals: { id: string; isDone: boolean; planMinutes: number; actualMinutes: number }[]
    days: { date: string; actualMinutes: number }[]
  }
  const week = await call<Week>($, 'week')
  expect(week.goals[0]).toMatchObject({ planMinutes: 60, actualMinutes: 20, leftMinutes: 40 })
  expect(week.days[0]?.date).toBe('2026-12-21')
  expect(week.days[3]).toMatchObject({ date: '2026-12-24', actualMinutes: 20 })

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-week' })
  // Mở popup mục tiêu, lên kế hoạch cho nó vào ngày mai.
  await ui.press({ key: 'goal-open-1' })
  await ui.press({ key: 'goal-plan' })
  await ui.press({ key: 'goal-plan-2026-12-25' })
  expect(await titles($, '2026-12-25')).toHaveLength(1)
  await ui.press({ key: 'popup-close' })
  await ui.press({ key: 'goal-check-1' })
  await ui.unmount()
  expect((await call<Week>($, 'week')).goals[0]?.isDone).toBe(true)

  // Tuần sau không còn mục tiêu đã hoàn thành.
  expect((await call<Week>($, 'week', { date: '2026-12-28' })).goals).toEqual([])
})

// ---- Tool ------------------------------------------------------------------

test('Claude gửi tham số sai thì bị từ chối, không ghi nhầm vào hôm nay', async ($, on) => {
  engine(on, at(24, 9))
  await start($)

  for (const wrong of [
    { date: '2026-02-30' },
    { date: 'mai' },
    { bucket: 'sau' },
    { date: '2026-12-25', bucket: 'draft' },
    { goalId: '99' },
    { channel: 'Không có' },
    { priority: 'rất gấp' },
    { dueTime: '17:00' },
    { bucket: 'draft', startAt: '10:00' },
  ]) {
    const ran = await $.tool.call({ tool: 'mcp__snow-rise__add_task', title: 'Việc', ...wrong })
    expect([wrong, String(ran.result).startsWith('Error: ')]).toEqual([wrong, true])
  }

  expect((await call<Snapshot>($, 'today')).tasks).toEqual([])
})

test('Claude thêm đủ thuộc tính, ghi giờ đã làm, sửa subtask, khôi phục việc', async ($, on) => {
  engine(on, at(24, 12))
  await start($)
  await call($, 'add_task', {
    title: 'Viết báo cáo',
    channel: 'cá nhân',
    priority: 'high',
    dueDate: '2026-12-25',
    dueTime: '17:00',
    note: 'Bản nháp',
    subtasks: ['Lấy số liệu'],
    startAt: '14:00',
    planMinutes: 60,
  })
  expect((await call<Snapshot>($, 'today')).tasks[0]).toMatchObject({
    channel: 'Cá nhân',
    priority: 'high',
    due: '25/12 17:00',
    note: 'Bản nháp',
    startAt: '14:00',
    endAt: '15:00',
  })

  const sub = (await call<Snapshot>($, 'today')).tasks[0]?.subtasks?.[0]?.id
  await call($, 'update_subtask', { id: '1', subtaskId: sub, isDone: true })
  await call($, 'log_time', { id: '1', from: '09:00', to: '09:45' })
  const today = await call<Snapshot>($, 'today')
  expect(today.tasks[0]?.actualMinutes).toBe(45)
  expect(today.tasks[0]?.subtasks?.[0]?.isDone).toBe(true)

  // Không ghi giờ ở tương lai.
  const late = await $.tool.call({
    tool: 'mcp__snow-rise__log_time',
    id: '1',
    from: '13:00',
    to: '14:00',
  })
  expect(String(late.result)).toMatch(/^Error: /)

  const logId = (await call<Log>($, 'focus_log')).entries[0]?.logId
  expect((await call<Log>($, 'log_time', { logId, isDeleted: true })).totalMinutes).toBe(0)

  await call($, 'update_task', { id: '1', isDeleted: true })
  expect((await call<{ tasks: object[] }>($, 'trash')).tasks).toHaveLength(1)
  await call($, 'update_task', { id: '1', isDeleted: false })
  expect(await titles($)).toEqual(['Viết báo cáo'])
})

// ---- Cài đặt, phím tắt, nhắc -----------------------------------------------

test('phím tắt: tiến trình nền nhận đúng phím; gõ ở bảng ngoài thì việc vào kế hoạch', async ($, on) => {
  const clock = engine(on, at(24, 9))
  const { quick, say } = windows(on)
  await start($)
  expect(await until(async () => quick.sent.length > 0)).toBe(true)
  expect(quick.opened).toBe(1)
  expect(quick.sent[0]).toMatchObject({ keys: 'ctrl+alt+n', today: '2026-12-24' })

  const ui = await $.ui.mount(wide())
  say('quick', 'taken\r\n')
  await ui.press({ key: 'go-settings' })
  const isTaken = async (): Promise<boolean> =>
    (await ui.find({ type: 'Text', text: /Ứng dụng khác đang dùng phím này/ })) !== undefined
  await ui.press({ key: 'set-keys' })
  expect(await until(isTaken)).toBe(true)

  // Đổi sang Ctrl + Shift + K.
  await ui.press({ key: 'hotkey-alt' })
  await ui.press({ key: 'hotkey-shift' })
  await ui.press({ key: 'hotkey-key' })
  await ui.press({ key: 'hotkey-key-k' })
  expect(quick.sent.at(-1)).toMatchObject({ keys: 'ctrl+shift+k' })
  say('quick', 'on\r\n')
  expect(await until(async () => !(await isTaken()))).toBe(true)

  await ui.press({ key: 'hotkey-try' })
  expect(quick.sent.at(-1)).toEqual({ show: true })

  say('quick', 'add {"date":"2026-12-25","title":"Mua ')
  say('quick', 'quà 45p","channelId":"home","priority":"high"}\r\nadd hỏng\r\n')
  expect(await until(async () => (await titles($, '2026-12-25')).length === 1)).toBe(true)
  expect((await call<Snapshot>($, 'today', { date: '2026-12-25' })).tasks[0]).toMatchObject({
    title: 'Mua quà',
    planMinutes: 45,
    channel: 'Cá nhân',
    priority: 'high',
  })

  // Tắt phím thì tiến trình còn giữ khay; tắt cả khay thì nó thoát.
  await ui.press({ key: 'hotkey-toggle' })
  expect(quick.sent.at(-1)).toMatchObject({ keys: '', tray: true })
  await ui.press({ key: 'tray-toggle' })
  expect(quick.sent.at(-1)).toEqual({ quit: true })
  await clock.advance(1000)
  expect(quick.closed).toBe(1)
  await ui.unmount()
})

test('Cài đặt: giờ làm, ngày làm, channel', async ($, on) => {
  engine(on, at(24, 7))
  await start($)
  await call($, 'add_task', { title: 'Mua sắm', channel: 'Cá nhân' })

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-settings' })
  await ui.press({ key: 'hours-start' })
  await ui.press({ key: 'hours-start-480' })
  expect((await call<Snapshot>($, 'today')).tasks[0]?.startAt).toBe('08:00')

  await ui.press({ key: 'set-channels' })
  await ui.input({ key: 'channel-new-2', text: 'Học' })
  expect((await call<Snapshot>($, 'today')).channels).toEqual(['Công việc', 'Cá nhân', 'Học'])

  // Channel đang dùng: xoá thì chọn nơi nhận việc.
  await ui.press({ key: 'channel-home-delete' })
  await ui.press({ key: 'channel-home-to-work' })
  await ui.unmount()
  const today = await call<Snapshot>($, 'today')
  expect(today.channels).toEqual(['Công việc', 'Học'])
  expect(today.tasks[0]?.channel).toBe('Công việc')
})

test('nhắc việc tới giờ và chuông khi Thực tế chạm Kế hoạch', async ($, on) => {
  const clock = engine(on, at(24, 9, 30))
  const notes: string[] = []
  const sounds: unknown[] = []
  on('ui.notify', (_, e) => {
    notes.push(`${e.title}: ${e.text}`)

    return { value: { isSent: true } as never }
  })
  on('audio.play', (_, e) => {
    sounds.push(e)

    return { value: undefined }
  })
  await start($)
  await call($, 'add_task', { title: 'Họp nhóm', startAt: '10:00', planMinutes: 30 })
  await call($, 'add_task', { title: 'Đọc', planMinutes: 10 })

  await clock.advance(16 * MINUTE)
  expect(notes).toEqual(['Họp nhóm: 10:00–10:30 · sau 15 phút'])

  await call($, 'focus', { action: 'start', id: '2' })
  await clock.advance(9 * MINUTE)
  expect(sounds).toHaveLength(0)
  await clock.advance(2 * MINUTE)
  expect(sounds).toHaveLength(1)
})

// ---- Nghi thức -------------------------------------------------------------

test('quá giờ kết thúc thì hôm nay báo quá giờ, và lập kế hoạch là cho ngày mai', async ($, on) => {
  engine(on, at(24, 23))
  await start($)
  await call($, 'add_task', { title: 'Đọc tài liệu', planMinutes: 45 })

  const today = await call<Snapshot>($, 'today')
  expect(today.isPastShutdown).toBe(true)
  expect(today.overMinutes).toBe(45)

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-plan-day' })
  expect(await ui.find({ type: 'Text', text: /Ngày mai bạn muốn làm gì/ })).toBeDefined()

  // Hôm nay và ngày mai đứng cạnh nhau: kéo việc còn lại sang.
  const { card, lane } = await boardIn(ui)
  const tomorrow = lane('2026-12-25')
  await drag(ui, grip(card('1')), { x: tomorrow.x + 4, y: tomorrow.bodyY + 1 })
  await ui.press({ key: 'finish-plan-day' })
  await ui.unmount()

  expect(await titles($)).toEqual([])
  const next = await call<Snapshot>($, 'today', { date: '2026-12-25' })
  expect(next.tasks.map(t => [t.title, t.startAt])).toEqual([['Đọc tài liệu', '09:00']])
})

// ---- PiP -------------------------------------------------------------------

test('PiP hiện việc kế tiếp rồi việc đang tập trung, và không mở hai cửa sổ', async ($, on) => {
  engine(on, at(24, 9))
  const { pip } = windows(on)
  await start($)
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60 })
  expect(pip.opened).toBe(0)

  await call($, 'pip', { isOpen: true })
  await call($, 'pip', { isOpen: true })
  expect(pip.opened).toBe(1)
  expect(pip.sent.at(-1)).toMatchObject({ state: 'next', title: 'Viết báo cáo' })

  await call($, 'focus', { action: 'start', id: '1' })
  expect(pip.sent.at(-1)).toMatchObject({ state: 'focus', title: 'Viết báo cáo' })

  // Đóng rồi thì mod không gửi gì nữa.
  await call($, 'pip', { isOpen: false })
  await call($, 'update_task', { id: '1', isDone: true })
  expect(pip.sent.at(-1)).toMatchObject({ state: 'focus' })
})

test('PiP để mở từ phiên trước thì mở lại đúng chỗ, và bấm nút ở đó đổi được việc', async ($, on) => {
  engine(on, at(24, 9), { pip: { isOpen: true, x: 40, y: 60 } })
  const { pip, say } = windows(on)
  await start($)
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60 })
  expect(pip.opened).toBe(1)
  expect(pip.sent.at(-1)).toMatchObject({ x: 40, y: 60 })

  const isNow = (isTrue: (s: Snapshot) => boolean) =>
    until(async () => isTrue(await call<Snapshot>($, 'today')))

  // Một dòng có thể tới làm hai mẩu, và lệnh tới lúc Claude đang đọc.
  say('pip', 'sta')
  say('pip', 'rt 1\r\n')
  expect(await isNow(s => s.running?.id === '1')).toBe(true)
  say('pip', 'done 1\r\n')
  expect(await isNow(s => s.running === null && s.tasks[0]?.isDone === true)).toBe(true)
  expect(pip.sent.at(-1)).toMatchObject({ state: 'empty' })
})

test('PiP: dừng thì vẫn giữ việc vừa chạy, theo subtask đang chạy, xong thì sang dòng kế tiếp', async ($, on) => {
  engine(on, at(24, 9), { pip: { isOpen: true } })
  const { pip, say } = windows(on)
  await start($)
  await call($, 'add_task', { title: 'Trả lời tin nhắn', planMinutes: 15 })
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60, subtasks: ['Gom số liệu', 'Vẽ biểu đồ'] })
  const shows = (part: object) =>
    until(async () => {
      const last = pip.sent.at(-1) as Record<string, unknown> | undefined

      return Object.entries(part).every(([key, value]) => last?.[key] === value)
    })
  expect(await shows({ state: 'next', title: 'Trả lời tin nhắn', plan: '0:15' })).toBe(true)

  // Không nhảy về việc đầu danh sách khi dừng.
  say('pip', 'start 2\n')
  expect(await shows({ state: 'focus', title: 'Viết báo cáo', plan: '1:00' })).toBe(true)
  say('pip', 'stop\n')
  expect(await shows({ state: 'next', title: 'Viết báo cáo', row: '2' })).toBe(true)

  const [first] = (await call<Snapshot>($, 'today')).tasks.find(task => task.id === '2')?.subtasks ?? []
  say('pip', `start 2:${first?.id}\n`)
  expect(await shows({ state: 'focus', title: 'Gom số liệu', plan: '--:--' })).toBe(true)
  say('pip', `done 2:${first?.id}\n`)
  expect(await shows({ state: 'next', title: 'Vẽ biểu đồ' })).toBe(true)
})

test('PiP: bấm thẻ mở màn Tập trung với việc đó, bấm bánh răng mở Cài đặt', async ($, on) => {
  engine(on, at(24, 9), { pip: { isOpen: true } })
  const { say } = windows(on)
  await start($)
  await call($, 'add_task', { title: 'Trả lời tin nhắn', planMinutes: 15 })
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60 })

  const ui = await $.ui.mount(wide())
  say('pip', 'open 2\n')
  expect(await until(async () => textIn(await ui.find({ key: 'focus-open' })) === 'Viết báo cáo')).toBe(true)
  say('pip', 'settings\n')
  expect(await until(async () => (await ui.find({ key: 'focus-pip' })) !== undefined)).toBe(true)
  await ui.unmount()
})

test('không có vùng kéo thả: bấm đâu trên thẻ cũng mở việc, trừ vòng đánh dấu và nút ▶', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Viết báo cáo' })

  const ui = await $.ui.mount({ ...wide(), surface: 'terminal' })
  const card = JSON.stringify(await ui.find({ key: 'p1-open-1' }))

  // Nút mở việc ôm cả hàng channel, không ôm hai nút kia.
  expect(card).toMatch(/Công việc/)
  expect(card).not.toMatch(/check-1|start-1/)
  await ui.press({ key: 'p1-check-1' })
  expect((await call<Snapshot>($, 'today')).tasks[0]?.isDone).toBe(true)
  await ui.press({ key: 'p1-open-1' })
  expect(await ui.find({ key: 'title-1-show' })).toBeDefined()
  await ui.unmount()
})
