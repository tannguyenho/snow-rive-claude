// Vùng kéo thả: chạy ngay trong khung hình nên theo kịp con trỏ. Không có `$` ở đây;
// mọi thay đổi được gửi về mod bằng `surface.post`, mod ghi rồi trả dữ liệu mới.

import type { ClientModule, ElementConstructor, RenderElement, SvgProps } from 'claude-code'

import { CIRCLE, COLOR, CORNER, mix, tint } from './colors'
import {
  SHADE_PX,
  checkCircle,
  dayDot,
  dots,
  icon,
  playMark,
  sideShade,
  slim,
  solidIcon,
  zigzag,
  type IconName,
} from './pictures'
import {
  ADD_ROW,
  DAY_ADD,
  ALL_DAY_MAX,
  ALL_DAY_ROW,
  ALL_DAY_TOP,
  CELL_ROW,
  EVENT_INDEX,
  LOG_INDEX,
  GUTTER,
  HOURS_GAP,
  WEEKDAY_ROW,
  findDrop,
  hasTags,
  headRows,
  hitTest,
  isWideCard,
  layOut,
  minutesAt,
  textWidth,
  type BlockSpot,
  type Board as BoardData,
  type Card,
  type CardSpot,
  type Drop,
  type HourBlock,
  type Lane,
  type LaneSpot,
  type Layout,
  type Panel,
  type RowSpot,
  type Spot,
  type Target,
} from './lanes'

/** Thứ con trỏ đang giữ, từ lúc nhấn tới lúc thả. */
type Press = {
  /** Chỗ nhấn, và từ góc trên trái của thẻ hay khối tới con trỏ. */
  x: number
  y: number
  grabX: number
  grabY: number
  isMoving: boolean
} & (
  | { kind: 'card'; card: Card; w: number; h: number; lines: number; isInGoal: boolean }
  | { kind: 'block'; block: HourBlock; w: number }
  | { kind: 'edge'; block: HourBlock; date: string }
  | { kind: 'hour'; date: string; from: number }
  | { kind: 'goal'; id: string; title: string; w: number }
  // Ba thứ này chỉ bấm được, không kéo.
  | { kind: 'event'; id: string }
  | { kind: 'log'; id: string }
  | { kind: 'cell'; date: string; isOpen: boolean; isPast: boolean }
)

/** Việc đang chọn: bấm chuột hay phím mũi tên. `index` có khi đang chọn một khối giờ. */
type Cursor = { column: string; id: string; index?: number }

type State = {
  press?: Press
  x: number
  y: number
  /** Vừa thả, chờ dữ liệu mới: giữ thẻ ở chỗ thả để không nháy về chỗ cũ. */
  dropped?: { board: BoardData; mark: Drop['mark']; press: Press; ticks: number }
  /** Số nhịp con trỏ đã ở mép, để cuộn sang ngày khác. */
  edgeTicks: number
  cursor?: Cursor
}

const TICK_MS = 120
/** Một cột và một hàng của app desktop, px. */
const CH = 7.6
const LH = 20
/** Tên và thanh tiến độ ở thanh phải lùi vào so với thẻ. */
const SIDE_INSET = 1.3
/**
 * Engine gỡ vùng này khi cây dài hơn 100.000 ký tự; chừa chỗ cho thẻ đang kéo và phần engine
 * ghi thêm.
 */
const ROOM = 80_000
/**
 * Thẻ vẽ gọn tới mức nào thì cả bảng vừa chỗ: 0 đủ, 1 thuộc tính thành một dòng chữ và bỏ nút ▶,
 * 2 chỉ còn vòng tròn và tên, 3 chỉ còn tên. Nhớ theo dữ liệu để lúc kéo không phải đo lại.
 */
type Level = 0 | 1 | 2 | 3
const levels = new WeakMap<BoardData, Level>()
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
/** Viền của việc đang chọn. */
const PICKED = COLOR.accent
/** Ở mép ngần này nhịp thì cuộn một ngày. */
const EDGE_TICKS = 5
const IDLE: State = { x: 0, y: 0, edgeTicks: 0 }

