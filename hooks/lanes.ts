// Hình học của vùng kéo thả: thẻ nào nằm đâu, thả ở điểm này là thả vào chỗ nào.
// Dùng chung cho phía vẽ (board.tsx) và phía tính chiều cao (screens.tsx). Thuần.
// Đơn vị: ngang là cột (ch), dọc là hàng (lh).

export type Card = {
  id: string
  title: string
  plan: string
  actual?: string
  hour?: string
  channel: string
  color: string
  goal?: string
  goalId?: string
  priority?: { title: string; color: string }
  due?: { text: string; isLate: boolean }
  subtasks?: string
  /** Nhãn chỗ của việc: "Lưu trữ · Nháp", hay ngày của việc trong thẻ mục tiêu. */
  place?: string
  isRepeat?: true
  isDone?: true
  isRunning?: true
  canStart?: true
  /** Việc đã xong và lần lặp: Lưu trữ không nhận. */
  isStuck?: true
}

/** Sự kiện Google trên lưới giờ: chỉ đọc, `taskId` là id của sự kiện. */
export const EVENT_INDEX = -3
/** Bản ghi đã làm, không có timebox nào đi kèm. */
export const LOG_INDEX = -2

export type HourBlock = {
  taskId: string
  /** Timebox thứ mấy; -1 là timebox tạm, -2 là bản ghi đã làm, -3 là sự kiện Google. */
  index: number
  title: string
  from: number
  to: number
  color: string
  isFaint: boolean
  isStuck?: true
}

/** Một dòng trong ô của lịch Tháng: việc, hay sự kiện Google. */
export type MonthRow = {
  id: string
  title: string
  color: string
  time?: string
  /** Độ dài của việc; sự kiện thì không có. */
  plan?: string
  isEvent?: true
  isDone?: true
  isStuck?: true
}

export type Lane =
  | {
      kind: 'day'
      /** Ngày dạng YYYY-MM-DD. */
      id: string
      title: string
      subtitle: string
      total: string
      progress: [number, number]
      isPast: boolean
      /** Có nút lùi, tới một ngày: tab Hôm nay ở thanh bên. */
      hasSteps?: true
      open: Card[]
      done: Card[]
    }
  | {
      kind: 'bucket'
      id: string
      title: string
      mark: [string, string]
      isClosed: boolean
      open: Card[]
    }
  | {
      kind: 'goal'
      id: string
      title: string
      color: string
      state: 'new' | 'doing' | 'done'
      subtitle: string
      /** Màn Hôm nay: một dòng chữ trơn, không có thẻ. */
      isPlain?: true
      open: Card[]
      done: Card[]
    }
  | {
      kind: 'hours'
      id: string
      title: string
      day: string
      isPast: boolean
      now?: number
      hasSteps?: true
      /** Giờ làm việc của ngày này. */
      workStart: number
      shutdown: number
      /** Sự kiện cả ngày, nằm trên lưới giờ. */
      allDay: { id: string; title: string; color: string }[]
      blocks: HourBlock[]
    }
  | {
      /** Một ngày trong lịch Tháng. */
      kind: 'cell'
      id: string
      day: string
      isToday: boolean
      isPast: boolean
      /** Thuộc tháng bên cạnh. */
      isOther: boolean
      rows: MonthRow[]
    }

export type Panel = {
  /** Các làn cạnh nhau, chồng lên nhau, hay thành lưới bảy cột. */
  kind: 'row' | 'stack' | 'month'
  x: number
  width: number
  /** Từ mép trên của vùng tới nội dung; bỏ trống là sát mép. */
  top?: number
  /**
   * `isLabel`: chỉ một nhãn nhỏ ngang hàng dòng thêm việc, nút thêm nằm cuối. `hasSteps`: có
   * nút sang tuần trước, tuần sau.
   */
  head?: {
    title: string
    subtitle: string
    add?: string
    progress?: [number, number]
    /** Câu hiện khi chưa có làn nào. */
    empty?: string
    hasSteps?: true
    isLabel?: true
  }
  lanes: Lane[]
  isSide?: true
  /** Thanh phải của pane: mép trái của nó, nơi có vạch và bóng đổ. */
  edge?: number
}

export type Board = {
  width: number
  minHeight: number
  panels: Panel[]
  /** Trục giờ hiện từ giờ nào tới giờ nào, tính bằng phút; mỗi giờ cao `rows` hàng. */
  hours: { first: number; last: number; rows: number; zoom: number }
  /** Có popup đang mở: phím không tác động lên thẻ phía sau. */
  isCovered?: true
}

