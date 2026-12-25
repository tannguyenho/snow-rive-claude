import { expect, test } from 'claude-code/testing'

import { DAY_ADD, type LaneSpot, type Spot } from '../hooks/lanes'
import {
  PANE,
  at,
  boardIn,
  call,
  click,
  drag,
  engine,
  google,
  grip,
  hover,
  start,
  wide,
  type Engine,
  type Snapshot,
  type Ui,
} from './kit'

type Node = {
  type: string
  props?: Record<string, unknown>
  hover?: Record<string, unknown>
  children?: (Node | string)[]
}

const kids = (node: Node): Node[] =>
  (node.children ?? []).filter((child): child is Node => typeof child === 'object' && child !== null)
const all = (node: Node): Node[] => [node, ...kids(node).flatMap(all)]
const roots = (tree: unknown): Node[] =>
  (Array.isArray(tree) ? tree : [tree]).filter(node => typeof node === 'object' && node !== null)

const seed = async ($: Engine): Promise<void> => {
  await start($)
  await call($, 'add_goal', { title: 'Ra bản 1.0' })
  await call($, 'add_task', {
    title: 'Viết báo cáo',
    planMinutes: 60,
    goalId: '1',
    subtasks: ['Lấy số liệu'],
    dueDate: '2026-12-24',
    priority: 'high',
    startAt: '10:00',
  })
  await call($, 'add_task', { title: 'Họp', planMinutes: 30 })
  await call($, 'add_task', { title: 'Học vẽ', bucket: 'someday' })
  await call($, 'log_time', { id: '2', from: '08:00', to: '08:30' })
}

// ---- Vùng kéo thả: mod tự theo con trỏ -------------------------------------

/** Phần tử đang vẽ có `key` này trong vùng kéo thả. */
const drawn = async (ui: Ui, key: string): Promise<Node | undefined> =>
  roots(await ui.drawn({ in: 'board' }))
    .flatMap(all)
    .find(node => node.props?.key === key)

/** Hình đang vẽ, không kể số hiệu engine cấp cho từng hàm. */
const sameAs = async (ui: Ui): Promise<string> =>
  JSON.stringify(await ui.drawn({ in: 'board' }), (key, value) => (key === 'press' ? undefined : value))

test('vùng kéo thả: không phần tử nào trông vào `hover`, vì app bỏ qua nó ở đây', async ($, on) => {
  engine(on, at(24, 9))
  await seed($)
  const ui = await $.ui.mount(wide())

  for (const screen of ['today', 'board', 'calendar', 'drift']) {
    await ui.press({ key: `go-${screen}` })
    const inert = roots(await ui.drawn({ in: 'board' }))
      .flatMap(all)
      .filter(node => node.hover !== undefined)
      .map(({ props }) => props?.key)
    expect({ screen, inert }).toEqual({ screen, inert: [] })
  }
  await ui.unmount()
})

test('rê vào thẻ: hiện vòng và "▶ 30p"; rời đi thì trở lại như cũ', async ($, on) => {
  engine(on, at(24, 9))
  await seed($)
  const ui = await $.ui.mount(wide())
  const rest = await sameAs(ui)
  const { card } = await boardIn(ui)

  await hover(ui, grip(card('4')))
  const lit = await drawn(ui, 'p1-card-4')
  expect(lit?.props?.borderColor).toBe('#3C3C3C')
  expect(JSON.stringify(lit)).toMatch(/"alt":"Bắt đầu"/)
  expect(JSON.stringify(await drawn(ui, 'p1-card-2'))).not.toMatch(/"alt":"Bắt đầu"/)

  // Nhích trong cùng một thẻ thì không vẽ khác đi.
  const same = await sameAs(ui)
  await hover(ui, { x: grip(card('4')).x + 1, y: grip(card('4')).y })
  expect(await sameAs(ui)).toBe(same)

  await hover(ui, null)
  expect(await sameAs(ui)).toBe(rest)
  await ui.unmount()
})

