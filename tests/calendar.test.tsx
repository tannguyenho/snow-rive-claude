import { expect, test } from 'claude-code/testing'

import { mergeCalendars, planPush, readEvent } from '../hooks/google'
import { EMPTY, addTask } from '../hooks/model'
import {
  MINUTE,
  at,
  boardIn,
  call,
  click,
  drag,
  engine,
  google,
  start,
  stored,
  titles,
  wide,
  type Snapshot,
} from './kit'

const time = (day: number, hour: number, minute = 0) => ({
  dateTime: new Date(at(day, hour, minute)).toISOString(),
})

type Day = Snapshot & {
  events?: { title: string; from?: string; to?: string; isBusy?: boolean; isAllDay?: boolean }[]
}

// ---- Lịch Tháng ------------------------------------------------------------

test('Tháng: kéo một việc sang ngày khác, kéo từ thanh bên vào ngày, bấm ô trống thì thêm việc', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Họp', date: '2026-12-28', startAt: '10:00' })
  await call($, 'add_task', { title: 'Học vẽ', bucket: 'draft' })

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-calendar' })
  await ui.press({ key: 'span' })
  await ui.press({ key: 'span-month' })
  await ui.press({ key: 'side-drift' })

  const { lane, card, lanes } = await boardIn(ui)
  // Tháng 12/2026 trải từ 30/11 tới 03/01: năm hàng.
  expect(lanes.filter(spot => spot.lane.kind === 'cell')).toHaveLength(35)
  const row = lane('2026-12-28').rows[0]
  const to = lane('2026-12-30')
  await drag(ui, { x: (row?.x ?? 0) + 6, y: (row?.y ?? 0) + 0.5 }, { x: to.x + 5, y: to.y + 3 })
  const moved = await call<Snapshot>($, 'today', { date: '2026-12-30' })
  // Sang ngày khác thì timebox chưa diễn ra bị gỡ; giờ còn lại chỉ là dự kiến.
  expect(moved.tasks.map(t => [t.title, t.isFixed])).toEqual([['Họp', undefined]])

  const next = lane('2026-12-31')
  const own = card('2')
  await drag(ui, { x: own.x + 8, y: own.y + 0.6 }, { x: next.x + 5, y: next.y + 3 })
  expect(await titles($, '2026-12-31')).toEqual(['Học vẽ'])

  // Ngày đã qua thì ghi xong.
  const past = (await boardIn(ui)).lane('2026-12-21')
  const again = (await boardIn(ui)).lane('2026-12-31').rows[0]
  await drag(ui, { x: (again?.x ?? 0) + 6, y: (again?.y ?? 0) + 0.5 }, { x: past.x + 5, y: past.y + 3 })
  expect((await call<Snapshot>($, 'today', { date: '2026-12-21' })).tasks[0]?.isDone).toBe(true)

  await click(ui, { x: next.x + 8, y: next.y + next.h - 1 })
  await ui.input({ key: 'add-title', text: 'Dọn bàn' })
  expect(await titles($, '2026-12-31')).toEqual(['Dọn bàn'])
  await ui.unmount()
})

test('Tháng: ô chật thì "+n", bấm vào thì mở ngày; Hiện lịch ẩn được việc', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  for (let i = 1; i <= 9; i += 1) {
    await call($, 'add_task', { title: `Việc ${i}`, date: '2026-12-28' })
  }

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-calendar' })
  await ui.press({ key: 'span' })
  await ui.press({ key: 'span-month' })
  const cell = async () => (await boardIn(ui)).lane('2026-12-28')
  const before = await cell()
  expect(before.more).toBeGreaterThan(0)
  expect(before.rows.length + before.more).toBe(9)

  await ui.press({ key: 'calendars' })
  await ui.press({ key: 'calendars-snow' })
  expect((await cell()).rows).toEqual([])
  await ui.press({ key: 'calendars-snow' })

  const last = before.rows.at(-1)
  await click(ui, { x: before.x + 2, y: (last?.y ?? 0) + (last?.h ?? 0) + 0.4 })
  const { lanes } = await boardIn(ui)
  expect(lanes.filter(s => s.lane.kind === 'hours').map(s => s.lane.id)).toEqual(['2026-12-28'])
  await ui.unmount()
})

// ---- Giờ làm từng thứ ------------------------------------------------------