export type Spot = { x: number; y: number; w: number; h: number }
export type CardSpot = Spot & { card: Card; isDone: boolean; lines: number }
export type BlockSpot = Spot & { block: HourBlock }
export type RowSpot = Spot & { row: MonthRow }
export type LaneSpot = Spot & {
  lane: Lane
  panel: Panel
  /** Đầu danh sách thẻ, hay đầu lưới giờ. */
  bodyY: number
  cards: CardSpot[]
  blocks: BlockSpot[]
  rows: RowSpot[]
  /** Số dòng của ô tháng không đủ chỗ hiện. */
  more: number
}
export type Layout = { lanes: LaneSpot[]; height: number }

/** Một giờ thấp nhất mấy hàng: thấp nữa thì khối 30 phút không còn chỗ cho tên. */
const HOUR_MIN = 1.4
/** Từ vạch 24:00 tới đáy vùng. */
const HOURS_END = 0.6
/** Cột nhãn giờ, rộng 48 px. */
export const GUTTER = 6.3
export const LANE_GAP = 2.6
const CARD_GAP = 0.42
/** Dòng "+ Thêm việc", cao 34 px. */
export const ADD_ROW = 1.7
/** Tên ngày, ngày tháng, thanh tiến độ, dòng thêm việc. */
export const DAY_ADD = 3.8
const DAY_HEAD = DAY_ADD + ADD_ROW + CARD_GAP
/** Đầu cột của lịch: tên thứ, số ngày, rồi sự kiện cả ngày; thấp nhất 80 px. */
const HOURS_HEAD = 4
export const ALL_DAY_TOP = 2.95
/** Từ vạch dưới đầu cột tới vạch giờ đầu tiên. */
export const HOURS_GAP = 0.5
const BUCKET_HEAD = 2.1
/** Mỗi sự kiện cả ngày chiếm một hàng, tối đa năm; nhiều hơn thì hàng cuối là "+n". */
export const ALL_DAY_ROW = 1.15
export const ALL_DAY_MAX = 5
/** Lịch Tháng: hàng tên thứ, đầu ô, mỗi dòng, và ô thấp nhất. */
export const WEEKDAY_ROW = 1.1
const CELL_HEAD = 1.35
export const CELL_ROW = 1.08
const CELL_MIN = 5.6
/** Đầu một khối: nhãn nhỏ, tên kèm hàng nút lọc, hay tên, dòng phụ, thanh tiến độ và dòng thêm. */
export const headRows = (head: Panel['head']): number =>
  head === undefined
    ? 0
    : head.isLabel
      ? DAY_ADD + 1.3
      : head.add === undefined
        ? 3.6
        : DAY_ADD + ADD_ROW + 0.5
/** Từ bề rộng này thì thẻ có hai hàng: tên, rồi thuộc tính. */
const WIDE_CARD = 46

export const isWideCard = (width: number): boolean => width >= WIDE_CARD

