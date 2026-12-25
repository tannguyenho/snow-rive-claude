import { expect, test } from 'claude-code/testing'

import type { StatsView } from '../types'
import { csvOf, EVERYTHING, meetingsIn, rangeOf, statsOf } from '../hooks/numbers'
import { normalize } from '../hooks/model'
import { MINUTE, at, call, engine, start, until, wide, type Ui } from './kit'

const T = (id: string, title: string, planMinutes: number, date: string | null, more: object = {}) => ({
  id,
  title,
  planMinutes,
  date,
  isDone: false,
  createdAt: at(20, 9),
  channelId: 'work',
  ...more,
})
const L = (taskId: string, day: number, hour: number, minutes: number) => ({
  id: `${taskId}-${day}-${hour}`,
  taskId,
  title: `Việc ${taskId}`,
  startedAt: at(day, hour),
  endedAt: at(day, hour) + minutes * MINUTE,
})

/** Thứ Năm 24/12: tuần 21–27/12. */
const NOW = at(24, 18)
const seed = {
  tasks: [
    T('1', 'Viết báo cáo', 60, '2026-12-21', { isDone: true, doneAt: at(21, 11), goalId: '9' }),
    T('2', 'Xong mà quên bấm giờ', 30, '2026-12-22', { isDone: true, doneAt: at(22, 11) }),
    T('3', 'Dọn nhà', 45, '2026-12-26', { channelId: 'home' }),
    T('4', 'Còn dở từ hôm qua', 20, '2026-12-23', { priority: 'urgent' }),
    T('5', '=HYPERLINK("x")', 15, '2026-12-24', {
      isDone: true,
      doneAt: at(24, 10),
      series: { id: '40', date: '2026-12-24' },
    }),
    T('6', 'Để sau', 90, null, { bucket: 'draft' }),
  ],
  goals: [
    { id: '9', title: 'Ra bản 1.0', week: '2026-12-21', isDone: false, createdAt: 1, channelId: 'work' },
  ],
  logs: [L('1', 21, 9, 50), L('1', 22, 9, 40), L('5', 24, 9, 25), L('7', 24, 14, 10), L('8', 16, 9, 30)],
  trash: [{ task: T('7', 'Đã bỏ', 30, '2026-12-24', { channelId: 'home' }), at: at(24, 15) }],
  running: null,
  nextId: 50,
  isWelcomed: true,
}
const data = normalize(seed)
const WEEK = { from: '2026-12-21', to: '2026-12-27' }
const VIEW: StatsView = {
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
}

test('số liệu: việc xong không bấm giờ tính theo Kế hoạch, việc dở dồn về hôm nay', () => {
  const stats = statsOf(data, WEEK, EVERYTHING, 'channel', NOW)

  // 50 + 40 + 25 + 10 phút có bấm giờ, cộng 30 phút Kế hoạch của việc 2.
  expect([stats.actualMinutes, stats.planMinutes]).toEqual([155, 170])
  expect([stats.doneCount, stats.taskCount, stats.activeDays]).toEqual([3, 5, 3])
  expect(stats.steps.map(x => x.actualMinutes)).toEqual([50, 70, 0, 35, 0, 0, 0])
  expect(stats.steps.map(x => x.planMinutes)).toEqual([60, 30, 0, 35, 0, 45, 0])
  expect(stats.steps[3]?.parts).toEqual({ work: 25, home: 10 })
  expect(stats.channels.map(c => [c.title, c.count, c.planMinutes, c.actualMinutes])).toEqual([
    ['Công việc', 4, 125, 145],
    ['Cá nhân', 2, 45, 10],
  ])
  expect(stats.goals.map(g => [g.title, g.actualMinutes])).toEqual([
    ['Ra bản 1.0', 90],
    ['Không có mục tiêu', 65],
  ])
  // Chỉ việc xong có bấm giờ mới nói được đoán giờ lệch bao nhiêu.
  expect(stats.sizes).toEqual([
    { title: 'Tới 15p', count: 1, planMinutes: 15, actualMinutes: 25 },
    { title: '46p – 1g', count: 1, planMinutes: 60, actualMinutes: 90 },
  ])
})

