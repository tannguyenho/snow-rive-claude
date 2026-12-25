// Đồ dùng chung của các test: engine giả, cửa sổ giả, và tay kéo thả.

import { expect, mock } from 'claude-code/testing'
import type { On } from 'claude-code'
import type { Mounted, TestBody } from 'claude-code/testing'

import { layOut, type Board, type LaneSpot, type Spot } from '../hooks/lanes'

/** `$` của test: engine nhìn từ bên trên mọi mod. */
export type Engine = Parameters<TestBody>[0]

export const MINUTE = 60_000
/** Một giờ trong tháng 12/2026; 24/12 là Thứ Năm. */
export const at = (day: number, hour: number, minute = 0): number =>
  new Date(2026, 11, day, hour, minute).getTime()

export const PANE = {
  plugin: 'snow-rise',
  component: 'Pane',
  requestId: 'snow-rise-today',
  surface: 'desktop',
  props: {
    title: 'Snow Rise',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

export const wide = (columns = 180) =>
  ({
    ...PANE,
    props: { ...PANE.props, bodyColumns: columns, scroll: { offset: 0, bodyRows: 40 } },
  }) as const

/** Người dùng cũ chưa có việc nào: không gặp phần giới thiệu. */
const WELCOMED = {
  data: { tasks: [], logs: [], running: null, nextId: 1, isWelcomed: true },
}

/** Đứng thay cho engine bên dưới mod. */
export const engine = (
  on: On,
  now: number,
  entries: Record<string, unknown> = WELCOMED,
  /** Nơi ghi id của từng pane mod mở. */
  opened: string[] = [],
) => {
  const clock = mock.clock(on, { now })
  mock.store(on, entries)
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('tool.register', (_, e) => ({ value: { tool: `mcp__snow-rise__${e.name}` } }))
  on('ui.open', (_, e) => {
    opened.push(String(e.id))

    return { value: { isPlaced: true } }
  })
  on('ui.focus', () => ({}))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  return clock
}

export const start = ($: Engine) =>
  $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

export type Snapshot = {
  running: { id: string } | null
  date: string
  isPastShutdown: boolean
  overMinutes: number
  finishAt: string
  freeMinutes: number
  restUntil?: string
  channels: string[]
  tasks: {
    id: string
    title: string
    isDone: boolean
    startAt?: string
    endAt?: string
    isFixed?: boolean
    plannedDate?: string | null
    goalId?: string
    channel: string
    priority?: string
    due?: string
    note?: string
    repeat?: string
    subtasks?: { id: string; title: string; isDone: boolean }[]
    planMinutes: number
    actualMinutes: number
  }[]
}
export type Drift = { buckets: { bucket: string; tasks: { id: string; title: string }[] }[] }
export type Log = {
  totalMinutes: number
  entries: { logId?: string; title: string; from: string; to: string; minutes: number }[]
}

export const call = async <T,>($: Engine, tool: string, input: object = {}): Promise<T> => {
  const ran = await $.tool.call({ tool: `mcp__snow-rise__${tool}`, ...input })

  expect(typeof ran.result).toBe('string')
  expect(String(ran.result)).not.toMatch(/^Error/)

  return JSON.parse(ran.result as string) as T
}

/** Tên việc của một ngày, chưa xong trước, xong sau. */
export const titles = async ($: Engine, date?: string): Promise<string[]> =>
  (await call<Snapshot>($, 'today', date === undefined ? {} : { date })).tasks.map(t => t.title)

// Bộ test chạy trên một máy JS thật, nhưng kiểu của nó không khai hàm này.
declare const setTimeout: (run: (value?: unknown) => void, ms: number) => unknown

/** Chờ việc mod làm ở nền, đọc lại sau mỗi nhịp. */
export const until = async (isTrue: () => Promise<boolean>): Promise<boolean> => {
  for (let i = 0; i < 80; i += 1) {
    if (await isTrue()) {
      return true
    }

    await new Promise(resolve => setTimeout(resolve, 1))
  }

  return false
}

export type Ui = Mounted<'desktop', 'Pane'>

// ---- Kéo thả ---------------------------------------------------------------

/** Dữ liệu vùng kéo thả đang vẽ, và chỗ của từng thứ. */
export const boardIn = async (ui: Ui) => {
  const client = await ui.find({ type: 'Client', key: 'board' })
  const board = (client?.props as { props?: Board } | undefined)?.props

  if (board === undefined) {
    throw new Error('Không có vùng kéo thả')
  }

  const { lanes } = layOut(board)

  return {
    board,
    lanes,
    lane: (id: string): LaneSpot => {
      const found = lanes.find(spot => spot.lane.id === id)

      if (found === undefined) {
        throw new Error(`Không có làn ${id}: ${lanes.map(spot => spot.lane.id).join(', ')}`)
      }

      return found
    },
    card: (id: string): Spot => {
      const found = lanes.flatMap(spot => spot.cards).find(spot => spot.card.id === id)

      if (found === undefined) {
        throw new Error(`Không có thẻ ${id}`)
      }

      return found
    },
    block: (id: string): Spot => {
      const found = lanes.flatMap(spot => spot.blocks).find(spot => spot.block.taskId === id)

      if (found === undefined) {
        throw new Error(`Không có khối ${id}`)
      }

      return found
    },
  }
}

type Point = { x: number; y: number }

export const pointer = (ui: Ui, type: 'down' | 'move' | 'up', { x, y }: Point) =>
  ui.pointer({
    type,
    x: Math.floor(x),
    y: Math.floor(y),
    fine: { x, y },
    ...(type === 'move' ? {} : { button: 'left' as const }),
    in: 'board',
  })

/** Rê tới một điểm, không nhấn nút nào; `null` là rời khỏi vùng. */
export const hover = (ui: Ui, point: Point | null) =>
  ui.pointer({
    type: point === null ? 'leave' : 'move',
    x: Math.floor(point?.x ?? 0),
    y: Math.floor(point?.y ?? 0),
    ...(point === null ? {} : { fine: point }),
    in: 'board',
  })

/** Nhấn, kéo qua điểm giữa, thả. */
export const drag = async (ui: Ui, from: Point, to: Point) => {
  await pointer(ui, 'down', from)
  await pointer(ui, 'move', { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 })
  await pointer(ui, 'move', to)
  await pointer(ui, 'up', to)
}

export const click = async (ui: Ui, point: Point) => {
  await pointer(ui, 'down', point)
  await pointer(ui, 'up', point)
}

/** Một điểm trong thẻ, tránh nút tròn và nút ▶. */
export const grip = (spot: Spot): Point => ({ x: spot.x + spot.w / 2, y: spot.y + 0.6 })

// ---- Cửa sổ Windows giả ----------------------------------------------------

/** Đứng thay cho PiP và bảng thêm việc: ghi thứ mod gửi, và nói hộ người dùng. */
export const windows = (on: On) => {
  type Win = { sent: Record<string, unknown>[]; lines: string[]; opened: number; closed: number }
  const make = (): Win => ({ sent: [], lines: [], opened: 0, closed: 0 })
  const all: Record<string, Win> = { pip: make(), quick: make() }
  const wake = new Map<string, () => void>()
  const of = ({ argv }: { argv: readonly string[] }): string =>
    argv.some(arg => arg.endsWith('quick.ps1')) ? 'quick' : 'pip'

  on('process.open', (_, e) => {
    const win = all[of(e)]

    if (win !== undefined) {
      win.opened += 1
    }

    return { value: { pid: 1 } }
  })
  on('process.send', (_, e) => {
    all[of(e.subject)]?.sent.push(JSON.parse(e.text))

    return { value: undefined }
  })
  on('process.read', async (_, e) => {
    const name = of(e.subject)
    const lines = all[name]?.lines ?? []

    while (lines.length === 0) {
      await new Promise<void>(resolve => {
        wake.set(name, resolve)
      })
    }

    return { value: { stream: 'stdout' as const, text: lines.shift() ?? '' } }
  })
  on('process.close', (_, e) => {
    const win = all[of(e.subject)]

    if (win !== undefined) {
      win.closed += 1
    }

    return { value: undefined }
  })

  return {
    pip: all.pip as Win,
    quick: all.quick as Win,
    say: (name: 'pip' | 'quick', line: string) => {
      all[name]?.lines.push(line)
      wake.get(name)?.()
    },
  }
}

/** Dữ liệu cũ hay dựng sẵn, chỉ khai những gì test cần. */
export const stored = (data: { tasks: object[]; running?: object; nextId?: number }): Record<string, unknown> => ({
  data: { logs: [], running: null, nextId: 100, ...data },
})

/** Gõ một phím vào vùng kéo thả. */
export const key = (
  ui: Ui,
  name: string,
  held: { ctrl?: true; meta?: true; shift?: true } = {},
) => ui.key({ key: name, ...held, in: 'board' })

// ---- Google Calendar giả ---------------------------------------------------

export type RemoteEvent = Record<string, unknown> & { id: string }

/** Đứng thay cho connector: mỗi lịch một danh sách sự kiện, và nhớ mọi lần ghi. */
export const google = (on: On, calendars: Record<string, RemoteEvent[]>) => {
  const writes: { tool: string; args: Record<string, unknown> }[] = []
  const state = { isDown: false, isMissing: false }
  let nextId = 1

  on('tool.list', () => ({
    value: (state.isMissing ? [] : ['list_calendars', 'list_events', 'create_event']).map(name => ({
      name: `mcp__gcal__${name}`,
      description: '',
      mcp: true,
    })),
  }))
  on('mcp.call', (_, e) => {
    const { tool, args } = e as { tool: string; args: Record<string, unknown> }
    const reply = (value: unknown) => ({
      value: { content: [{ type: 'text', text: JSON.stringify(value) }], isError: false },
    })

    if (state.isDown) {
      return { value: { content: [{ type: 'text', text: 'offline' }], isError: true } }
    }

    if (tool === 'list_calendars') {
      return reply({ calendars: Object.keys(calendars).map(id => ({ id, summary: id })) })
    }

    const events = calendars[String(args.calendarId)] ?? []

    if (tool === 'list_events') {
      return reply({ events })
    }

    writes.push({ tool, args })
    const span = {
      summary: args.summary,
      start: { dateTime: args.startTime },
      end: { dateTime: args.endTime },
    }

    if (tool === 'create_event') {
      const event = { id: `new${nextId}`, ...span }
      nextId += 1
      events.push(event)

      return reply(event)
    }

    const at = events.findIndex(event => event.id === args.eventId)

    if (tool === 'delete_event') {
      events.splice(at, 1)
    } else {
      events[at] = { ...(events[at] as RemoteEvent), ...span }
    }

    return reply({})
  })

  return { writes, state }
}

/** Mọi chữ đang vẽ trong vùng kéo thả. */
export const drawnText = async (ui: Ui): Promise<string> => {
  const read = (node: unknown): string =>
    typeof node === 'string'
      ? `${node} `
      : Array.isArray(node)
        ? node.map(read).join('')
        : typeof node === 'object' && node !== null
          ? read((node as { children?: unknown }).children)
          : ''

  return read(await ui.drawn({ in: 'board' }))
}