test('bấm chuột vào vòng đánh dấu, ▶ và dòng thêm việc: nút nằm dưới tấm phủ vẫn ăn', async ($, on) => {
  engine(on, at(24, 9))
  await seed($)

  for (const [mount, screen] of [
    [wide(), 'today'],
    [wide(), 'board'],
    [PANE, 'today'],
  ] as const) {
    const ui = await $.ui.mount(mount)
    await ui.press({ key: `go-${screen}` })
    const isWide = (spot: Spot): boolean => spot.w >= 46
    const checkAt = (spot: Spot) =>
      isWide(spot)
        ? { x: spot.x + 2.5, y: spot.y + 1.1 }
        : { x: spot.x + 2.4, y: spot.y + spot.h - 1.25 }
    const playAt = (spot: Spot) => ({ x: spot.x + spot.w - (isWide(spot) ? 3 : 2.9), y: spot.y + 1 })
    const state = async () =>
      (await call<Snapshot>($, 'today')).tasks.find(task => task.id === '4')

    await click(ui, checkAt((await boardIn(ui)).card('4')))
    expect([screen, (await state())?.isDone]).toEqual([screen, true])
    await click(ui, checkAt((await boardIn(ui)).card('4')))
    expect([screen, (await state())?.isDone]).toEqual([screen, false])

    await click(ui, playAt((await boardIn(ui)).card('4')))
    expect((await call<Snapshot>($, 'today')).running?.id).toBe('4')
    await ui.press({ key: `go-${screen}` })
    await click(ui, playAt((await boardIn(ui)).card('4')))
    expect((await call<Snapshot>($, 'today')).running).toBe(null)

    const day = (await boardIn(ui)).lane('2026-12-24')
    await click(ui, { x: day.x + day.w / 2, y: day.y + DAY_ADD + 0.8 })
    expect(await ui.find({ key: 'add-title' })).toBeDefined()
    await ui.press({ key: 'shade' })
    await ui.unmount()
  }
})

test('nhấn ở nút rồi kéo ra ngoài mới thả thì không tính là bấm', async ($, on) => {
  engine(on, at(24, 9))
  await seed($)
  const ui = await $.ui.mount(wide())
  const { card } = await boardIn(ui)
  const spot = card('4')
  await ui.pointer({ type: 'down', x: Math.floor(spot.x + 2.5), y: Math.floor(spot.y + 1.1), fine: { x: spot.x + 2.5, y: spot.y + 1.1 }, button: 'left', in: 'board' })
  await ui.pointer({ type: 'up', x: Math.floor(spot.x + 20), y: Math.floor(spot.y + 1), fine: { x: spot.x + 20, y: spot.y + 1 }, button: 'left', in: 'board' })
  expect((await call<Snapshot>($, 'today')).tasks.find(({ id }) => id === '4')?.isDone).toBe(false)
  expect(await ui.find({ key: 'shade' })).toBe(undefined)
  await ui.unmount()
})

test('nắm vào nhãn thời lượng hay vòng đánh dấu rồi rê thì vẫn kéo được thẻ', async ($, on) => {
  engine(on, at(24, 9))
  await seed($)
  const ui = await $.ui.mount(wide())
  await ui.press({ key: 'go-board' })
  const { card, lane } = await boardIn(ui)
  const spot = card('4')
  const to = lane('2026-12-25')
  await drag(ui, { x: spot.x + spot.w - 2.9, y: spot.y + 1 }, { x: to.x + 6, y: to.bodyY + 0.2 })
  const tomorrow = await call<Snapshot>($, 'today', { date: '2026-12-25' })
  expect(tomorrow.tasks.map(({ id }) => id)).toEqual(['4'])
  expect((await call<Snapshot>($, 'today')).running).toBe(null)
  await ui.unmount()
})