test('số liệu: lọc theo channel, ưu tiên, loại việc và cuối tuần', () => {
  const of = (filter: object) => statsOf(data, WEEK, { ...EVERYTHING, ...filter }, 'channel', NOW)

  expect(of({ channels: ['home'] })).toMatchObject({ actualMinutes: 10, planMinutes: 45 })
  expect(of({ priorities: ['urgent'] })).toMatchObject({ actualMinutes: 0, planMinutes: 20 })
  expect(of({ kind: 'repeat' })).toMatchObject({ actualMinutes: 25, planMinutes: 15 })
  expect(of({ kind: 'once' }).planMinutes).toBe(155)

  const weekdays = of({ hasWeekend: false })
  expect([weekdays.steps.length, weekdays.planMinutes]).toEqual([5, 125])
})

test('khoảng ngày: tuần, tháng, quý, tự chọn; dài thì gộp theo tuần', () => {
  const day = '2026-02-10'

  expect(rangeOf({ ...VIEW, unit: 'week' }, day)).toEqual({ from: '2026-02-09', to: '2026-02-15' })
  expect(rangeOf({ ...VIEW, unit: 'month' }, day)).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  expect(rangeOf({ ...VIEW, unit: 'quarter' }, day)).toEqual({ from: '2026-01-01', to: '2026-03-31' })
  expect(rangeOf({ ...VIEW, unit: 'quarter' }, '2026-12-31')).toEqual({
    from: '2026-10-01',
    to: '2026-12-31',
  })
  expect(rangeOf({ ...VIEW, unit: 'range', from: '2026-12-24', to: '2026-12-20' }, day)).toEqual({
    from: '2026-12-20',
    to: '2026-12-24',
  })

  const quarter = statsOf(data, { from: '2026-10-01', to: '2026-12-31' }, EVERYTHING, 'channel', NOW)
  expect(quarter.isWeekly).toBe(true)
  expect(quarter.steps.length).toBe(14)
  expect(quarter.steps[0]).toMatchObject({ from: '2026-10-01', to: '2026-10-04' })
  expect(quarter.steps.reduce((all, x) => all + x.actualMinutes, 0)).toBe(quarter.actualMinutes)
  expect(quarter.groups.map(g => g.id)).toEqual(['work', 'home', 'gone'])
})

test('CSV: mỗi việc mỗi ngày một hàng, chữ giống công thức không chạy trong bảng tính', () => {
  const file = csvOf(data, WEEK, EVERYTHING, NOW)
  const lines = file.trim().split('\r\n')

  // Có dấu BOM thì Excel mới đọc đúng tiếng Việt.
  expect(file.charCodeAt(0)).toBe(0xfeff)
  expect(lines[0]).toBe(
    'Ngày,Việc,Channel,Mục tiêu,Ưu tiên,Loại việc,Kế hoạch (phút),Thực tế (phút),Đã xong',
  )
  expect(lines[1]).toBe('2026-12-21,Viết báo cáo,Công việc,Ra bản 1.0,Trung bình,Một lần,60,50,x')
  expect(lines).toContain(`2026-12-24,"'=HYPERLINK(""x"")",Công việc,,Trung bình,Lặp,15,25,x`)
  expect(lines.length).toBe(1 + 7)
})

test('họp trong khoảng: bỏ sự kiện cả ngày và lúc Rảnh', () => {
  const event = (id: string, from: number, to: number, more: object = {}) => ({
    id,
    calendarId: 'c',
    title: id,
    from,
    to,
    ...more,
  })
  const d = normalize({
    ...seed,
    google: {
      isOn: true,
      calendars: [{ id: 'c', name: 'Lịch', color: '#fff', isOn: true }],
      events: [
        event('a', at(22, 9), at(22, 10)),
        event('b', at(23, 14), at(23, 14, 30)),
        event('c', at(23, 0), at(24, 0), { isAllDay: true }),
        event('d', at(23, 16), at(23, 17), { isFree: true }),
        event('e', at(26, 9), at(26, 10)),
      ],
      syncedAt: NOW,
      isPushing: false,
      pushed: [],
    },
  })

  expect(meetingsIn(d, WEEK, true)).toEqual({ count: 3, minutes: 150 })
  expect(meetingsIn(d, WEEK, false)).toEqual({ count: 2, minutes: 90 })
})