test('giờ riêng của một thứ: chỉ ngày đó đổi giờ dự kiến', async ($, on) => {
  engine(on, at(24, 7))
  await start($)
  await call($, 'add_task', { title: 'Đọc', date: '2026-12-26' })
  await call($, 'add_task', { title: 'Viết', date: '2026-12-25' })

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-settings' })
  await ui.press({ key: 'hours-own' })
  await ui.press({ key: 'hours-own-6' })
  await ui.press({ key: 'hours-6-start' })
  await ui.press({ key: 'hours-6-start-600' })
  await ui.unmount()

  // 26/12/2026 là Thứ Bảy.
  const saturday = await call<Snapshot & { workStart: string }>($, 'today', { date: '2026-12-26' })
  expect([saturday.workStart, saturday.tasks[0]?.startAt]).toEqual(['10:00', '10:00'])
  const friday = await call<Snapshot>($, 'today', { date: '2026-12-25' })
  expect(friday.tasks[0]?.startAt).toBe('09:00')

  await call($, 'set_hours', { weekday: 6, isCleared: true })
  const after = await call<Snapshot>($, 'today', { date: '2026-12-26' })
  expect(after.tasks[0]?.startAt).toBe('09:00')
})

// ---- Google ----------------------------------------------------------------

test('lịch Google: kết nối, giờ họp là giờ bận, bấm vào thì xem, ngắt thì xoá bản sao', async ($, on) => {
  engine(on, at(24, 8))
  google(on, {
    'Công ty': [
      { id: 'a', summary: 'Họp tuần', start: time(24, 9), end: time(24, 10), location: 'Phòng 3', htmlLink: 'https://www.google.com/calendar/event?eid=a', conferenceUrl: 'https://meet.google.com/x' },
      { id: 'b', summary: 'Đã từ chối', start: time(24, 10), end: time(24, 11), attendees: [{ self: true, responseStatus: 'declined' }] },
      { id: 'c', summary: 'Nghỉ lễ', start: { date: '2026-12-24' }, end: { date: '2026-12-25' } },
      { id: 'd', summary: 'Rảnh', start: time(24, 10), end: time(24, 11), transparency: 'transparent' },
    ],
    'Snow Rise': [],
  })
  await start($)
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60 })
  expect((await call<Day>($, 'today')).events).toBe(undefined)

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-settings' })
  await ui.press({ key: 'set-google' })
  await ui.press({ key: 'google-connect' })

  const today = await call<Day>($, 'today')
  expect(today.events).toEqual([
    { title: 'Nghỉ lễ', isAllDay: true },
    { title: 'Họp tuần', from: '09:00', to: '10:00', isBusy: true },
    { title: 'Rảnh', from: '10:00', to: '11:00', isBusy: false },
  ])
  // Việc né giờ họp, và giờ rảnh trừ giờ họp.
  expect(today.tasks[0]?.startAt).toBe('10:00')
  expect(today.freeMinutes).toBe(8 * 60 - 60 - 60)

  await ui.press({ key: 'go-calendar' })
  const lane = (await boardIn(ui)).lane('2026-12-24')
  expect(lane.lane).toMatchObject({ allDay: [{ title: 'Nghỉ lễ' }] })
  const meeting = lane.blocks.find(spot => spot.block.title === 'Họp tuần')
  await click(ui, { x: (meeting?.x ?? 0) + 2, y: (meeting?.y ?? 0) + 0.6 })
  expect(await ui.find({ type: 'Text', text: /Phòng 3/ })).toBeDefined()
  const links = await ui.findAll({ type: 'Link' })
  expect(links.map(link => (link.props as { href: string }).href)).toEqual([
    'https://meet.google.com/x',
    'https://www.google.com/calendar/event?eid=a',
  ])
  await ui.press({ key: 'popup-close' })

  // Kéo sự kiện không làm gì cả.
  await drag(ui, { x: (meeting?.x ?? 0) + 2, y: (meeting?.y ?? 0) + 0.6 }, { x: lane.x + 2, y: lane.bodyY + 14 })
  expect((await call<Day>($, 'today')).events).toHaveLength(3)

  // Ẩn lịch thì hết thấy, nhưng vẫn là giờ bận.
  await ui.press({ key: 'calendars' })
  await ui.press({ key: 'calendars-Công ty' })
  expect((await boardIn(ui)).lane('2026-12-24').blocks.map(s => s.block.title)).toEqual(['Viết báo cáo'])
  expect((await call<Day>($, 'today')).tasks[0]?.startAt).toBe('10:00')

  await ui.press({ key: 'go-settings' })
  await ui.press({ key: 'set-google' })
  await ui.press({ key: 'google-off' })
  await ui.unmount()
  const after = await call<Day>($, 'today')
  expect([after.events, after.tasks[0]?.startAt]).toEqual([undefined, '09:00'])
})