/** Bề ngang ước của một từ ở chữ 14/500, px. */
const wordPx = (word: string): number =>
  [...word.normalize('NFD').replace(/\p{M}/gu, '')].reduce(
    (sum, char) =>
      sum +
      (/[ijltfr.,:;'|!()[\]I]/.test(char)
        ? 4.4
        : /[mwMW@%]/.test(char)
          ? 12
          : /\p{Lu}/u.test(char)
            ? 9.2
            : /[^\u0020-\u024f]/.test(char)
              ? 14
              : 7.8),
    0,
  )

/** Bề ngang ước của một dòng chữ 14/500, tính bằng cột. */
export const textWidth = (text: string): number =>
  text.split(' ').reduce((sum, word) => sum + wordPx(word) + 4, -4) / 7.6

/** Tên việc chiếm mấy hàng khi xuống dòng theo từ; tối đa ba. */
const titleLines = (title: string, columns: number): number => {
  const room = Math.max(48, columns * 7.6 * 0.96)
  let lines = 1
  let used = 0

  for (const word of title.split(' ')) {
    const w = wordPx(word)

    if (used > 0 && used + 4 + w > room) {
      lines += 1
      used = 0
    }

    // Từ dài hơn cả hàng thì bị bẻ.
    lines += Math.ceil(w / room) - 1
    used += (used > 0 ? 4 : 0) + (w % room)
  }

  return Math.min(3, lines)
}

export const hasTags = (card: Card): boolean =>
  card.goal !== undefined ||
  card.due !== undefined ||
  card.priority !== undefined ||
  card.subtasks !== undefined ||
  card.isRepeat === true ||
  card.place !== undefined

const sizeOf = (card: Card, width: number, isInGoal: boolean): { h: number; lines: number } => {
  if (isInGoal) {
    return { h: 1.5, lines: 1 }
  }

  if (isWideCard(width)) {
    const lines = titleLines(card.title, width - 18)

    return { h: 2.15 + lines, lines }
  }

  // Có giờ thì giờ và thời lượng một hàng, tên xuống hàng sau.
  const lines = titleLines(
    card.title,
    card.hour === undefined ? width - 4 - Math.max(4, card.plan.length + 2) : width - 3,
  )

  return { h: 2.5 + lines + (card.hour === undefined ? 0 : 1.1) + (hasTags(card) ? 1.05 : 0), lines }
}

const layCards = (
  cards: { card: Card; isDone: boolean }[],
  x: number,
  top: number,
  w: number,
  isInGoal: boolean,
): { spots: CardSpot[]; bottom: number } => {
  let y = top
  const spots = cards.map(({ card, isDone }) => {
    const { h, lines } = sizeOf(card, w, isInGoal)
    const spot = { x, y, w, h, card, isDone, lines }
    y += h + (isInGoal ? 0 : CARD_GAP)

    return spot
  })

  return { spots, bottom: y }
}

const listOf = (lane: Lane): { card: Card; isDone: boolean }[] =>
  lane.kind === 'hours' || lane.kind === 'cell'
    ? []
    : lane.kind === 'bucket'
      ? lane.isClosed
        ? []
        : lane.open.map(card => ({ card, isDone: false }))
      : [
          ...lane.open.map(card => ({ card, isDone: false })),
          ...lane.done.map(card => ({ card, isDone: true })),
        ]

/** Các khối chồng giờ thì chia cột cạnh nhau, khối bắt đầu sớm ở bên trái (FR-BL-33). */
const layBlocks = (
  blocks: HourBlock[],
  x: number,
  top: number,
  w: number,
  { first, rows }: Board['hours'],
): BlockSpot[] => {
  const sorted = [...blocks].sort((a, b) => a.from - b.from || b.to - a.to)
  const spots: BlockSpot[] = []
  let group: { block: HourBlock; column: number }[] = []
  let groupEnd = -1

  const flush = (): void => {
    const count = Math.max(1, ...group.map(item => item.column + 1))

    for (const { block, column } of group) {
      spots.push({
        block,
        x: x + 0.2 + (column * w * 0.92) / count,
        y: top + ((block.from - first) / 60) * rows,
        w: (w * 0.92) / count - 0.15,
        h: Math.max(0.3, ((block.to - block.from) / 60) * rows - 0.08),
      })
    }

    group = []
  }

  for (const block of sorted) {
    if (block.from >= groupEnd) {
      flush()
    }

    const taken = new Set(group.filter(item => item.block.to > block.from).map(i => i.column))
    let column = 0

    while (taken.has(column)) {
      column += 1
    }

    group.push({ block, column })
    groupEnd = Math.max(groupEnd, block.to)
  }

  flush()

  return spots
}

const headOf = (lane: Lane, allDay: number): number => {
  switch (lane.kind) {
    case 'day':
      return DAY_HEAD
    case 'hours':
      return Math.max(HOURS_HEAD, ALL_DAY_TOP + allDay * ALL_DAY_ROW + 0.1) + HOURS_GAP
    case 'cell':
      return CELL_HEAD
    case 'bucket':
      return BUCKET_HEAD
    case 'goal':
      return titleLines(lane.title, 24) + (lane.isPlain === true ? 0.3 : 1.6)
  }
}

const allDayOf = (panel: Panel): number =>
  Math.min(
    ALL_DAY_MAX,
    Math.max(0, ...panel.lanes.map(lane => (lane.kind === 'hours' ? lane.allDay.length : 0))),
  )

/** Một giờ cao mấy hàng để lưới giờ lấp đầy màn, khi chưa phóng. */
export const fitHours = (
  panels: Panel[],
  { first, last }: { first: number; last: number },
  height: number,
): number => {
  const tops = panels.flatMap(panel => {
    const lane = panel.lanes[0]

    return lane?.kind === 'hours'
      ? [(panel.top ?? 0) + headRows(panel.head) + headOf(lane, allDayOf(panel))]
      : []
  })
  const rows = (height - Math.max(0, ...tops) - HOURS_END) / ((last - first) / 60)

  return Math.max(HOUR_MIN, Math.floor(rows * 1000) / 1000)
}

/** Lưới tháng: bảy cột, các hàng tuần chia đều chiều cao còn lại, tới tận đáy. */
const layMonth = (board: Board, panel: Panel): LaneSpot[] => {
  const top = (panel.top ?? 0) + WEEKDAY_ROW
  const weeks = Math.ceil(panel.lanes.length / 7)
  const w = panel.width / 7
  const h = Math.max(CELL_MIN, (board.minHeight - top) / weeks)
  const room = Math.floor((h - CELL_HEAD - 0.1) / CELL_ROW)

  return panel.lanes.map((lane, i) => {
    const x = panel.x + (i % 7) * w
    const y = top + Math.floor(i / 7) * h
    const bodyY = y + CELL_HEAD
    const all = lane.kind === 'cell' ? lane.rows : []
    const shown = all.length > room ? all.slice(0, room - 1) : all

    return {
      lane,
      panel,
      x,
      y,
      w,
      h,
      bodyY,
      cards: [],
      blocks: [],
      rows: shown.map((row, at) => ({
        row,
        x: x + 0.4,
        y: bodyY + at * CELL_ROW,
        w: w - 0.8,
        h: CELL_ROW,
      })),
      more: all.length - shown.length,
    }
  })
}

export const layOut = (board: Board): Layout => {
  const { first, last, rows } = board.hours
  const lanes: LaneSpot[] = []
  let height = board.minHeight

  for (const panel of board.panels) {
    if (panel.kind === 'month') {
      const cells = layMonth(board, panel)
      lanes.push(...cells)
      height = Math.max(height, ...cells.map(cell => cell.y + cell.h))
      continue
    }

    const top = (panel.top ?? 0) + headRows(panel.head)
    const allDay = allDayOf(panel)
    const isHours = panel.lanes[0]?.kind === 'hours'
    const gutter = isHours ? GUTTER : 0
    const gap = isHours ? 0 : LANE_GAP
    const count = panel.lanes.length
    const width =
      panel.kind === 'stack' ? panel.width : (panel.width - gutter - gap * (count - 1)) / count
    let y = top

    panel.lanes.forEach((lane, index) => {
      const x = panel.kind === 'stack' ? panel.x : panel.x + gutter + index * (width + gap)
      const bodyY = y + headOf(lane, allDay)
      const isInGoal = lane.kind === 'goal'
      const { spots, bottom } = layCards(
        listOf(lane),
        isInGoal ? x + 1 : x,
        bodyY,
        isInGoal ? width - 1 : width,
        isInGoal,
      )
      const end =
        lane.kind === 'hours'
          ? bodyY + ((last - first) / 60) * rows + HOURS_END
          : lane.kind === 'bucket' && !lane.isClosed && spots.length === 0
            ? bodyY + (panel.isSide === true ? 1.2 : 0.8)
            : bottom + (isInGoal && spots.length > 0 ? 0.4 : 0)

      lanes.push({
        lane,
        panel,
        x,
        y,
        w: width,
        h: end - y,
        bodyY,
        cards: spots,
        blocks: lane.kind === 'hours' ? layBlocks(lane.blocks, x, bodyY, width, board.hours) : [],
        rows: [],
        more: 0,
      })
      height = Math.max(height, end + (lane.kind === 'hours' ? 0 : 1))

      if (panel.kind === 'stack') {
        y = end + 0.6
      }
    })
  }

  // Vừa một màn thì cao đúng bằng màn, để pane không cuộn vì lẻ vài pixel.
  const total = height > board.minHeight ? Math.ceil(height) : board.minHeight

  // Làn cạnh nhau thì cả cột nhận việc thả vào, tới tận đáy vùng.
  return {
    height: total,
    lanes: lanes.map(spot =>
      spot.panel.kind === 'row' ? { ...spot, h: total - spot.y } : spot,
    ),
  }
}

// ---- Bấm trúng gì ----------------------------------------------------------

export const isIn = (spot: Spot, x: number, y: number): boolean =>
  x >= spot.x && x < spot.x + spot.w && y >= spot.y && y < spot.y + spot.h

export type Hit =
  | { kind: 'card'; spot: CardSpot; lane: LaneSpot }
  | { kind: 'block'; spot: BlockSpot; isEdge: boolean }
  | { kind: 'hour'; lane: LaneSpot; minutes: number }
  | { kind: 'goal'; lane: LaneSpot }
  | { kind: 'row'; spot: RowSpot }
  /** Ô tháng: số ngày hay "+n" thì mở ngày đó, chỗ trống thì thêm việc. */
  | { kind: 'cell'; lane: LaneSpot; isOpen: boolean }
  | { kind: 'event'; id: string }

/** Phút ở hàng `y` của lưới giờ, bắt về bậc 5 phút. */
export const minutesAt = (
  board: Board,
  lane: LaneSpot,
  y: number,
  round: (n: number) => number = Math.round,
): number =>
  Math.min(
    board.hours.last,
    Math.max(
      board.hours.first,
      board.hours.first + round((((y - lane.bodyY) / board.hours.rows) * 60) / 5) * 5,
    ),
  )

/** Vùng nắm ở đáy khối: bên trong tối đa 8 px, bên dưới 6 px. */
const EDGE_INSIDE = 0.4
const EDGE_BELOW = 0.3

/** Sự kiện Google và bản ghi đã làm thì không co được. */
const canSize = ({ block }: BlockSpot): boolean => block.index >= -1

export const hitTest = (board: Board, layout: Layout, x: number, y: number): Hit | undefined => {
  for (const lane of layout.lanes) {
    const card = lane.cards.find(spot => isIn(spot, x, y))

    if (card !== undefined) {
      return { kind: 'card', spot: card, lane }
    }

    // Khối vẽ sau nằm trên. Vùng nắm để co vắt qua đáy khối, và nhường khối khác nằm ngay dưới.
    const blocks = [...lane.blocks].reverse()
    const block =
      blocks.find(spot => isIn(spot, x, y)) ??
      blocks.find(spot => canSize(spot) && isIn({ ...spot, h: spot.h + EDGE_BELOW }, x, y))

    if (block !== undefined) {
      return {
        kind: 'block',
        spot: block,
        isEdge: canSize(block) && y > block.y + block.h - Math.min(EDGE_INSIDE, block.h * 0.28),
      }
    }

    const row = lane.rows.find(spot => isIn(spot, x, y))

    if (row !== undefined) {
      return row.row.isEvent === true
        ? { kind: 'event', id: row.row.id }
        : { kind: 'row', spot: row }
    }

    if (lane.lane.kind === 'cell' && isIn(lane, x, y)) {
      const end = lane.bodyY + lane.rows.length * CELL_ROW

      return {
        kind: 'cell',
        lane,
        isOpen:
          (y < lane.bodyY && Math.abs(x - lane.x - lane.w / 2) < 2) ||
          (lane.more > 0 && y >= end && y < end + CELL_ROW),
      }
    }

    if (lane.lane.kind === 'hours' && isIn(lane, x, y) && y < lane.bodyY) {
      const { allDay } = lane.lane
      const top = lane.y + ALL_DAY_TOP
      const at = Math.floor((y - top) / ALL_DAY_ROW)
      const isMore = allDay.length > ALL_DAY_MAX && at === ALL_DAY_MAX - 1
      const event = y < top || isMore ? undefined : allDay[at]

      return event === undefined ? undefined : { kind: 'event', id: event.id }
    }

    if (lane.lane.kind === 'hours' && isIn(lane, x, y) && y >= lane.bodyY) {
      return { kind: 'hour', lane, minutes: minutesAt(board, lane, y, Math.floor) }
    }

    if (lane.lane.kind === 'goal' && isIn(lane, x, y)) {
      return { kind: 'goal', lane }
    }
  }

  return undefined
}

// ---- Thả vào đâu -----------------------------------------------------------

/** Thứ đang kéo: một việc (thẻ hay khối), hoặc một mục tiêu. */
export type Dragged = {
  id: string
  isGoal: boolean
  isStuck: boolean
  goalId?: string
}

export type Target =
  /** `after` là việc ngay trên chỗ thả; `null` là đầu nhóm. */
  | { kind: 'day'; date: string; after: string | null; isEnd: boolean }
  | { kind: 'bucket'; bucket: string; after: string | null; isEnd: boolean }
  | { kind: 'goal'; goalId: string }
  | { kind: 'goal-order'; after: string | null }
  | { kind: 'hour'; date: string; minutes: number }

export type Drop = {
  target: Target
  /** Vạch chèn, khung làn nhận việc, hay chỗ khối sẽ nằm. */
  mark: Spot & { kind: 'line' | 'frame' | 'block' }
}

export const findDrop = (
  board: Board,
  layout: Layout,
  x: number,
  y: number,
  dragged: Dragged,
  /** Từ con trỏ tới đỉnh khối, để khối không nhảy khi bắt đầu kéo. */
  grabRows = 0,
  blockMinutes = 30,
): Drop | undefined => {
  if (dragged.isGoal) {
    const goals = layout.lanes.filter(
      lane => lane.lane.kind === 'goal' && x >= lane.x && x < lane.x + lane.w,
    )
    const others = goals.filter(lane => lane.lane.id !== dragged.id)
    const above = others.filter(lane => lane.y + lane.h / 2 < y).at(-1)
    const first = goals[0]

    return first === undefined
      ? undefined
      : {
          target: { kind: 'goal-order', after: above?.lane.id ?? null },
          mark: {
            kind: 'line',
            x: first.x,
            y: above === undefined ? first.y - 0.3 : above.y + above.h + 0.2,
            w: first.w,
            h: 0.12,
          },
        }
  }

  const spot =
    layout.lanes.find(lane => isIn(lane, x, y)) ??
    // Khe giữa hai cột thuộc cột bên trái; khe giữa hai ngăn thuộc ngăn phía trên.
    layout.lanes.find(lane =>
      lane.panel.kind === 'row'
        ? x >= lane.x && x < lane.x + lane.w + LANE_GAP && y >= lane.y
        : x >= lane.x && x < lane.x + lane.w && y >= lane.y && y < lane.y + lane.h + 0.6,
    )

  if (spot === undefined) {
    return undefined
  }

  const { lane } = spot

  if (lane.kind === 'cell') {
    return {
      target: { kind: 'day', date: lane.id, after: null, isEnd: true },
      mark: { kind: 'frame', x: spot.x, y: spot.y, w: spot.w, h: spot.h },
    }
  }

  if (lane.kind === 'hours') {
    // Đang xem một ngày thì cả khối dừng ở 24:00; nhiều ngày thì khối được qua đêm.
    const room = spot.panel.lanes.length === 1 ? blockMinutes : 5
    const start = Math.max(
      board.hours.first,
      Math.min(board.hours.last - room, minutesAt(board, spot, y - grabRows)),
    )

    return {
      target: { kind: 'hour', date: lane.id, minutes: start },
      mark: {
        kind: 'block',
        x: spot.x + 0.2,
        y: spot.bodyY + ((start - board.hours.first) / 60) * board.hours.rows,
        w: spot.w * 0.92 - 0.15,
        h: Math.max(0.5, (blockMinutes / 60) * board.hours.rows - 0.08),
      },
    }
  }

  if (lane.kind === 'goal') {
    return lane.state === 'done' || dragged.goalId === lane.id
      ? undefined
      : {
          target: { kind: 'goal', goalId: lane.id },
          mark: { kind: 'frame', x: spot.x, y: spot.y, w: spot.w, h: spot.h },
        }
  }

  if (lane.kind === 'bucket' && dragged.isStuck) {
    return undefined
  }

  const open = spot.cards.filter(item => !item.isDone && item.card.id !== dragged.id)
  const last = open.at(-1)
  const above = open.filter(item => item.y + item.h / 2 < y).at(-1)
  const after = above?.card.id ?? null
  const isEnd = above === last

  if (lane.kind === 'day' && lane.isPast) {
    return {
      target: { kind: 'day', date: lane.id, after: null, isEnd: true },
      mark: { kind: 'frame', x: spot.x - 0.4, y: spot.bodyY - 0.3, w: spot.w + 0.8, h: 3 },
    }
  }

  return {
    target:
      lane.kind === 'day'
        ? { kind: 'day', date: lane.id, after, isEnd }
        : { kind: 'bucket', bucket: lane.id, after, isEnd },
    mark: {
      kind: 'line',
      x: spot.x,
      y: above === undefined ? spot.bodyY - CARD_GAP / 2 - 0.06 : above.y + above.h + CARD_GAP / 2 - 0.06,
      w: spot.w,
      h: 0.12,
    },
  }
}
