import { expect, test } from 'claude-code/testing'

import {
  at,
  boardIn,
  call,
  drag,
  drawnText,
  engine,
  hover,
  pointer,
  start,
  wide,
  type Log,
  type Snapshot,
} from './kit'

const tall = (rows: number) => {
  const pane = wide()

  return { ...pane, props: { ...pane.props, scroll: { offset: 0, bodyRows: rows } } }
}

test('lưới giờ lấp đầy màn ở mọi chiều cao, ở màn Lịch và tab Lịch', async ($, on) => {
  engine(on, at(24, 9))
  await start($)

  for (const screen of ['go-calendar', 'go-today']) {
    for (const rows of [34, 48, 72]) {
      const ui = await $.ui.mount(tall(rows))
      await ui.press({ key: screen })
      const { board, lanes } = await boardIn(ui)
      const hours = lanes.find(spot => spot.lane.kind === 'hours')
      const end =
        (hours?.bodyY ?? 0) + ((board.hours.last - board.hours.first) / 60) * board.hours.rows
      await ui.unmount()

      expect(end).toBeLessThan(board.minHeight)
      expect(end).toBeGreaterThan(board.minHeight - 1)
    }
  }

  // Màn quá thấp thì một giờ vẫn đủ cao để đọc, và pane cuộn.
  const low = await $.ui.mount(tall(20))
  await low.press({ key: 'go-calendar' })
  expect((await boardIn(low)).board.hours.rows).toBeGreaterThan(1.3)
  await low.unmount()
})

test('kéo khối giờ: 5 phút đã ăn, nửa dưới của khối thấp vẫn là thân, cuối ngày không tràn', async ($, on) => {
  engine(on, at(24, 8))
  await start($)
  await call($, 'add_task', { title: 'Họp', startAt: '10:00', planMinutes: 30 })

  const ui = await $.ui.mount(tall(48))
  const task = async () => (await call<Snapshot>($, 'today')).tasks[0]
  const { board, block } = await boardIn(ui)
  const step = board.hours.rows / 12
  const spot = block('1')

  await drag(ui, { x: spot.x + 6, y: spot.y + 0.4 }, { x: spot.x + 6, y: spot.y + 0.4 + step })
  expect(await task()).toMatchObject({ startAt: '10:05', endAt: '10:35' })

  const low = (await boardIn(ui)).block('1')
  const y = low.y + low.h * 0.7
  await drag(ui, { x: low.x + 6, y }, { x: low.x + 6, y: y + step * 12 })
  expect(await task()).toMatchObject({ startAt: '11:05', endAt: '11:35', planMinutes: 30 })

  const last = (await boardIn(ui)).block('1')
  await drag(ui, { x: last.x + 6, y: last.y + 0.4 }, { x: last.x + 6, y: board.minHeight - 0.2 })
  expect(await task()).toMatchObject({ startAt: '23:30' })
  await ui.unmount()
})

test('đang kéo hay co khối giờ thì hiện giờ mới, kể cả khi dữ liệu đổi giữa chừng', async ($, on) => {
  const clock = engine(on, at(24, 8))
  await start($)
  await call($, 'add_task', { title: 'Họp', startAt: '10:00', planMinutes: 30 })

  const ui = await $.ui.mount(tall(48))
  const { board, block } = await boardIn(ui)
  const step = board.hours.rows / 12
  const spot = block('1')
  const x = spot.x + 6

  await pointer(ui, 'down', { x, y: spot.y + 0.4 })
  await pointer(ui, 'move', { x, y: spot.y + 0.4 + step * 3 })
  expect(await drawnText(ui)).toContain('10:15 – 10:45')
  await pointer(ui, 'move', { x, y: spot.y + 0.4 })
  await pointer(ui, 'up', { x, y: spot.y + 0.4 })

  const edge = spot.y + spot.h - 0.1
  await pointer(ui, 'down', { x, y: edge })
  await pointer(ui, 'move', { x, y: edge + step * 3 })
  expect(await drawnText(ui)).toContain('10:00 – 10:45')

  // Claude thêm một việc đúng lúc đang kéo.
  await clock.advance(1000)
  await call($, 'add_task', { title: 'Việc khác', startAt: '15:00' })
  expect(await drawnText(ui)).toContain('10:00 – 10:45')
  await pointer(ui, 'move', { x, y: edge + step * 6 })
  expect(await drawnText(ui)).toContain('10:00 – 11:00')
  await pointer(ui, 'up', { x, y: edge + step * 6 })
  expect((await call<Snapshot>($, 'today')).tasks[0]).toMatchObject({
    startAt: '10:00',
    endAt: '11:00',
    planMinutes: 60,
  })
  await ui.unmount()
})