test('lịch Google: chưa có connector thì nói rõ; mất mạng thì giữ bản đang có', async ($, on) => {
  const clock = engine(on, at(24, 8))
  const { state } = google(on, {
    Riêng: [{ id: 'a', summary: 'Khám răng', start: time(24, 9), end: time(24, 10) }],
  })
  state.isMissing = true
  await start($)
  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-settings' })
  await ui.press({ key: 'set-google' })
  await ui.press({ key: 'google-connect' })
  expect(await ui.find({ type: 'Text', text: /chưa có connector Google Calendar/ })).toBeDefined()
  expect(await ui.find({ key: 'google-connect' })).toBeDefined()

  state.isMissing = false
  await ui.press({ key: 'google-connect' })
  expect((await call<Day>($, 'today')).events).toHaveLength(1)
  state.isDown = true
  await clock.advance(6 * MINUTE)
  expect((await call<Day>($, 'today')).events).toHaveLength(1)
  expect(await ui.find({ type: 'Text', text: /chưa trả lời/ })).toBeDefined()
  await ui.unmount()
})

test('đưa timebox lên lịch Snow Rise: tạo, dời theo app, theo Google khi dời hay xoá bên đó', async ($, on) => {
  engine(on, at(24, 8))
  const remote: (Record<string, unknown> & { id: string })[] = []
  const { writes } = google(on, { Riêng: [], 'Snow Rise': remote })
  await start($)
  await call($, 'add_task', { title: 'Viết báo cáo', planMinutes: 60, startAt: '10:00' })

  const ui = await $.ui.mount(wide())
  const sync = () => ui.press({ key: 'google-sync' })
  const startAt = async () => (await call<Snapshot>($, 'today')).tasks[0]
  await ui.press({ key: 'go-settings' })
  await ui.press({ key: 'set-google' })
  await ui.press({ key: 'google-connect' })
  // Chưa bật thì không ghi gì lên Google.
  await sync()
  expect(writes).toEqual([])

  await ui.press({ key: 'google-push' })
  expect(writes).toMatchObject([
    {
      tool: 'create_event',
      args: {
        calendarId: 'Snow Rise',
        summary: 'Viết báo cáo',
        startTime: '2026-12-24T10:00:00',
        endTime: '2026-12-24T11:00:00',
        notificationLevel: 'NONE',
      },
    },
  ])
  await sync()
  expect(writes).toHaveLength(1)

  await call($, 'update_task', { id: '1', startAt: '13:00' })
  await sync()
  expect(writes.at(-1)).toMatchObject({
    tool: 'update_event',
    args: { eventId: 'new1', startTime: '2026-12-24T13:00:00' },
  })

  // Dời bên Google thì app theo.
  const event = remote[0]
  if (event !== undefined) {
    event.start = time(24, 15)
    event.end = time(24, 16)
  }
  await sync()
  expect(await startAt()).toMatchObject({ startAt: '15:00', isFixed: true })
  expect(writes).toHaveLength(2)

  remote.splice(0)
  await sync()
  expect((await startAt())?.isFixed).toBe(undefined)
  expect(writes).toHaveLength(2)

  // Tắt thì gỡ khỏi Google, timebox trong app còn nguyên.
  await call($, 'update_task', { id: '1', startAt: '14:00' })
  await sync()
  expect(remote).toHaveLength(1)
  await ui.press({ key: 'google-push' })
  expect(remote).toHaveLength(0)
  expect(await startAt()).toMatchObject({ startAt: '14:00', isFixed: true })
  await ui.unmount()
})

test('danh sách bên Google đọc chưa hết thì không gỡ timebox nào', async () => {
  const now = at(24, 8)
  const d = {
    ...addTask(EMPTY, now, { title: 'A' }, { date: '2026-12-24' }, 600),
  }
  const box = d.tasks[0]?.boxes?.[0] ?? { from: 0, to: 0 }
  const pushed = { taskId: '1', eventId: 'x', title: 'A', ...box }
  const before = { ...d, google: { ...d.google, isPushing: true, pushed: [pushed] } }
  expect(planPush(before, [], false, now)).toMatchObject({ dropped: [], keep: [pushed] })
  expect(planPush(before, [], true, now)).toMatchObject({ dropped: [pushed], keep: [] })
})