const texts = async (ui: Ui): Promise<string[]> =>
  (await ui.findAll({ type: 'Text' })).map(node =>
    [(node as { children?: unknown }).children].flat().join(''),
  )

test('màn Số liệu: đổi khoảng ngày, lọc, đổi biểu đồ, xem bảng', async ($, on) => {
  engine(on, NOW, { data: seed })
  await start($)
  const ui = await $.ui.mount(wide())
  const has = async (text: string): Promise<boolean> => (await texts(ui)).includes(text)

  await ui.press({ key: 'go-stats' })
  expect(await has('21 – 27/12')).toBe(true)
  expect(await has('2:35')).toBe(true)

  await ui.press({ key: 'prev' })
  expect(await has('14 – 20/12')).toBe(true)
  await ui.press({ key: 'stats-when' })
  await ui.press({ key: 'stats-when-month' })
  expect(await has('01 – 31/12')).toBe(true)
  // ‹ › đi theo đúng cỡ của khoảng đang xem.
  await ui.press({ key: 'prev' })
  expect(await has('01 – 30/11')).toBe(true)
  await ui.press({ key: 'stats-when' })
  await ui.press({ key: 'stats-when-week' })
  expect(await has('21 – 27/12')).toBe(true)

  await ui.press({ key: 'stats-when' })
  await ui.press({ key: 'stats-day-2026-12-22' })
  await ui.press({ key: 'stats-day-2026-12-24' })
  expect(await has('22 – 24/12')).toBe(true)
  await ui.press({ key: 'next' })
  expect(await has('25 – 27/12')).toBe(true)
  await ui.press({ key: 'prev' })

  await ui.press({ key: 'stats-filter' })
  await ui.press({ key: 'stats-filter-home' })
  expect(await has('2:35')).toBe(false)
  await ui.press({ key: 'stats-filter-clear' })

  await ui.press({ key: 'stats-mode-both' })
  await ui.press({ key: 'stats-table' })
  expect(await has('T3 22/12')).toBe(true)
  await ui.unmount()
})

test('Xuất CSV: ghi vào Downloads, không đè tệp cũ', async ($, on) => {
  engine(on, NOW, { data: seed })
  const saved = new Map<string, string>([
    ['C:/me/Downloads/snow-rise-2026-12-21-den-2026-12-27.csv', 'của người dùng'],
  ])
  on('env.get', () => ({ value: 'C:\\me' }))
  on('fs.exists', (_, e) => ({ value: saved.has(e.path.replaceAll('\\', '/')) }))
  on('fs.write', (_, e) => {
    saved.set(e.path.replaceAll('\\', '/'), e.text)

    return { value: undefined }
  })
  await start($)
  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-stats' })
  await ui.press({ key: 'stats-csv' })
  expect(await until(async () => saved.size === 2)).toBe(true)
  expect(saved.get('C:/me/Downloads/snow-rise-2026-12-21-den-2026-12-27.csv')).toBe('của người dùng')
  expect(saved.get('C:/me/Downloads/snow-rise-2026-12-21-den-2026-12-27-2.csv')).toContain('Viết báo cáo')
  await ui.unmount()
})

test('Claude đọc số liệu của một khoảng qua tool stats', async ($, on) => {
  engine(on, NOW, { data: seed })
  await start($)
  const week = await call<{ actualMinutes: number; channels: { name: string }[]; days: unknown[] }>(
    $,
    'stats',
  )
  expect([week.actualMinutes, week.days.length, week.channels[0]?.name]).toEqual([155, 7, 'Công việc'])

  const home = await call<{ actualMinutes: number; from: string }>($, 'stats', {
    from: '2026-12-01',
    to: '2026-12-31',
    channel: 'Cá nhân',
  })
  expect(home).toMatchObject({ actualMinutes: 10, from: '2026-12-01' })

  const bad = await $.tool.call({ tool: 'mcp__snow-rise__stats', from: '2026-13-01' })
  expect(JSON.stringify(bad)).toContain('YYYY-MM-DD')
})