test('rê vào "Thêm việc" và "Thêm mục tiêu": nền và chữ đều sáng lên', async ($, on) => {
  engine(on, at(24, 9))
  await seed($)
  const ui = await $.ui.mount(wide())
  /** Màu chữ của nhãn, và nền của khung chứa nó. */
  const look = async (label: string) => {
    const box = roots(await ui.drawn({ in: 'board' }))
      .flatMap(all)
      .filter(node => node.type === 'Box' && JSON.stringify(node).includes(`"${label}"]`))
      .filter(node => node.props?.backgroundColor !== undefined)
      .at(-1)
    const text = box && all(box).find(node => node.type === 'Text' && node.children?.[0] === label)

    return { ground: box?.props?.backgroundColor, ink: text?.props?.color }
  }

  const { lane } = await boardIn(ui)
  const day = lane('2026-12-24')
  expect(await look('Thêm việc')).toEqual({ ground: '#212123', ink: '#A0A0A0' })
  await hover(ui, { x: day.x + 10, y: day.y + DAY_ADD + 0.8 })
  expect(await look('Thêm việc')).toEqual({ ground: '#2C2C2E', ink: '#E6E6E6' })

  const goal = (await boardIn(ui)).lanes.filter(spot => spot.lane.kind === 'goal').at(-1) as LaneSpot
  await hover(ui, { x: goal.x + 6, y: goal.y + goal.h + 1.1 })
  expect(await look('Thêm mục tiêu')).toEqual({ ground: '#303132', ink: '#E6E6E6' })
  await ui.unmount()
})

test('rê vào mọi thứ bấm được trong vùng kéo thả đều thấy đổi', async ($, on) => {
  engine(on, at(24, 9))
  google(on, { chinh: [{ id: 'le', summary: 'Nghỉ lễ', start: { date: '2026-12-24' }, end: { date: '2026-12-25' } }] })
  await seed($)
  const ui = await $.ui.mount(wide())
  const changes = async (what: string, point: { x: number; y: number }): Promise<void> => {
    await hover(ui, null)
    const rest = await sameAs(ui)
    await hover(ui, point)
    expect({ what, isLit: (await sameAs(ui)) !== rest }).toEqual({ what, isLit: true })
  }
  const inHead = (lane: LaneSpot, fromRight: number, down: number) => ({
    x: lane.x + lane.w - fromRight,
    y: lane.y + down,
  })

  const today = await boardIn(ui)
  const day = today.lane('2026-12-24')
  await changes('dòng thêm việc', { x: day.x + 10, y: day.y + DAY_ADD + 0.8 })
  await changes('vòng đánh dấu', { x: today.card('4').x + 2.5, y: today.card('4').y + 1.1 })

  await ui.press({ key: 'go-drift' })
  const drift = await boardIn(ui)
  const bucket = drift.lanes.find(({ lane }) => lane.kind === 'bucket') as LaneSpot
  await changes('dấu cộng của ngăn', inHead(bucket, 2.7, 0.85))
  await changes('tên ngăn', { x: bucket.x + 5, y: bucket.y + 0.85 })

  await ui.press({ key: 'go-calendar' })
  await ui.press({ key: 'span' })
  await ui.press({ key: 'span-week' })
  const week = await boardIn(ui)
  const block = week.block('2')
  await changes('khối giờ', { x: block.x + 2, y: block.y + 0.4 })
  const first = week.lanes.find(({ lane }) => lane.kind === 'hours') as LaneSpot
  await changes('nút phóng', { x: first.x - 3.15, y: first.y + 0.85 })

  // Chỗ trống trên lưới giờ thì không.
  await hover(ui, null)
  const rest = await sameAs(ui)
  await hover(ui, { x: first.x + 3, y: first.bodyY + first.h / 2 })
  expect(await sameAs(ui)).toBe(rest)

  await ui.press({ key: 'span' })
  await ui.press({ key: 'span-month' })
  const month = await boardIn(ui)
  const cell = month.lane('2026-12-28')
  await changes('ô tháng', { x: cell.x + 2, y: cell.y + cell.h - 0.5 })
  await changes('số ngày', { x: cell.x + cell.w / 2, y: cell.y + 0.6 })
  const row = month.lane('2026-12-24').rows[0] as Spot
  await changes('dòng trong ô tháng', { x: row.x + 3, y: row.y + 0.5 })

  await ui.press({ key: 'go-today' })
  await ui.press({ key: 'side-goals' })
  const goals = await boardIn(ui)
  const goal = goals.lanes.find(({ lane, panel }) => lane.kind === 'goal' && panel.isSide === true) as LaneSpot
  await changes('thẻ mục tiêu', { x: goal.x + goal.w - 2, y: goal.y + 0.4 })
  await changes('việc trong mục tiêu', grip(goal.cards[0] as Spot))
  await ui.unmount()
})