test('đọc sự kiện hỏng hay đã huỷ thì bỏ qua; lịch mới thêm sau thì chưa được chọn', async () => {
  expect(readEvent({ id: 'a' }, 'c', '')).toBe(undefined)
  expect(readEvent({ id: 'a', status: 'cancelled', start: time(24, 9), end: time(24, 10) }, 'c', '')).toBe(undefined)
  const odd = readEvent({ id: 'a', start: time(24, 9), end: time(24, 10), htmlLink: 'javascript:alert(1)' }, 'c', '')
  expect([odd?.title, odd?.link]).toEqual(['(Không có tiêu đề)', undefined])
  const first = mergeCalendars([{ id: 'a', summary: 'A' }, { id: 's', summary: 'Snow Rise' }], [])
  expect(first.map(c => c.isOn)).toEqual([true, false])
  const next = mergeCalendars([{ id: 'a', summary: 'A' }, { id: 'b', summary: 'B' }], first)
  expect(next.map(c => [c.id, c.isOn])).toEqual([['a', true], ['b', false]])
})

test('nhắc sự kiện Google trước giờ, trừ sự kiện của lịch đang ẩn', async ($, on) => {
  const calendars = [{ id: 'c', name: 'C', color: '#6FA0F5', isOn: true }]
  const event = { id: '0-a', calendarId: 'c', title: 'Họp tuần', from: at(24, 10), to: at(24, 11) }
  const base = stored({ tasks: [] }).data as object
  const clock = engine(on, at(24, 9, 30), {
    data: {
      ...base,
      isWelcomed: true,
      google: { isOn: true, calendars, events: [event], syncedAt: at(24, 9, 30), isPushing: false, pushed: [] },
    },
  })
  const notes: string[] = []
  on('ui.notify', (_, e) => {
    notes.push(`${e.title}: ${e.text}`)

    return { value: { isSent: true } as never }
  })
  await start($)
  await clock.advance(15 * MINUTE + 1000)
  expect(notes).toEqual(['Họp tuần: 10:00–11:00 · sau 15 phút'])

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'toast-open' })
  expect(await ui.find({ type: 'Link' })).toBeDefined()
  await ui.unmount()
})

test('Lịch: nút ngày nói đang xem lúc nào, mở ra để chọn ngày hay quay lại', async ($, on) => {
  engine(on, at(24, 9))
  await start($)

  const ui = await $.ui.mount(wide())
  const label = async () => JSON.stringify(await ui.find({ key: 'home' }))
  const ids = async () =>
    (await boardIn(ui)).board.panels[0]?.lanes.map(lane => lane.id) ?? []

  await ui.press({ key: 'go-calendar' })
  expect(await label()).toMatch(/Tuần này/)
  await ui.press({ key: 'next' })
  expect(await label()).toMatch(/Tuần sau/)
  await ui.press({ key: 'next' })
  // Tuần nằm giữa hai tháng thì ghi đủ cả hai đầu.
  expect(await label()).toMatch(/04–10\/01/)
  await ui.press({ key: 'home' })
  await ui.press({ key: 'home-now' })
  expect(await label()).toMatch(/Tuần này/)
  expect(await ui.find({ key: 'home-now' })).toBe(undefined)

  await ui.press({ key: 'span' })
  await ui.press({ key: 'span-three' })
  expect(await ids()).toEqual(['2026-12-24', '2026-12-25', '2026-12-26'])
  await ui.press({ key: 'next' })
  expect(await ids()).toEqual(['2026-12-27', '2026-12-28', '2026-12-29'])

  await ui.press({ key: 'home' })
  await ui.press({ key: 'home-day-2026-12-10' })
  expect((await ids())[0]).toBe('2026-12-10')
  await ui.press({ key: 'span' })
  await ui.press({ key: 'span-month' })
  expect(await label()).toMatch(/Tháng 12, 2026/)
  await ui.unmount()
})