test('kéo bản ghi đã làm trên lịch thì không sinh thêm timebox', async ($, on) => {
  engine(on, at(24, 12))
  await start($)
  await call($, 'add_task', { title: 'Đọc sách' })
  await call($, 'log_time', { id: '1', from: '09:00', to: '10:00' })
  await call($, 'update_task', { id: '1', isDone: true })

  const ui = await $.ui.mount(tall(48))
  const { board, block } = await boardIn(ui)
  const spot = block('1')
  await drag(
    ui,
    { x: spot.x + 6, y: spot.y + 0.6 },
    { x: spot.x + 6, y: spot.y + 0.6 + board.hours.rows * 3 },
  )
  expect((await call<Snapshot>($, 'today')).tasks[0]?.isFixed).toBe(undefined)
  expect((await call<Log>($, 'focus_log')).entries).toMatchObject([{ from: '09:00', to: '10:00' }])
  await ui.unmount()
})

test('đổi độ dài: nắm được cả ngay dưới đáy khối, với giờ đã đặt lẫn giờ dự kiến, và thấy vạch nắm', async ($, on) => {
  engine(on, at(24, 8))
  await start($)
  await call($, 'add_task', { title: 'Đã đặt giờ', startAt: '14:00', planMinutes: 30 })
  await call($, 'add_task', { title: 'Giờ dự kiến', planMinutes: 30 })

  // Tab Lịch của thanh phải ở màn thường: khối 30 phút chỉ cao cỡ 20 px.
  const ui = await $.ui.mount(tall(45))
  const task = async (id: string) =>
    (await call<Snapshot>($, 'today')).tasks.find(item => item.id === id)

  for (const id of ['1', '2']) {
    for (const [from, minutes] of [
      [0.25, 60],
      [-0.25, 45],
    ] as const) {
      const { board, block } = await boardIn(ui)
      const spot = block(id)
      const before = (await task(id))?.planMinutes ?? 0
      const start = { x: spot.x + 6, y: spot.y + spot.h + from }

      await hover(ui, { x: start.x, y: spot.y + 0.3 })
      const body = JSON.stringify(await ui.drawn({ in: 'board' })).match(/"#E6E6E6"/g)?.length
      await hover(ui, start)
      const edge = JSON.stringify(await ui.drawn({ in: 'board' })).match(/"#E6E6E6"/g)?.length
      expect({ id, from, isLit: (edge ?? 0) > (body ?? 0) }).toEqual({ id, from, isLit: true })

      await drag(ui, start, {
        x: start.x,
        y: start.y + ((minutes - before) / 60) * board.hours.rows,
      })
      expect({ id, from, plan: (await task(id))?.planMinutes }).toEqual({ id, from, plan: minutes })
    }
  }

  expect(await task('1')).toMatchObject({ startAt: '14:00', endAt: '14:45' })
  await ui.unmount()
})

test('hai khối sát nhau: đầu khối dưới vẫn là khối dưới, không phải mép khối trên', async ($, on) => {
  engine(on, at(24, 8))
  await start($)
  await call($, 'add_task', { title: 'Trên', startAt: '10:00', planMinutes: 30 })
  await call($, 'add_task', { title: 'Dưới', startAt: '10:30', planMinutes: 30 })

  const ui = await $.ui.mount(tall(45))
  const { board, block } = await boardIn(ui)
  const low = block('2')
  await drag(ui, { x: low.x + 6, y: low.y + 0.15 }, { x: low.x + 6, y: low.y + 0.15 + board.hours.rows })
  expect((await call<Snapshot>($, 'today')).tasks).toMatchObject([
    { id: '1', startAt: '10:00', endAt: '10:30' },
    { id: '2', startAt: '11:30', endAt: '12:00' },
  ])
  await ui.unmount()
})
