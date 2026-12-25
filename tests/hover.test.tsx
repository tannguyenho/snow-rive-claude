import { expect, test } from 'claude-code/testing'

import {
  PANE,
  at,
  boardIn,
  call,
  click,
  engine,
  grip,
  start,
  wide,
  windows,
  type Engine,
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

// ---- Ngoài vùng kéo thả: hover do app áp dụng ------------------------------

/** Độ sáng 0 tới 255 của một màu `#`; trong suốt thì là nền bên dưới. */
const light = (color: unknown, ground: number): number => {
  const [, hex = '', alpha = 'ff'] = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(String(color)) ?? []

  if (hex === '') return ground

  const [r = 0, g = 0, b = 0] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16))
  const share = parseInt(alpha, 16) / 255

  return (0.3 * r + 0.59 * g + 0.11 * b) * share + ground * (1 - share)
}

/** Lớp trắng 7,5% app phủ lên mọi nút khi rê. */
const washed = (value: number): number => value * 0.925 + 19

const isScope = (node: Node): boolean => node.type === 'Box' && typeof node.props?.key === 'string'

/** Nút mà rê vào không đổi thấy được: thiếu hover riêng, trùng màu nghỉ, hay tối đi rồi bị phủ lại. */
const dullButtons = (tree: unknown): unknown[] => {
  const dull: unknown[] = []

  const walk = (node: Node, ground: number, scope: { node: Node; ground: number } | null): void => {
    if (node.type === 'Button' && node.props?.key !== 'shade') {
      // Phạm vi ở trong nút, hay bọc riêng nút này, hay là thẻ mà nút phủ kín.
      const isAlone =
        scope !== null &&
        (kids(scope.node).includes(node) ||
          all(scope.node).filter(({ type }) => type === 'Button').length === 1)

      if (![node, ...(isAlone ? [scope.node] : [])].some(from => isLit(from, scope?.ground ?? ground))) {
        dull.push(node.props?.key ?? node.props?.label)
      }
    }

    const own = light(node.props?.backgroundColor, ground)
    kids(node).forEach(child => walk(child, own, isScope(node) ? { node, ground } : scope))
  }

  const isLit = (node: Node, ground: number): boolean => {
    const { props = {}, hover: over = {} } = node
    const rest = light(props.backgroundColor, ground)
    const face = over.backgroundColor === undefined ? rest : light(over.backgroundColor, ground)
    const edge = light(over.borderColor, ground) - light(props.borderColor, ground)

    return (
      washed(face) - rest >= 24 ||
      (over.borderColor !== undefined && props.borderStyle !== undefined && edge >= 24) ||
      kids(node).some(child => isLit(child, rest))
    )
  }

  roots(tree).forEach(node => walk(node, 19, null))

  return dull
}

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

const look = async (ui: Ui, where: string): Promise<void> => {
  expect({ where, dull: dullButtons(await ui.drawn()) }).toEqual({ where, dull: [] })
}

/** Nhìn một chỗ, rồi mở từng menu đang có ở đó. */
const lookAll = async (ui: Ui, where: string): Promise<void> => {
  await look(ui, where)

  const keys = roots(await ui.drawn())
    .flatMap(all)
    .map(({ props }) => String(props?.key ?? ''))
    .filter(key => key.endsWith('-at'))
    .map(key => key.slice(0, -3))

  for (const key of new Set(keys)) {
    if ((await ui.find({ key })) !== undefined) {
      await ui.press({ key })
      await look(ui, `${where} › ${key}`)
      await ui.press({ key })
    }
  }
}

const SECTIONS = ['hours', 'new', 'google', 'channels', 'focus', 'reminders', 'keys', 'claude', 'data']

const SCREENS = [
  ['today', 'week', 'board'],
  ['calendar', 'focus', 'stats'],
  ['plan-day', 'close-day', 'plan-week'],
  ['review-week', 'drift', 'trash'],
]

for (const [name, mount] of [
  ['rộng', wide()],
  ['hẹp', PANE],
] as const) {
  for (const screens of SCREENS) {
    test(`rê vào nút nào cũng thấy đổi, pane ${name}: ${screens.join(', ')}`, async ($, on) => {
      engine(on, at(24, 9))
      windows(on)
      await seed($)
      const ui = await $.ui.mount(mount)

      for (const screen of screens) {
        await ui.press({ key: `go-${screen}` })
        await lookAll(ui, screen)
      }
      await ui.unmount()
    })
  }

  test(`rê vào nút nào cũng thấy đổi, pane ${name}: Cài đặt`, async ($, on) => {
    engine(on, at(24, 9))
    windows(on)
    await seed($)
    const ui = await $.ui.mount(mount)
    await ui.press({ key: 'go-settings' })

    for (const section of SECTIONS) {
      await ui.press({ key: `set-${section}` })
      await lookAll(ui, section)
    }
    await ui.unmount()
  })
}

test('rê vào nút nào cũng thấy đổi, ở mọi popup', async ($, on) => {
  engine(on, at(24, 9))
  windows(on)
  await seed($)
  const ui = await $.ui.mount(wide())
  const { card } = await boardIn(ui)
  await click(ui, grip(card('2')))
  await lookAll(ui, 'Chi tiết việc')
  await ui.press({ key: 'sub-add' })
  await look(ui, 'Chi tiết việc › subtask mới')
  await ui.press({ key: 'shade' })
  await ui.press({ key: 'add' })
  await lookAll(ui, 'Thêm việc')
  await ui.press({ key: 'shade' })
  await ui.press({ key: 'go-week' })
  await ui.press({ key: 'goal-open-1' })
  await lookAll(ui, 'Chi tiết mục tiêu')
  await ui.press({ key: 'shade' })
  await ui.press({ key: 'go-today' })
  await ui.press({ key: 'side-search' })
  await ui.input({ key: 'search', text: 'bao' })
  await lookAll(ui, 'Tìm kiếm')
  await ui.press({ key: 'go-settings' })
  await ui.press({ key: 'set-keys' })
  await ui.press({ key: 'open-keys' })
  await look(ui, 'Bảng phím tắt')
  await ui.unmount()
})