test('Lịch: phóng lưới giờ tới ba mức, kéo thả vẫn đúng giờ, và nhớ qua phiên sau', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_task', { title: 'Họp', startAt: '10:00', planMinutes: 60 })

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-calendar' })
  const small = (await boardIn(ui)).block('1').h
  const zoom = (key: string) => ui.press({ key, in: 'board' } as never)

  expect(await ui.find({ key: 'p0-zoom-minus', in: 'board' })).toBe(undefined)
  await zoom('p0-zoom-plus')
  await zoom('p0-zoom-plus')
  const { block, lane, board } = await boardIn(ui)
  expect(block('1').h).toBeGreaterThan(small * 2.9)
  expect(await ui.find({ key: 'p0-zoom-plus', in: 'board' })).toBe(undefined)

  const friday = lane('2026-12-25')
  const from = block('1')
  const noon = friday.bodyY + ((12 * 60 - board.hours.first) / 60) * board.hours.rows
  await drag(ui, { x: from.x + 2, y: from.y + 1 }, { x: friday.x + 3, y: noon + 1 })
  expect((await call<Snapshot>($, 'today', { date: '2026-12-25' })).tasks).toMatchObject([
    { title: 'Họp', startAt: '12:00' },
  ])
  await ui.unmount()

  await start($)
  const again = await $.ui.mount(wide())
  await again.press({ key: 'go-calendar' })
  expect((await boardIn(again)).board.hours.rows).toBe(board.hours.rows)
  await again.unmount()
})

test('Tháng: lưới sát mép, các tuần chia đều vừa một màn; đầy việc vẫn kéo thả được', async ($, on) => {
  const tasks = Array.from({ length: 155 }, (_, i) => ({
    id: String(i + 1),
    title: `Việc số ${i + 1} của tháng`,
    isDone: false,
    createdAt: at(1, 8),
    date: `2026-12-${String((i % 31) + 1).padStart(2, '0')}`,
    planMinutes: 30,
  }))
  engine(on, at(24, 9), stored({ tasks, nextId: 200 }))
  await start($)

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-calendar' })
  await ui.press({ key: 'span' })
  await ui.press({ key: 'span-month' })
  await ui.press({ key: 'side-toggle' })
  const { board, lanes } = await boardIn(ui)
  const cells = lanes.filter(spot => spot.lane.kind === 'cell')
  const last = cells.at(-1)

  expect(cells[0]?.x).toBe(0)
  expect(Math.round((last?.x ?? 0) + (last?.w ?? 0))).toBe(Math.round(board.width))
  expect(Math.abs((last?.y ?? 0) + (last?.h ?? 0) - board.minHeight) < 0.01).toBe(true)
  expect(await ui.find({ type: 'Text', text: 'T2', in: 'board' })).toBeDefined()
  await ui.unmount()
})

test('thanh phải: đầu riêng theo tab, nút đóng mở nhớ tab cũ, Mục tiêu lật theo tuần', async ($, on) => {
  engine(on, at(24, 9))
  await start($)
  await call($, 'add_goal', { title: 'Ra bản thử' })

  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-calendar' })
  await ui.press({ key: 'side-goals' })
  const head = async () => (await boardIn(ui)).board.panels.find(p => p.edge !== undefined)?.head

  expect(await head()).toMatchObject({ title: 'Mục tiêu tuần', progress: [0, 1] })
  await ui.press({ key: 'p1-next', in: 'board' } as never)
  expect((await head())?.subtitle).toMatch(/28/)

  await ui.press({ key: 'side-toggle' })
  expect(await head()).toBe(undefined)
  await ui.press({ key: 'side-toggle' })
  expect((await head())?.title).toBe('Mục tiêu tuần')

  // Việc của Hôm nay: nút lọc chuyển sang đầu thanh phải, không có hai nút.
  await ui.press({ key: 'side-today' })
  expect(await ui.findAll({ key: 'filter' })).toHaveLength(1)

  // Lưu trữ: hai nút lọc nằm dưới tên, và nút mở cả màn.
  await ui.press({ key: 'side-drift' })
  await ui.press({ key: 'drift-filter' })
  await ui.press({ key: 'drift-filter-home' })
  await ui.press({ key: 'drift-priorities' })
  await ui.press({ key: 'drift-priorities-high' })
  await ui.press({ key: 'open-drift' })
  expect(await ui.find({ key: 'side-drift' })).toBe(undefined)
  await ui.unmount()
})

test('thanh phải tách khỏi vùng chính bằng nền, vạch và bóng đổ', async ($, on) => {
  engine(on, at(24, 9))
  await start($)

  const ui = await $.ui.mount(wide())

  for (const key of ['side-goals', 'side-drift', 'side-calendar']) {
    await ui.press({ key })
    expect(JSON.stringify(await ui.drawn({ in: 'board' }))).toMatch(/"alt":"Bóng"/)
  }

  // Tìm kiếm có ô nhập nên vẽ ngoài vùng kéo thả, vẫn cùng một kiểu.
  await ui.press({ key: 'side-search' })
  expect(JSON.stringify(await ui.drawn()).split('"alt":"Bóng"')).toHaveLength(3)
  await ui.unmount()
})