const round = (n: number): number => Math.round(n * 100) / 100
const pad = (n: number): string => String(n).padStart(2, '0')
const hour = (minutes: number): string => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`

const blockLength = (press: Press): number =>
  press.kind === 'block'
    ? press.block.to - press.block.from
    : press.kind === 'card'
      ? minutesOf(press.card.plan)
      : 30

/** "1g30" thành 90. */
const minutesOf = (plan: string): number => {
  const [, hours = '0', minutes = '0'] = /^(?:(\d+)g)?(?:(\d+)p?)?$/.exec(plan) ?? []

  return Number(hours) * 60 + Number(minutes) || 30
}

type EdgePress = Extract<Press, { kind: 'edge' }>

const isFixed = ({ kind }: Press): boolean => kind === 'event' || kind === 'log' || kind === 'cell'

const isSameBlock = (a: HourBlock, b: HourBlock): boolean =>
  a.taskId === b.taskId && a.index === b.index

const hoursOf = (layout: Layout, date: string): LaneSpot | undefined =>
  layout.lanes.find(spot => spot.lane.kind === 'hours' && spot.lane.id === date)

/** Giờ kết thúc mới khi co mép: mép đi đúng quãng con trỏ đã đi, không nhảy tới con trỏ. */
const endOf = (board: BoardData, lane: LaneSpot, { block, y }: EdgePress, at: number): number =>
  Math.max(
    block.from + 5,
    minutesAt(
      board,
      lane,
      lane.bodyY + ((block.to - board.hours.first) / 60) * board.hours.rows + at - y,
    ),
  )

/**
 * Chỗ con trỏ đang chỉ, gộp theo bước mà hình vẽ đổi. Trên lưới giờ là bậc 5 phút: con trỏ nhích
 * trong một bậc thì khỏi vẽ lại cả vùng, nên kéo không bị khựng.
 */
const aimOf = (board: BoardData, press: Press, x: number, y: number): string => {
  if (press.kind === 'edge' || press.kind === 'hour') {
    const lane = hoursOf(layOut(board), press.date)

    return lane === undefined
      ? ''
      : String(press.kind === 'edge' ? endOf(board, lane, press, y) : minutesAt(board, lane, y))
  }

  const target = dropOf(board, press, x, y)?.target

  return target?.kind === 'hour' ? `${target.date} ${target.minutes}` : `${round(x)} ${round(y)}`
}

const dropOf = (board: BoardData, press: Press, x: number, y: number): Drop | undefined => {
  const layout = layOut(board)

  return press.kind === 'card'
    ? findDrop(
        board,
        layout,
        x,
        y,
        {
          id: press.card.id,
          isGoal: false,
          isStuck: press.card.isStuck === true,
          ...(press.card.goalId === undefined ? {} : { goalId: press.card.goalId }),
        },
        0,
        blockLength(press),
      )
    : press.kind === 'block'
      ? findDrop(
          board,
          layout,
          x,
          y,
          { id: press.block.taskId, isGoal: false, isStuck: press.block.isStuck === true },
          press.grabY,
          blockLength(press),
        )
      : press.kind === 'goal'
        ? findDrop(board, layout, x, y, { id: press.id, isGoal: true, isStuck: false })
        : undefined
}

/** Một việc chọn được bằng phím, và cột của nó. */
type Item = { cursor: Cursor; lane: LaneSpot; spot: Spot; isDone: boolean }

/** Cột của một làn khi đi bằng phím: làn cạnh nhau, chồng làn, hay cột của lịch Tháng. */
const columnOf = (board: BoardData, { lane, panel, x, w }: LaneSpot): string => {
  const p = board.panels.indexOf(panel)

  return panel.kind === 'stack'
    ? `${p}`
    : panel.kind === 'row'
      ? `${p}:${lane.id}`
      : `${p}:${Math.round((x - panel.x) / w)}`
}

/** Mọi việc trên vùng chọn được bằng phím. */
const itemsOf = (board: BoardData): Item[] =>
  layOut(board).lanes.flatMap((lane): Item[] => {
    const column = columnOf(board, lane)

    return [
      ...lane.cards.map(spot => ({
        cursor: { column, id: spot.card.id },
        lane,
        spot,
        isDone: spot.isDone,
      })),
      ...lane.rows
        .filter(spot => spot.row.isEvent !== true)
        .map(spot => ({
          cursor: { column, id: spot.row.id },
          lane,
          spot,
          isDone: spot.row.isDone === true,
        })),
      ...lane.blocks
        .filter(spot => spot.block.index >= -1)
        .map(spot => ({
          cursor: { column, id: spot.block.taskId, index: spot.block.index },
          lane,
          spot,
          isDone: spot.block.isFaint,
        })),
    ]
  })

const isSame = (a: Cursor | undefined, b: Cursor): boolean =>
  a !== undefined && a.column === b.column && a.id === b.id && a.index === b.index

const middle = (spot: Spot): number => spot.y + spot.h / 2

/** Việc kế bên theo một hướng: lên xuống trong cột, trái phải sang cột có việc gần nhất. */
const stepFrom = (items: Item[], from: Item, key: string): Item | undefined => {
  if (key === 'up' || key === 'down') {
    const column = items
      .filter(item => item.cursor.column === from.cursor.column)
      .sort((a, b) => a.spot.y - b.spot.y || a.spot.x - b.spot.x)

    return column[column.indexOf(from) + (key === 'up' ? -1 : 1)]
  }

  const sign = key === 'left' ? -1 : 1
  const beside = items.filter(
    item =>
      item.cursor.column !== from.cursor.column && (item.lane.x - from.lane.x) * sign > 0.5,
  )
  const near = Math.min(...beside.map(item => Math.abs(item.lane.x - from.lane.x)))

  return beside
    .filter(item => Math.abs(item.lane.x - from.lane.x) < near + 0.5)
    .sort(
      (a, b) =>
        Math.abs(middle(a.spot) - middle(from.spot)) - Math.abs(middle(b.spot) - middle(from.spot)),
    )[0]
}

/** Alt + mũi tên: đổi chỗ với việc chưa xong ngay trên hay dưới. */
const swapTarget = (item: Item, isUp: boolean): Target | undefined => {
  const { lane } = item.lane
  const open = item.lane.cards.filter(spot => !spot.isDone).map(spot => spot.card.id)
  const at = open.indexOf(item.cursor.id)
  const to = isUp ? at - 1 : at + 1

  if (at < 0 || to < 0 || to >= open.length) {
    return undefined
  }

  const after = (isUp ? open[at - 2] : open[at + 1]) ?? null
  const isEnd = !isUp && to === open.length - 1

  return lane.kind === 'day' && !lane.isPast
    ? { kind: 'day', date: lane.id, after, isEnd }
    : lane.kind === 'bucket'
      ? { kind: 'bucket', bucket: lane.id, after, isEnd }
      : undefined
}

/** Chỗ mà phím N thêm việc vào: ngày hay ngăn đang chọn, không thì ngày đầu nhận được việc. */
const addPlace = (board: BoardData, from: Item | undefined): object | undefined => {
  const placeOf = ({ lane }: LaneSpot): object | null | undefined =>
    lane.kind === 'bucket'
      ? { bucket: lane.id }
      : lane.kind === 'goal'
        ? undefined
        : lane.isPast
          ? null
          : { date: lane.id }
  const own = from === undefined ? undefined : placeOf(from.lane)

  // Đang chọn việc của ngày đã qua thì N không có tác dụng.
  if (own === null) {
    return undefined
  }

  const { lanes } = layOut(board)
  const now = lanes.find(spot => spot.lane.kind === 'cell' && spot.lane.isToday)

  return (
    own ??
    placeOf(now ?? lanes.find(spot => placeOf(spot) != null) ?? (lanes[0] as LaneSpot)) ?? {
      bucket: 'draft',
    }
  )
}

/** Phím một chữ, và việc nó làm trên thẻ đang chọn. */
const ACTS: Record<string, object> = {
  t: { act: 'today' },
  d: { act: 'drift' },
  f: { act: 'focus' },
  delete: { act: 'delete' },
  1: { act: 'priority', level: 0 },
  2: { act: 'priority', level: 1 },
  3: { act: 'priority', level: 2 },
  4: { act: 'priority', level: 3 },
}

/**
 * Bảng phần tử của `Client` không ghi `Svg` vì terminal không có, nhưng desktop vẽ được. Vùng này
 * chỉ mở ở desktop (register.tsx).
 */
const Svg = 'Svg' as unknown as ElementConstructor<SvgProps>

const Board: ClientModule<BoardData, State> = (board, surface) => {
  const { Box, Button, Text } = surface.elements
  const layout = layOut(board)
  const state = surface.state ?? IDLE
  let level: Level = levels.get(board) ?? 0
  // Dữ liệu mới đã tới thì thẻ nằm đúng chỗ rồi, bỏ hình giữ chỗ.
  const dropped = state.dropped?.board === board ? state.dropped : undefined

  // ---- Con trỏ ----

  if (surface.state === undefined) {
    surface.setState(IDLE)
    surface.every(TICK_MS, () => {
      const now = surface.state ?? IDLE

      if (now.dropped !== undefined) {
        const ticks = now.dropped.ticks + 1
        surface.setState(
          ticks > 10 ? { ...now, dropped: undefined } : { ...now, dropped: { ...now.dropped, ticks } },
        )
      } else if (now.press?.isMoving === true && now.press.kind !== 'edge') {
        scrollAtEdge({ ...now, ...aims.get(surface) })
      }
    })
  }

  /** Giữ con trỏ ở mép trái hay phải của dải ngày thì xem thêm ngày. */
  const scrollAtEdge = (now: State): void => {
    const main = current().panels.find(panel => panel.kind === 'row' && panel.isSide !== true)
    const kind = now.press?.kind
    const step =
      main === undefined || kind === 'hour' || now.press === undefined || isFixed(now.press)
        ? 0
        : now.x < main.x + 1.5
          ? -1
          : now.x > main.x + main.width - 2 && now.x < main.x + main.width + 2
            ? 1
            : 0

    if (step === 0) {
      if (now.edgeTicks !== 0) {
        surface.setState({ ...now, edgeTicks: 0 })
      }

      return
    }

    if (now.edgeTicks + 1 >= EDGE_TICKS) {
      surface.post({ type: 'scroll', step })
      surface.setState({ ...now, edgeTicks: 0 })
    } else {
      surface.setState({ ...now, edgeTicks: now.edgeTicks + 1 })
    }
  }

  // Trình nghe và đồng hồ đăng ký một lần nhưng phải thấy dữ liệu mới nhất, nên mỗi lần
  // vẽ đặt lại trình nghe, còn đồng hồ đọc `held`.
  held.set(surface, board)
  const current = (): BoardData => (held.get(surface) as BoardData | undefined) ?? board

  surface.onPointer(event => {
    const x = event.fine?.x ?? event.x + 0.5
    const y = event.fine?.y ?? event.y + 0.5
    const now = surface.state ?? IDLE

    if (event.type === 'down' && (event.button === undefined || event.button === 'left')) {
      const press = pressAt(board, x, y)
      const cursor = cursorAt(board, x, y)
      surface.setState({
        ...IDLE,
        x,
        y,
        ...(press === undefined ? {} : { press }),
        ...(cursor === undefined ? {} : { cursor }),
      })
    } else if (event.type === 'move' && now.press !== undefined) {
      const isMoving = hasMoved(now.press, x, y)
      aims.set(surface, { x, y })

      if (
        isMoving &&
        (!now.press.isMoving || aimOf(board, now.press, x, y) !== aimOf(board, now.press, now.x, now.y))
      ) {
        surface.setState({ ...now, x, y, press: { ...now.press, isMoving } })
      }
    } else if (event.type === 'up' && now.press !== undefined) {
      release({ ...now.press, isMoving: hasMoved(now.press, x, y) }, x, y)
    }
  })

  const spotOf = (block: HourBlock): BlockSpot | undefined =>
    layout.lanes.flatMap(spot => spot.blocks).find(spot => isSameBlock(spot.block, block))

  /** Về trạng thái nghỉ, giữ việc đang chọn. */
  const rest = (patch: Partial<State> = {}): void => {
    const cursor = surface.state?.cursor
    surface.setState({ ...IDLE, ...(cursor === undefined ? {} : { cursor }), ...patch })
  }

  const release = (press: Press, x: number, y: number): void => {
    if (!press.isMoving) {
      rest()
      click(press)

      return
    }

    if (press.kind === 'event' || press.kind === 'log' || press.kind === 'cell') {
      rest()

      return
    }

    if (press.kind === 'edge' || press.kind === 'hour') {
      const lane = hoursOf(layout, press.date)
      const spot = press.kind === 'edge' ? spotOf(press.block) : undefined
      rest(
        spot === undefined
          ? {}
          : { x, y, dropped: { board, mark: { ...spot, kind: 'block' }, press, ticks: 0 } },
      )

      if (lane === undefined) {
        return
      }

      const at = minutesAt(board, lane, y)

      if (press.kind === 'edge') {
        surface.post({
          type: 'size',
          id: press.block.taskId,
          index: press.block.index,
          date: press.date,
          to: endOf(board, lane, press, y),
        })
      } else {
        const from = Math.min(press.from, at)
        surface.post({
          type: 'add',
          date: press.date,
          at: from,
          planMinutes: Math.max(5, Math.abs(at - press.from)),
        })
      }

      return
    }

    const drop = dropOf(board, press, x, y)

    if (drop === undefined) {
      rest()

      return
    }

    rest({ x, y, dropped: { board, mark: drop.mark, press, ticks: 0 } })
    surface.post({
      type: 'drop',
      id: press.kind === 'card' ? press.card.id : press.kind === 'block' ? press.block.taskId : press.id,
      ...(press.kind === 'block' ? { index: press.block.index } : {}),
      target: drop.target as Target,
    })
  }

  const click = (press: Press): void => {
    if (press.kind === 'card' || press.kind === 'log') {
      surface.post({ type: 'open', id: press.kind === 'card' ? press.card.id : press.id })
    } else if (press.kind === 'block' || press.kind === 'edge') {
      surface.post({ type: 'open', id: press.block.taskId })
    } else if (press.kind === 'goal') {
      surface.post({ type: 'open-goal', id: press.id })
    } else if (press.kind === 'event') {
      surface.post({ type: 'open-event', id: press.id })
    } else if (press.kind === 'hour') {
      surface.post({ type: 'add', date: press.date, at: press.from })
    } else if (press.isOpen) {
      surface.post({ type: 'open-day', date: press.date })
    } else if (!press.isPast) {
      surface.post({ type: 'add', date: press.date })
    }
  }

  // ---- Phím ----

  surface.onKey(event => {
    const now = surface.state ?? IDLE
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key

    if (board.isCovered === true || now.press?.isMoving === true) {
      return
    }

    const items = itemsOf(board)
    const { cursor } = now
    // Thẻ có thể đã sang cột khác: vẫn theo việc đó.
    const from =
      cursor === undefined
        ? undefined
        : (items.find(item => isSame(cursor, item.cursor)) ??
          items.find(item => item.cursor.id === cursor.id))

    if (event.ctrl === true) {
      if (key === 'z') {
        surface.post({ type: 'undo' })
      } else if (key === 'f') {
        surface.post({ type: 'search' })
      } else if (key === 'd' && from !== undefined) {
        surface.post({ type: 'press', act: 'duplicate', id: from.cursor.id })
      } else if (key >= '1' && key <= '5') {
        surface.post({ type: 'go', index: Number(key) - 1 })
      }

      return
    }

    if (key === '?') {
      surface.post({ type: 'keys' })
    } else if (key === 'n') {
      const place = addPlace(board, from)

      if (place !== undefined) {
        surface.post({ type: 'add', ...place })
      }
    } else if (key === 'up' || key === 'down' || key === 'left' || key === 'right') {
      if (event.meta === true) {
        const target = from === undefined ? undefined : swapTarget(from, key === 'up')

        if (from !== undefined && target !== undefined && (key === 'up' || key === 'down')) {
          surface.post({ type: 'drop', id: from.cursor.id, target })
        }

        return
      }

      const main = items.filter(item => item.lane.panel.isSide !== true)
      const next = from === undefined ? (main[0] ?? items[0]) : stepFrom(items, from, key)

      if (next !== undefined) {
        surface.setState({ ...now, cursor: next.cursor })
      } else if (key === 'left' || key === 'right') {
        surface.post({ type: 'scroll', step: key === 'left' ? -1 : 1 })
      }
    } else if (from !== undefined && key === 'return') {
      surface.post({ type: 'open', id: from.cursor.id })
    } else if (from !== undefined && (key === ' ' || key === 'space')) {
      const { lane } = from.lane

      // Lưu trữ, ngày đã qua và lịch Tháng không đánh xong bằng phím.
      if (lane.kind !== 'bucket' && lane.kind !== 'cell' && !(lane.kind === 'day' && lane.isPast)) {
        surface.post({ type: 'done', id: from.cursor.id, isDone: !from.isDone })
      }
    } else if (from !== undefined && ACTS[key] !== undefined) {
      surface.post({
        type: 'press',
        id: from.cursor.id,
        ...(from.cursor.index === undefined ? {} : { index: from.cursor.index }),
        ...ACTS[key],
      })
    }
  })

  // ---- Vẽ ----

  const moving = state.press?.isMoving === true ? state.press : undefined
  const drop = moving === undefined ? undefined : dropOf(board, moving, state.x, state.y)
  /** Thứ đang trên tay, tính cả lúc vừa thả mà dữ liệu mới chưa tới. */
  const inHand = moving ?? dropped?.press
  /** Việc đang kéo: chỗ cũ của nó mờ đi. */
  const liftedId =
    inHand?.kind === 'card' ? inHand.card.id : undefined

  const place = (spot: { x: number; y: number; w: number; h: number }) =>
    ({
      position: 'absolute',
      left: round(spot.x),
      top: round(spot.y),
      width: round(spot.w),
      height: round(spot.h),
    }) as const

  const fill = (
    spot: { x: number; y: number; w: number; h: number },
    color: string,
    border?: string,
  ): RenderElement => (
    <Box
      {...place(spot)}
      padding={0}
      backgroundColor={color}
      {...(border === undefined ? {} : { borderStyle: CORNER, borderColor: border })}
    />
  )

  /** Thiếu chỗ thì tự cắt chữ; thứ không được cắt thì bọc trong một `Box` có `flexShrink` 0. */
  const small = (text: string, color: string): RenderElement => (
    <Text size="caption" weight="medium" color={color} wrap="end">
      {text}
    </Text>
  )

  const drawing = (name: IconName, color: string, size = 13): RenderElement => (
    <Svg source={slim(icon(name, color, size))} alt={name} />
  )

  /**
   * Nút trong suốt nằm trên hình vẽ. Trong `Client`, nút chỉ được chứa chữ, `Text` và `Box`: có
   * một `Svg` là app desktop bỏ cả ruột nút rồi viết `label` ra. Nên hình nằm ngoài, dưới nút.
   */
  const cover = (
    key: string,
    label: string,
    data: object,
    width: number,
    height: number,
    [left, top]: [number, number] = [0, 0],
  ): RenderElement => (
    <Box position="absolute" top={top} left={left}>
      <Button key={key} label={label} plain onPress={() => surface.post({ ...data } as never)}>
        <Box width={width} height={height} padding={0} backgroundColor={COLOR.none} />
      </Button>
    </Box>
  )

  /** Hình nhỏ bấm được; vùng bấm rộng hơn hình một chút. */
  const spotButton = (
    key: string,
    label: string,
    data: object,
    size: number,
    picture: RenderElement,
  ): RenderElement => (
    <Box width={size / CH} height={size / LH} flexShrink={0}>
      {picture}
      {cover(key, label, data, (size + 8) / CH, (size + 6) / LH, [-4 / CH, -3 / LH])}
    </Box>
  )

  const check = (key: string, label: string, isDone: boolean, ring: string, data: object) =>
    spotButton(
      key,
      label,
      data,
      16,
      <Svg source={checkCircle(isDone, 16, ring)} alt={isDone ? 'Đã xong' : 'Chưa xong'} />,
    )

  const taskCheck = (card: Card, at: string): RenderElement =>
    check(
      `${at}check-${card.id}`,
      `${card.isDone === true ? 'Bỏ xong' : 'Xong'}: ${card.title}`,
      card.isDone === true,
      COLOR.faint,
      { type: 'done', id: card.id, isDone: card.isDone !== true },
    )

  const timer = (card: Card, at: string): RenderElement | null =>
    card.isRunning === true ? (
      spotButton(
        `${at}stop-${card.id}`,
        `Dừng: ${card.title}`,
        { type: 'stop' },
        14,
        drawing('pause', COLOR.green, 14),
      )
    ) : card.canStart === true && level === 0 ? (
      <Box display="none" hover={{ display: 'flex' }}>
        {spotButton(
          `${at}start-${card.id}`,
          `Bắt đầu: ${card.title}`,
          { type: 'start', id: card.id },
          14,
          <Svg source={playMark(COLOR.soft)} alt="Bắt đầu" />,
        )}
      </Box>
    ) : null

  /** Thời lượng, kèm nút bắt đầu khi rê vào thẻ. */
  const time = (card: Card, at: string): RenderElement => {
    const face = card.isRunning === true ? mix(COLOR.green, COLOR.card, 0.3) : COLOR.badge

    return (
      <Box flexShrink={0} alignItems="center" gap={0.8}>
        {timer(card, at)}
        <Box
          height={0.9}
          padding={0}
          paddingX={0.6}
          alignItems="center"
          borderStyle={CORNER}
          borderColor={face}
          backgroundColor={face}
        >
          <Text
            size="caption"
            weight="semibold"
            color={card.isRunning === true ? COLOR.green : COLOR.soft}
            tabular
          >
            {card.actual === undefined ? card.plan : `${card.actual} / ${card.plan}`}
          </Text>
        </Box>
      </Box>
    )
  }

  /** Dấu # mang màu của channel, tên thì xám. */
  const channel = (name: string, color: string): RenderElement => (
    <Box minWidth={0} gap={0.5}>
      <Text size="caption" weight="semibold" color={color}>
        #
      </Text>
      {small(name, COLOR.soft)}
    </Box>
  )

  /** Một thuộc tính của việc: biểu tượng rồi chữ. */
  const tagged = (mark: RenderElement, text: string, color: string): RenderElement => (
    <Box minWidth={0} alignItems="center" gap={0.4}>
      {mark}
      {small(text, color)}
    </Box>
  )

  /** Mục tiêu nhường chỗ trước, vì tên nó dài nhất. */
  const tags = (card: Card, hour?: string): RenderElement => {
    if (level > 0) {
      const words = [hour, card.place, card.priority?.title, card.due?.text, card.subtasks, card.goal]

      return small(
        words.filter(word => word !== undefined).join(' · '),
        card.due?.isLate === true ? COLOR.red : COLOR.faint,
      )
    }

    const fixed = [
      hour === undefined ? null : small(hour, COLOR.faint),
      card.place === undefined ? null : small(card.place, COLOR.faint),
      card.priority === undefined
        ? null
        : tagged(
            <Svg source={slim(solidIcon('flag', card.priority.color, 13))} alt="Ưu tiên" />,
            card.priority.title,
            COLOR.soft,
          ),
      card.due === undefined
        ? null
        : small(card.due.text, card.due.isLate ? COLOR.red : COLOR.soft),
      card.isRepeat === true ? drawing('repeat', COLOR.faint) : null,
      card.subtasks === undefined
        ? null
        : tagged(drawing('list', COLOR.faint), card.subtasks, COLOR.faint),
    ].filter(part => part !== null)

    return (
      <Box minWidth={0} alignItems="center" gap={1.1}>
        {fixed.length > 0 && (
          <Box flexShrink={0} alignItems="center" gap={1.1}>
            {fixed}
          </Box>
        )}
        {card.goal !== undefined &&
          tagged(drawing('target', COLOR.faint), card.goal, COLOR.faint)}
      </Box>
    )
  }

  const title = (card: Card, lines: number): RenderElement => (
    <Text
      weight="medium"
      color={card.isDone === true ? COLOR.faint : COLOR.ink}
      {...(card.isDone === true ? { strikethrough: true } : {})}
      maxLines={lines}
    >
      {card.title}
    </Text>
  )

  /**
   * Đệm của thẻ. Trong `Client`, một đơn vị đệm hay khoảng cách theo chiều dọc là cả dòng 20 px,
   * gấp đôi ở ngoài.
   */
  const inset = (w: number, isInGoal: boolean) =>
    isInGoal
      ? ({ alignItems: 'center', gap: 1.1, paddingX: 0.6 } as const)
      : ({ flexDirection: 'column', paddingX: isWideCard(w) ? 1.4 : 1.3, paddingTop: 0.55 } as const)

  /** Các hàng của thẻ; mỗi hàng cao đúng phần `lanes.ts` đã chừa. */
  const cardRows = (
    card: Card,
    w: number,
    lines: number,
    isInGoal: boolean,
    at: string,
  ): (RenderElement | false)[] =>
    level > 1
      ? [
          <Box height={isInGoal ? 1 : lines} gap={1.1} alignItems="flex-start">
            {level === 2 && taskCheck(card, at)}
            <Box flexShrink={1} minWidth={0}>
              {title(card, isInGoal ? 1 : lines)}
            </Box>
          </Box>,
        ]
      : isInGoal
      ? [
          <Box flexShrink={0}>{taskCheck(card, at)}</Box>,
          <Box flexGrow={1} flexShrink={1} minWidth={0}>
            {title(card, 1)}
          </Box>,
          card.place !== undefined && (
            <Box flexShrink={0}>{small(card.place, COLOR.faint)}</Box>
          ),
          time(card, at),
        ]
      : isWideCard(w)
        ? [
            <Box height={lines} gap={1.2} alignItems="flex-start">
              <Box flexShrink={0} paddingTop={0.1}>
                {taskCheck(card, at)}
              </Box>
              <Box flexGrow={1} flexShrink={1} minWidth={0}>
                {title(card, lines)}
              </Box>
              {time(card, at)}
            </Box>,
            <Box
              height={1.05}
              gap={1.2}
              paddingLeft={3.3}
              alignItems="center"
              justifyContent="space-between"
            >
              {hasTags(card) || card.hour !== undefined ? tags(card, card.hour) : <Box />}
              <Box flexShrink={0}>{channel(card.channel, card.color)}</Box>
            </Box>,
          ]
        : [
            card.hour !== undefined && (
              <Box height={1.1} alignItems="flex-start" justifyContent="space-between">
                {small(card.hour, COLOR.soft)}
                {time(card, at)}
              </Box>
            ),
            card.hour !== undefined ? (
              <Box height={lines}>{title(card, lines)}</Box>
            ) : (
              <Box
                height={lines}
                gap={0.8}
                alignItems="flex-start"
                justifyContent="space-between"
              >
                <Box flexShrink={1} minWidth={0}>
                  {title(card, lines)}
                </Box>
                {time(card, at)}
              </Box>
            ),
            hasTags(card) && (
              <Box height={1.05} alignItems="center">
                {tags(card)}
              </Box>
            ),
            <Box height={1.35} gap={0.8} alignItems="center" justifyContent="space-between">
              <Box flexShrink={0}>{taskCheck(card, at)}</Box>
              {channel(card.channel, card.color)}
            </Box>,
          ]

  /** Vòng quanh việc đang chọn. */
  const isPicked = (id: string, column: string, index?: number): boolean =>
    isSame(state.cursor, { column, id, ...(index === undefined ? {} : { index }) })

  const cardBox = (
    spot: CardSpot,
    isInGoal: boolean,
    at: string,
    column: string,
  ): RenderElement => {
    const { card } = spot
    const isLifted = card.id === liftedId

    return isLifted ? (
      fill(spot, mix(COLOR.card, COLOR.main, 0.45), COLOR.rule)
    ) : (
      <Box
        key={`${at}card-${card.id}`}
        {...place(spot)}
        padding={0}
        {...inset(spot.w, isInGoal)}
        overflow="hidden"
        borderStyle={CORNER}
        borderColor={
          isPicked(card.id, column)
            ? PICKED
            : card.isRunning === true
              ? COLOR.green
              : isInGoal
                ? COLOR.none
                : COLOR.card
        }
        backgroundColor={isInGoal ? COLOR.none : COLOR.card}
        hover={
          isInGoal
            ? { backgroundColor: COLOR.cardHover }
            : card.isRunning === true || isPicked(card.id, column)
              ? {}
              : { borderColor: COLOR.ring }
        }
      >
        {cardRows(card, spot.w, spot.lines, isInGoal, at)}
      </Box>
    )
  }

  const iconButton = (
    key: string,
    label: string,
    name: IconName,
    data: object,
    size = 14,
  ): RenderElement => (
    <Box
      key={`${key}-box`}
      width={size / CH + 1.2}
      height={1}
      padding={0}
      flexShrink={0}
      justifyContent="center"
      alignItems="center"
      hover={{ backgroundColor: COLOR.on }}
    >
      {drawing(name, COLOR.soft, size)}
      {cover(key, label, data, size / CH + 1.2, 1)}
    </Box>
  )

  const addRow = (
    key: string,
    label: string,
    total: string,
    width: number,
    data?: object,
  ): RenderElement => {
    // Ngày đã qua: cả dòng mờ đi, không bấm được.
    const isOff = data === undefined
    const face = isOff ? mix(COLOR.card, COLOR.main, 0.5) : COLOR.card

    return (
      <Box
        key={`${key}-box`}
        width={width}
        height={ADD_ROW}
        padding={0}
        paddingX={1.3}
        alignItems="center"
        justifyContent="space-between"
        gap={1}
        borderStyle={CORNER}
        borderColor={face}
        backgroundColor={face}
        hover={{ borderColor: isOff ? face : COLOR.ring }}
      >
        <Box alignItems="center" gap={1.2} flexShrink={1} minWidth={0}>
          {drawing('plus', isOff ? COLOR.off : COLOR.faint, 16)}
          <Text weight="medium" color={isOff ? COLOR.off : COLOR.soft} wrap="end">
            {label}
          </Text>
        </Box>
        <Box flexShrink={0}>
          <Text size="caption" weight="semibold" color={isOff ? COLOR.faint : COLOR.soft} tabular>
            {total}
          </Text>
        </Box>
        {data === undefined ? null : cover(key, label, data, width - 2 / CH, ADD_ROW - 2 / LH)}
      </Box>
    )
  }

  const steps = (at: string, unit = 'Ngày'): RenderElement => (
    <Box flexShrink={0} marginRight={-0.6}>
      {iconButton(`${at}prev`, `${unit} trước`, 'left', { type: 'side-step', step: -1 })}
      {iconButton(`${at}next`, `${unit} sau`, 'right', { type: 'side-step', step: 1 })}
    </Box>
  )

  /** Tên, dòng phụ kèm nút lùi tới, rồi thanh tiến độ. */
  const titled = (
    spot: { x: number; y: number; w: number },
    title: string,
    subtitle: string,
    [done, all]: [number, number],
    isPast: boolean,
    stepper: RenderElement | null,
  ): RenderElement[] => {
    const green = isPast ? mix(COLOR.green, COLOR.main, 0.5) : COLOR.green

    return [
      <Box {...place({ x: spot.x, y: spot.y, w: spot.w, h: 1.5 })}>
        <Text size="title" weight="semibold" color={isPast ? COLOR.soft : COLOR.ink} wrap="end">
          {title}
        </Text>
      </Box>,
      <Box
        {...place({ x: spot.x, y: spot.y + 1.45, w: spot.w, h: 1 })}
        justifyContent="space-between"
        alignItems="center"
      >
        <Text weight="medium" color={isPast ? COLOR.faint : COLOR.soft} wrap="end">
          {subtitle}
        </Text>
        {stepper}
      </Box>,
      fill({ x: spot.x, y: spot.y + 2.75, w: spot.w, h: 0.4 }, COLOR.track, COLOR.track),
      ...(done === 0 || all === 0
        ? []
        : [
            fill(
              { x: spot.x, y: spot.y + 2.75, w: Math.max(1.6, (spot.w * done) / all), h: 0.4 },
              green,
              green,
            ),
          ]),
    ]
  }

  /** Phần đầu của một khối ở thanh phải, lùi vào hai bên. */
  const insetHead = (spot: Spot, panel: Panel): { x: number; y: number; w: number } => {
    const pad = panel.edge === undefined ? 0 : SIDE_INSET

    return { x: spot.x + pad, y: spot.y, w: spot.w - pad * 2 }
  }

  const laneHead = (spot: LaneSpot, at: string): RenderElement[] => {
    const { lane } = spot

    if (lane.kind === 'day') {
      return [
        ...titled(
          insetHead(spot, spot.panel),
          lane.title,
          lane.subtitle,
          lane.progress,
          lane.isPast,
          lane.hasSteps === true ? steps(at) : null,
        ),
        <Box {...place({ x: spot.x, y: spot.y + DAY_ADD, w: spot.w, h: ADD_ROW })}>
          {addRow(
            `${at}add-${lane.id}`,
            'Thêm việc',
            lane.total,
            spot.w,
            lane.isPast ? undefined : { type: 'add', date: lane.id },
          )}
        </Box>,
      ]
    }

    if (lane.kind === 'bucket') {
      const [letter, color] = lane.mark
      // Màn Lưu trữ: đầu ngăn là một thanh; ở thanh bên thì chỉ có chữ.
      const isBar = spot.panel.isSide !== true

      return [
        <Box
          {...place({ x: spot.x, y: spot.y, w: spot.w, h: 1.7 })}
          padding={0}
          paddingX={isBar ? 1.3 : 1}
          alignItems="center"
          justifyContent="space-between"
          {...(isBar
            ? { borderStyle: CORNER, borderColor: COLOR.card, backgroundColor: COLOR.card }
            : {})}
        >
          <Box marginLeft={-0.7}>
            <Box height={1} alignItems="center" gap={1} paddingX={0.7}>
              <Box
                width={2.1}
                height={0.8}
                padding={0}
                alignItems="center"
                justifyContent="center"
                borderStyle={CIRCLE}
                borderColor={color}
                backgroundColor={color}
              >
                <Text size="caption" weight="semibold" color={COLOR.card}>
                  {letter}
                </Text>
              </Box>
              <Text weight="semibold" color={COLOR.ink} wrap="end">
                {lane.title}
              </Text>
              {drawing(lane.isClosed ? 'right' : 'open', COLOR.faint, 12)}
              {cover(
                `${at}toggle-${lane.id}`,
                `${lane.isClosed ? 'Mở' : 'Thu gọn'} ngăn ${lane.title}`,
                { type: 'toggle', bucket: lane.id },
                textWidth(lane.title) + 7,
                1,
              )}
            </Box>
          </Box>
          {iconButton(`${at}add-${lane.id}`, `Thêm việc vào ${lane.title}`, 'plus', {
            type: 'add',
            bucket: lane.id,
          })}
        </Box>,
      ]
    }

    if (lane.kind === 'goal') {
      const ring =
        lane.state === 'doing' ? COLOR.purple : lane.state === 'done' ? COLOR.green : COLOR.faint
      const isPlain = lane.isPlain === true

      return [
        ...(isPlain
          ? []
          : [fill({ x: spot.x, y: spot.y, w: spot.w, h: spot.h }, COLOR.card, COLOR.card)]),
        <Box
          {...place({
            x: spot.x + (isPlain ? 0 : 1.3),
            y: spot.y + (isPlain ? 0 : 0.55),
            w: spot.w - (isPlain ? 1 : 2.4),
            h: spot.bodyY - spot.y,
          })}
          gap={1.1}
          alignItems="flex-start"
        >
          {check(
            `${at}goal-check-${lane.id}`,
            `${lane.state === 'done' ? 'Mở lại' : 'Hoàn thành'} mục tiêu: ${lane.title}`,
            lane.state === 'done',
            ring,
            { type: 'goal-done', id: lane.id, isDone: lane.state !== 'done' },
          )}
          <Box flexDirection="column" flexShrink={1} minWidth={0}>
            <Text
              weight={isPlain ? 'medium' : 'semibold'}
              color={lane.state === 'done' ? COLOR.faint : isPlain ? COLOR.soft : COLOR.ink}
              strikethrough={lane.state === 'done'}
              maxLines={3}
            >
              {lane.title}
            </Text>
            {isPlain ? null : channel(lane.subtitle, lane.color)}
          </Box>
        </Box>,
      ]
    }

    if (lane.kind === 'cell') {
      return cellBox(spot, lane, at)
    }

    const isToday = lane.now !== undefined
    const hidden = lane.allDay.length > ALL_DAY_MAX ? lane.allDay.length - ALL_DAY_MAX + 1 : 0

    return [
      <Box {...place({ x: spot.x + 1.6, y: spot.y + 0.55, w: spot.w - 2, h: 0.8 })}>
        <Text size="caption" weight="semibold" color={lane.isPast ? COLOR.faint : COLOR.ink}>
          {lane.title.toUpperCase()}
        </Text>
      </Box>,
      isToday ? (
        <Box {...place({ x: spot.x + 0.95, y: spot.y + 1.35, w: 4, h: 1.5 })}>
          <Svg source={dayDot(lane.day, 30, 18)} alt={lane.day} />
        </Box>
      ) : (
        <Box {...place({ x: spot.x + 1.6, y: spot.y + 1.35, w: 4, h: 1.5 })} alignItems="center">
          <Text size="title" weight="medium" color={lane.isPast ? COLOR.faint : COLOR.ink} tabular>
            {lane.day}
          </Text>
        </Box>
      ),
      ...(lane.hasSteps === true
        ? [
            <Box
              {...place({ x: spot.x + spot.w - 9, y: spot.y + 1.35, w: 7.6, h: 1.5 })}
              justifyContent="flex-end"
              alignItems="center"
            >
              {steps(at)}
            </Box>,
          ]
        : []),
      ...lane.allDay.slice(0, hidden > 0 ? ALL_DAY_MAX - 1 : ALL_DAY_MAX).map((event, i) => (
        <Box
          key={`${at}all-${lane.id}-${event.id}`}
          {...place({
            x: spot.x + 0.3,
            y: spot.y + ALL_DAY_TOP + i * ALL_DAY_ROW,
            w: spot.w * 0.92,
            h: ALL_DAY_ROW - 0.15,
          })}
          padding={0}
          paddingX={0.7}
          alignItems="center"
          overflow="hidden"
          borderStyle={CORNER}
          borderColor={tint(event.color)}
          backgroundColor={tint(event.color)}
          hover={{ borderColor: event.color }}
        >
          <Text size="caption" weight="semibold" color={event.color} wrap="end">
            {event.title}
          </Text>
        </Box>
      )),
      ...(hidden === 0
        ? []
        : [
            <Box
              {...place({
                x: spot.x + 0.8,
                y: spot.y + ALL_DAY_TOP + (ALL_DAY_MAX - 1) * ALL_DAY_ROW,
                w: spot.w - 1.2,
                h: 1,
              })}
            >
              <Text size="caption" color={COLOR.soft}>
                {`+${hidden}`}
              </Text>
            </Box>,
          ]),
    ]
  }

  /** Một ô của lịch Tháng; vạch lưới vẽ ở `monthLines`, các dòng của nó ở `rowBox`. */
  const cellBox = (
    spot: LaneSpot,
    lane: Extract<Lane, { kind: 'cell' }>,
    at: string,
  ): RenderElement[] => [
    <Box
      key={`${at}cell-${lane.id}`}
      {...place(spot)}
      padding={0}
      paddingTop={0.15}
      justifyContent="center"
      alignItems="flex-start"
    >
      {lane.isToday ? (
        <Svg source={dayDot(lane.day, 22, 12)} alt={lane.day} />
      ) : (
        <Text
          size="caption"
          weight="semibold"
          color={lane.isOther ? COLOR.off : lane.isPast ? COLOR.faint : COLOR.soft}
          tabular
        >
          {lane.day}
        </Text>
      )}
      {lane.isPast || level > 0 ? null : (
        <Box position="absolute" top={0.15} right={0.9} display="none" hover={{ display: 'flex' }}>
          <Text color={COLOR.soft}>+</Text>
        </Box>
      )}
    </Box>,
    ...(spot.more === 0
      ? []
      : [
          <Box
            {...place({
              x: spot.x + 0.8,
              y: spot.bodyY + spot.rows.length * CELL_ROW,
              w: spot.w - 1.2,
              h: CELL_ROW,
            })}
          >
            <Text size="caption" weight="medium" color={COLOR.soft}>
              {`+${spot.more}`}
            </Text>
          </Box>,
        ]),
  ]

  /** Hàng tên thứ và vạch lưới của lịch Tháng. */
  const monthLines = (panel: Panel): RenderElement[] => {
    const cells = layout.lanes.filter(spot => spot.panel === panel)
    const w = panel.width / 7
    const top = panel.top ?? 0

    return [
      ...WEEKDAYS.map((name, i) => (
        <Box
          {...place({ x: panel.x + i * w, y: top, w, h: WEEKDAY_ROW })}
          justifyContent="center"
          alignItems="center"
        >
          <Text size="caption" weight="semibold" color={COLOR.soft}>
            {name}
          </Text>
        </Box>
      )),
      ...WEEKDAYS.slice(1).map((_, i) =>
        fill({ x: panel.x + (i + 1) * w - 0.13, y: top, w: 0.13, h: layout.height - top }, COLOR.line),
      ),
      ...cells
        .filter((_, i) => i % 7 === 0)
        .map(cell => fill({ x: panel.x, y: cell.y, w: panel.width, h: 0.05 }, COLOR.line)),
    ]
  }

  const rowBox = (spot: RowSpot, key: string, column: string): RenderElement => {
    const { row } = spot
    const isFaint = row.isDone === true || row.id === liftedId
    const isOn = isPicked(row.id, column)

    // Tháng dày việc: mỗi dòng chỉ còn chữ.
    if (level > 0) {
      return (
        <Box
          {...place({ ...spot, h: spot.h - 0.06 })}
          {...(level === 1 || isOn
            ? { key, hover: { backgroundColor: COLOR.cardHover } }
            : {})}
          paddingX={0.5}
          alignItems="center"
          overflow="hidden"
          {...(isOn ? { backgroundColor: COLOR.on } : {})}
        >
          <Text
            size="caption"
            weight="medium"
            color={isFaint ? COLOR.faint : row.isEvent === true ? row.color : COLOR.ink}
            wrap="end"
          >
            {row.title}
          </Text>
        </Box>
      )
    }

    return (
      <Box
        key={key}
        {...place({ ...spot, h: spot.h - 0.06 })}
        padding={0}
        paddingX={0.4}
        gap={0.6}
        alignItems="center"
        overflow="hidden"
        borderStyle={CORNER}
        borderColor={isOn ? PICKED : row.isEvent === true ? tint(row.color) : COLOR.none}
        backgroundColor={row.isEvent === true ? tint(row.color) : COLOR.none}
        hover={{ backgroundColor: COLOR.cardHover }}
      >
        {row.isEvent === true ? null : (
          <Box flexShrink={0}>
            <Text size="caption" weight="semibold" color={row.color}>
              #
            </Text>
          </Box>
        )}
        {/* Ô hẹp thì chỗ dành cho tên. */}
        {row.time === undefined || spot.w < 11 ? null : (
          <Box flexShrink={0}>{small(row.time, COLOR.soft)}</Box>
        )}
        <Box flexShrink={1} minWidth={0}>
          <Text
            size="caption"
            weight="medium"
            color={isFaint ? COLOR.faint : row.isEvent === true ? row.color : COLOR.ink}
            strikethrough={row.isDone === true}
            wrap="end"
          >
            {row.title}
          </Text>
        </Box>
      </Box>
    )
  }

  /** Nút phóng lưới giờ, trong đầu cột nhãn giờ. */
  const zoomer = (spot: LaneSpot, at: string): RenderElement[] => {
    const { zoom } = board.hours
    const x = spot.x - GUTTER
    const knob = (y: number, name: 'plus' | 'minus', step: number, isOff: boolean): RenderElement => (
      <Box {...place({ x, y: spot.y + y, w: GUTTER, h: 1 })} justifyContent="center" alignItems="center">
        {isOff
          ? drawing(name, COLOR.off, 12)
          : iconButton(
              `${at}zoom-${name}`,
              step > 0 ? 'Phóng to lưới giờ' : 'Thu nhỏ lưới giờ',
              name,
              { type: 'zoom', step },
              12,
            )}
      </Box>
    )

    return [
      knob(0.35, 'plus', 1, zoom >= 3),
      <Box
        {...place({ x, y: spot.y + 1.45, w: GUTTER, h: 0.9 })}
        justifyContent="center"
        alignItems="center"
      >
        <Text size="caption" weight="semibold" color={COLOR.faint} tabular>
          {`${zoom}x`}
        </Text>
      </Box>,
      knob(2.45, 'minus', -1, zoom <= 1),
    ]
  }

  const grid = (spot: LaneSpot, isFirst: boolean, at: string): RenderElement[] => {
    if (spot.lane.kind !== 'hours') {
      return []
    }

    const { first, last, rows } = board.hours
    const { workStart, shutdown, isPast } = spot.lane
    const isToday = spot.lane.now !== undefined
    const row = (minutes: number): number => spot.bodyY + ((minutes - first) / 60) * rows
    const hours = Array.from({ length: (last - first) / 60 + 1 }, (_, i) => first + i * 60)
    // Hai đầu giờ làm việc là đường răng cưa; ngày đã qua thì thôi.
    const edges = isPast ? [] : [workStart, shutdown].filter(at => at > first && at < last)
    const bottom = row(last)
    const { panel } = spot

    return [
      ...(isFirst
        ? [
            // Vạch dưới đầu cột và các vạch giờ chạy suốt mọi ngày.
            fill({ x: panel.x, y: spot.bodyY - HOURS_GAP, w: panel.width, h: 0.05 }, COLOR.line),
            ...hours.map(minutes =>
              fill(
                { x: spot.x, y: row(minutes), w: panel.width - GUTTER, h: 0.05 },
                COLOR.line,
              ),
            ),
            ...hours.map(minutes => (
              <Box
                {...place({ x: spot.x - GUTTER, y: row(minutes) - 0.45, w: GUTTER - 0.8, h: 0.9 })}
                justifyContent="flex-end"
                alignItems="center"
              >
                <Text size="caption" weight="semibold" color={COLOR.faint} tabular>
                  {hour(minutes)}
                </Text>
              </Box>
            )),
            ...zoomer(spot, at),
          ]
        : []),
      fill({ x: spot.x, y: spot.y, w: 0.13, h: bottom - spot.y }, COLOR.line),
      ...edges.map(minutes => (
        <Box {...place({ x: spot.x, y: row(minutes) - 0.17, w: spot.w, h: 0.35 })} overflow="hidden">
          <Svg
            source={zigzag(spot.w * CH, isToday ? COLOR.faint : COLOR.ring)}
            alt="Giờ làm việc"
          />
        </Box>
      )),
    ]
  }

  const blockBox = (spot: BlockSpot, key: string, column: string): RenderElement => {
    const { block } = spot
    const isTemporary = block.index === -1
    // Đang kéo hay co thì hình mới vẽ ở trên cùng; chỗ cũ chỉ còn mờ.
    const isLifted =
      (inHand?.kind === 'block' || inHand?.kind === 'edge') && isSameBlock(inHand.block, block)
    const tall = spot.h
    const base = isLifted
      ? tint(block.color, 0.06)
      : tint(block.color, block.isFaint ? 0.1 : 0.24)
    // Giờ tạm thì không ghi giờ (FR-BL-29); khối thấp thì chỗ dành cho tên.
    const hasTime = !isTemporary && tall >= 1.9
    const lines = Math.max(1, Math.floor((tall * LH - (hasTime ? 20 : 3)) / 17))

    return (
      <Box
        key={key}
        {...place({ ...spot, h: tall })}
        padding={0}
        paddingX={0.7}
        flexDirection="column"
        justifyContent={tall < 1.3 ? 'center' : 'flex-start'}
        overflow="hidden"
        borderStyle={CORNER}
        borderColor={!isLifted && isPicked(block.taskId, column, block.index) ? PICKED : base}
        backgroundColor={base}
        hover={{ borderColor: block.color }}
      >
        {isTemporary && level === 0 && !isLifted ? (
          <Box position="absolute" top={0} left={0}>
            <Svg source={dots(spot.w * CH, tall * LH)} alt="Giờ tạm" />
          </Box>
        ) : null}
        {tall < 0.6 ? null : (
          <Text
            size="caption"
            weight="semibold"
            color={block.isFaint || isLifted ? COLOR.faint : block.color}
            maxLines={lines}
          >
            {block.title}
          </Text>
        )}
        {hasTime ? (
          <Text
            size="caption"
            color={block.isFaint || isLifted ? COLOR.faint : mix(block.color, COLOR.card, 0.75)}
            tabular
            wrap="end"
          >
            {spot.w < 13 ? hour(block.from) : `${hour(block.from)} – ${hour(block.to)}`}
          </Text>
        ) : null}
        {level === 0 && block.index >= -1 && tall >= 0.8 ? (
          <Box
            position="absolute"
            top={round(tall - 0.26)}
            left={round(spot.w / 2 - 1.3)}
            display="none"
            hover={{ display: 'flex' }}
          >
            <Box width={2.6} height={0.1} backgroundColor={block.color} />
          </Box>
        ) : null}
      </Box>
    )
  }

  const nowLine = (spot: LaneSpot): RenderElement[] => {
    if (spot.lane.kind !== 'hours' || spot.lane.now === undefined) {
      return []
    }

    const y = spot.bodyY + ((spot.lane.now - board.hours.first) / 60) * board.hours.rows

    return [fill({ x: spot.x, y: y - 0.05, w: spot.w, h: 0.1 }, mix(COLOR.now, COLOR.main, 0.6))]
  }

  const panelHead = (panel: Panel, at: string): RenderElement[] => {
    const { head } = panel
    const top = panel.top ?? 0
    const last = layout.lanes.filter(spot => spot.panel === panel).at(-1)

    if (panel.kind === 'month') {
      return monthLines(panel)
    }

    if (head === undefined) {
      return []
    }

    if (head.isLabel === true) {
      return [
        <Box {...place({ x: panel.x, y: top + DAY_ADD + 0.2, w: panel.width, h: 0.9 })}>
          <Text size="caption" weight="semibold" color={COLOR.soft} wrap="end">
            {head.title.toUpperCase()}
          </Text>
        </Box>,
        <Box
          {...place({
            x: panel.x,
            y: last === undefined ? top + headRows(head) : last.y + last.h + 0.5,
            w: panel.width,
            h: 1.2,
          })}
        >
          <Button
            key={`${at}add`}
            label={head.add ?? ''}
            plain
            onPress={() => surface.post({ type: 'add-goal' })}
          >
            <Box key={`${at}add-box`} gap={1.6} paddingX={0.7} hover={{ backgroundColor: COLOR.on }}>
              <Text weight="medium" color={COLOR.faint}>
                +
              </Text>
              <Text weight="medium" color={COLOR.faint} wrap="end">
                {head.add ?? ''}
              </Text>
            </Box>
          </Button>
        </Box>,
      ]
    }

    const spot = insetHead({ x: panel.x, y: top, w: panel.width, h: 0 }, panel)

    // Lưu trữ: dưới tên là hàng nút lọc, mod vẽ đè lên vì menu của nó cần cả pane.
    if (head.add === undefined) {
      return [
        <Box {...place({ ...spot, h: 1.5 })}>
          <Text size="title" weight="semibold" color={COLOR.ink} wrap="end">
            {head.title}
          </Text>
        </Box>,
      ]
    }

    return [
      ...titled(
        spot,
        head.title,
        head.subtitle,
        head.progress ?? [0, 0],
        false,
        head.hasSteps === true ? steps(at, 'Tuần') : null,
      ),
      <Box {...place({ x: panel.x, y: top + DAY_ADD, w: panel.width, h: ADD_ROW })}>
        {addRow(`${at}add`, head.add, '', panel.width, { type: 'add-goal' })}
      </Box>,
      ...(head.empty === undefined || last !== undefined
        ? []
        : [
            <Box {...place({ x: spot.x, y: top + headRows(head) + 0.2, w: spot.w, h: 1 })}>
              <Text weight="medium" color={COLOR.soft} wrap="end">
                {head.empty}
              </Text>
            </Box>,
          ]),
    ]
  }

  /** Nền, bóng và vạch của thanh phải, vẽ sau vùng chính để đè lên nó. */
  const sideBack = ({ edge, isSide, x }: Panel): RenderElement[] => {
    const tall = layout.height

    if (edge === undefined) {
      return isSide === true ? [fill({ x: x - 1.6, y: 0, w: 0.13, h: tall }, COLOR.line)] : []
    }

    const shade = SHADE_PX / CH

    return [
      <Box {...place({ x: edge - shade, y: 0, w: shade, h: tall })}>
        <Svg source={sideShade(tall * LH)} alt="Bóng" />
      </Box>,
      fill({ x: edge, y: 0, w: board.width - edge, h: tall }, COLOR.rail),
      fill({ x: edge, y: 0, w: 0.13, h: tall }, COLOR.line),
    ]
  }

  const dropMark = (mark: Drop['mark'] | undefined): RenderElement | null =>
    // Khối trên lưới giờ thì `ghost` vẽ.
    mark === undefined || mark.kind === 'block'
      ? null
      : mark.kind === 'line'
        ? fill(mark, COLOR.accent)
        : fill(mark, `${COLOR.accent}22`, COLOR.accent)

  /** Khối ở giờ mới, lúc đang kéo hay co. */
  const floating = (
    spot: Spot,
    from: number,
    to: number,
    color: string,
    title: string,
  ): RenderElement => {
    const isTall = spot.h >= 1.9
    const time = `${hour(from)} – ${hour(to)}`

    return (
      <Box
        key="ghost"
        {...place(spot)}
        padding={0}
        paddingX={0.7}
        flexDirection="column"
        justifyContent={spot.h < 1.3 ? 'center' : 'flex-start'}
        overflow="hidden"
        borderStyle={CORNER}
        borderColor={color}
        backgroundColor={tint(color, 0.4)}
      >
        {isTall ? (
          <Text size="caption" weight="semibold" color={COLOR.ink} wrap="end">
            {title}
          </Text>
        ) : null}
        <Text size="caption" weight="semibold" color={COLOR.ink} tabular wrap="end">
          {isTall ? time : `${time} ${title}`}
        </Text>
      </Box>
    )
  }

  /** Thẻ hay khối đi theo con trỏ. */
  const ghost = (): RenderElement | null => {
    if (inHand?.kind === 'edge') {
      const lane = hoursOf(layout, inHand.date)
      const spot = spotOf(inHand.block)

      if (lane === undefined || spot === undefined) {
        return null
      }

      const { from, color, title } = inHand.block
      const to = endOf(board, lane, inHand, state.y)
      const h = Math.max(0.3, ((to - from) / 60) * board.hours.rows - 0.08)

      return floating({ ...spot, h }, from, to, color, title)
    }

    if (inHand?.kind === 'block' || inHand?.kind === 'card') {
      const at = drop ?? (moving === undefined ? dropOf(board, inHand, state.x, state.y) : undefined)

      if (at?.target.kind === 'hour') {
        const { minutes } = at.target

        return floating(
          at.mark,
          minutes,
          Math.min(24 * 60, minutes + blockLength(inHand)),
          inHand.kind === 'card' ? inHand.card.color : inHand.block.color,
          inHand.kind === 'card' ? inHand.card.title : inHand.block.title,
        )
      }
    }

    if (moving === undefined) {
      return null
    }

    if (moving.kind === 'hour') {
      const lane = hoursOf(layout, moving.date)

      if (lane === undefined) {
        return null
      }

      const at = minutesAt(board, lane, state.y)
      const [from, to] = [Math.min(at, moving.from), Math.max(at, moving.from)]
      const row = (minutes: number): number =>
        lane.bodyY + ((minutes - board.hours.first) / 60) * board.hours.rows

      return (
        <Box
          {...place({ x: lane.x + 0.3, y: row(from), w: lane.w * 0.92, h: Math.max(0.3, row(to) - row(from)) })}
          padding={0}
          paddingX={0.7}
          borderStyle={CORNER}
          borderColor={COLOR.accent}
          backgroundColor={`${COLOR.accent}33`}
        >
          <Text size="caption" color={COLOR.ink} tabular wrap="end">
            {`${hour(from)} – ${hour(to)}`}
          </Text>
        </Box>
      )
    }

    if (moving.kind !== 'card' && moving.kind !== 'block' && moving.kind !== 'goal') {
      return null
    }

    const label =
      moving.kind === 'card'
        ? moving.card.title
        : moving.kind === 'block'
          ? moving.block.title
          : moving.title
    const w = Math.min(moving.w, 44)
    const isWhole = moving.kind === 'card' && !moving.isInGoal && !isWideCard(moving.w)
    const x = Math.max(0, Math.min(board.width - w, state.x - Math.min(moving.grabX, w - 2)))
    const y = Math.max(0, state.y - (moving.kind === 'card' ? moving.grabY : 0.8))

    return (
      <Box
        key="ghost"
        {...place({ x, y, w, h: isWhole ? moving.h : 1.7 })}
        padding={0}
        {...(isWhole ? inset(w, false) : {})}
        overflow="hidden"
        borderStyle={CORNER}
        borderColor={drop === undefined ? COLOR.red : COLOR.accent}
        backgroundColor={COLOR.cardHover}
      >
        {isWhole && moving.kind === 'card' ? (
          cardRows(moving.card, w, moving.lines, false, 'ghost-')
        ) : (
          <Box alignItems="center" width="100%" height="100%" paddingX={1.2}>
            <Text weight="medium" color={COLOR.ink} wrap="end">
              {label}
            </Text>
          </Box>
        )}
      </Box>
    )
  }

  const lanesOf = (panel: Panel, p: number): RenderElement[] =>
    layout.lanes.flatMap((spot, index) => {
      if (spot.panel !== panel) {
        return []
      }

      const at = `p${p}-${spot.lane.kind === 'goal' ? `g${spot.lane.id}-` : ''}`
      const column = columnOf(board, spot)

      return [
        ...laneHead(spot, at),
        ...grid(spot, panel.lanes[0] === spot.lane, at),
        ...spot.cards.map(card => cardBox(card, spot.lane.kind === 'goal', at, column)),
        ...spot.rows.map((row, i) => rowBox(row, `${at}row-${index}-${i}`, column)),
        // Vạch bây giờ nằm dưới các khối, để không gạch ngang tên việc.
        ...nowLine(spot),
        ...spot.blocks.map((block, i) => blockBox(block, `${at}block-${index}-${i}`, column)),
      ]
    })

  const draw = (): RenderElement => (
    <Box width={board.width} height={layout.height} backgroundColor={COLOR.main}>
      {board.panels.flatMap((panel, p) => [
        ...sideBack(panel),
        ...panelHead(panel, `p${p}-`),
        ...lanesOf(panel, p),
      ])}
      {dropMark(moving === undefined ? dropped?.mark : drop?.mark)}
      {ghost()}
    </Box>
  )

  if (!levels.has(board)) {
    while (level < 3 && JSON.stringify(draw()).length > ROOM) {
      level = (level + 1) as Level
    }

    levels.set(board, level)
  }

  return draw()
}

/** Từ quãng này thì nhấn rồi rê là kéo, chưa tới thì vẫn là bấm: 4 px. */
const hasMoved = (press: Press, x: number, y: number): boolean => {
  const [dx, dy] = isFixed(press) ? [0.9, 0.35] : [0.5, 0.19]

  return press.isMoving || Math.abs(x - press.x) > dx || Math.abs(y - press.y) > dy
}

/** Con trỏ đang ở đâu, kể cả lúc không vẽ lại, để biết có đang giữ ở mép không. */
const aims = new WeakMap<object, { x: number; y: number }>()

/** Dữ liệu mới nhất của mỗi vùng, cho đồng hồ đã đăng ký từ lần vẽ đầu. */
const held = new WeakMap<object, unknown>()

/** Việc ở điểm bấm, để phím tác động lên nó; bấm chỗ trống thì thôi chọn. */
const cursorAt = (board: BoardData, x: number, y: number): Cursor | undefined => {
  const hit = hitTest(board, layOut(board), x, y)
  const spot = hit?.kind === 'card' || hit?.kind === 'block' || hit?.kind === 'row' ? hit.spot : undefined

  return itemsOf(board).find(
    item => item.spot.x === spot?.x && item.spot.y === spot.y && item.spot.w === spot.w,
  )?.cursor
}

const pressAt = (board: BoardData, x: number, y: number): Press | undefined => {
  const hit = hitTest(board, layOut(board), x, y)
  const base = { x, y, isMoving: false }

  if (hit === undefined) {
    return undefined
  }

  if (hit.kind === 'card') {
    const { spot, lane } = hit

    return {
      ...base,
      kind: 'card',
      card: spot.card,
      w: spot.w,
      h: spot.h,
      lines: spot.lines,
      isInGoal: lane.lane.kind === 'goal',
      grabX: x - spot.x,
      grabY: y - spot.y,
    }
  }

  if (hit.kind === 'event') {
    return { ...base, grabX: 0, grabY: 0, kind: 'event', id: hit.id }
  }

  if (hit.kind === 'cell') {
    const { lane } = hit.lane

    return lane.kind !== 'cell'
      ? undefined
      : {
          ...base,
          grabX: 0,
          grabY: 0,
          kind: 'cell',
          date: lane.id,
          isOpen: hit.isOpen,
          isPast: lane.isPast,
        }
  }

  if (hit.kind === 'row') {
    const { row, w } = hit.spot

    return {
      ...base,
      kind: 'card',
      card: {
        id: row.id,
        title: row.title,
        plan: row.plan ?? '30p',
        channel: '',
        color: row.color,
        ...(row.isStuck === true ? { isStuck: true as const } : {}),
      },
      w: Math.max(20, w),
      h: 1.7,
      lines: 1,
      isInGoal: true,
      grabX: x - hit.spot.x,
      grabY: y - hit.spot.y,
    }
  }

  if (hit.kind === 'block' && hit.spot.block.index === EVENT_INDEX) {
    return { ...base, grabX: 0, grabY: 0, kind: 'event', id: hit.spot.block.taskId }
  }

  // Bản ghi đã làm không kéo được trên lịch; bấm vào thì vẫn mở việc.
  if (hit.kind === 'block' && hit.spot.block.index === LOG_INDEX) {
    return { ...base, grabX: 0, grabY: 0, kind: 'log', id: hit.spot.block.taskId }
  }

  if (hit.kind === 'block') {
    const { block } = hit.spot
    const lane = layOut(board).lanes.find(spot => spot.blocks.some(b => b.block === block))
    const grab = { grabX: x - hit.spot.x, grabY: y - hit.spot.y }

    return hit.isEdge && lane !== undefined
      ? { ...base, ...grab, kind: 'edge', block, date: lane.lane.id }
      : { ...base, ...grab, kind: 'block', block, w: 26 }
  }

  if (hit.kind === 'hour') {
    const { lane } = hit.lane

    return lane.kind !== 'hours' || lane.isPast
      ? undefined
      : { ...base, kind: 'hour', date: lane.id, from: hit.minutes, grabX: 0, grabY: 0 }
  }

  return hit.lane.lane.kind !== 'goal'
    ? undefined
    : {
        ...base,
        kind: 'goal',
        id: hit.lane.lane.id,
        title: hit.lane.lane.title,
        w: hit.lane.w,
        grabX: x - hit.lane.x,
        grabY: 0,
      }
}

export default Board
