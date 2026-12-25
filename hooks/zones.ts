// Nút trên vùng kéo thả nằm đâu: vòng đánh dấu, nhãn thời lượng, dấu cộng, ‹ ›, nút phóng. Thuần.
// Trong `Client`, app bỏ qua `hover` và không báo vị trí khi con trỏ nằm trên một nút thật, nên
// mod phải tự biết từng nút nằm đâu để vẽ lúc rê vào và nhận cú bấm.

import {
  ADD_ROW,
  DAY_ADD,
  GUTTER,
  hasTags,
  headRows,
  isWideCard,
  textWidth,
  type Board,
  type Card,
  type CardSpot,
  type LaneSpot,
  type Layout,
  type Panel,
  type Spot,
} from './lanes'

/** Một cột và một hàng của app desktop, px. */
export const CH = 7.6
export const LH = 20
/** Tên và thanh tiến độ ở thanh phải lùi vào so với thẻ. */
const SIDE_INSET = 1.3
/** Vòng đánh dấu 16 px, vùng bấm và vầng sáng của nó 24 px. */
export const CHECK = 16
const HALO = 4
/** Biểu tượng ▶ hay ❚❚ trong nhãn thời lượng, kèm khoảng cách tới chữ. */
const MARK = 15

/** Một nút: chỗ của nó, tên đọc lên, và thứ gửi về mod khi bấm. */
export type Zone = Spot & { key: string; label: string; data: object }

/** Tiền tố khoá của mọi thứ trong một làn. */
export const keyOf = (board: Board, { lane, panel }: LaneSpot): string =>
  `p${board.panels.indexOf(panel)}-${lane.kind === 'goal' ? `g${lane.id}-` : ''}`

/** Đệm ngang của thẻ. */
export const cardPad = (w: number, isInGoal: boolean): number =>
  isInGoal ? 0.6 : isWideCard(w) ? 1.4 : 1.3

export const timeLabel = (card: Card): string =>
  card.actual === undefined ? card.plan : `${card.actual} / ${card.plan}`

/** Bề ngang của nhãn thời lượng, chữ 12/600, tính bằng cột. */
export const timeWidth = (label: string, hasMark: boolean): number =>
  ([...label].reduce((sum, letter) => sum + (letter === ' ' ? 3.4 : letter === '/' ? 4.8 : 7.3), 11) +
    (hasMark ? MARK : 0)) /
  CH

/** Phần đầu của một khối ở thanh phải, lùi vào hai bên. */
export const insetHead = (spot: Spot, panel: Panel): { x: number; y: number; w: number } => {
  const pad = panel.edge === undefined ? 0 : SIDE_INSET

  return { x: spot.x + pad, y: spot.y, w: spot.w - pad * 2 }
}

const halo = (x: number, y: number): Spot => ({
  x: x - HALO / CH,
  y: y - HALO / LH,
  w: (CHECK + HALO * 2) / CH,
  h: (CHECK + HALO * 2) / LH,
})

const icon = (x: number, y: number, size = 14): Spot => ({ x, y, w: size / CH + 1.2, h: 1 })
const ICON = icon(0, 0).w

/** Vòng đánh dấu của một thẻ; `level` là mức vẽ gọn ở board.tsx. */
const checkOf = (spot: CardSpot, isInGoal: boolean, level: number): Spot => {
  const x = spot.x + 1 / CH + cardPad(spot.w, isInGoal)

  if (isInGoal) {
    return halo(x, spot.y + (spot.h - (level === 2 ? 1 : CHECK / LH)) / 2)
  }

  const top = spot.y + 1 / LH + 0.55

  if (level === 2) {
    return halo(x, top)
  }

  return halo(
    x,
    isWideCard(spot.w)
      ? top + 0.1
      : top +
          (spot.card.hour === undefined ? 0 : 1.1) +
          spot.lines +
          (hasTags(spot.card) ? 1.05 : 0) +
          (1.35 - CHECK / LH) / 2,
  )
}

const timeOf = (spot: CardSpot, isInGoal: boolean): Spot => {
  const w = timeWidth(timeLabel(spot.card), true)

  return {
    x: spot.x + spot.w - 1 / CH - cardPad(spot.w, isInGoal) - w,
    y: isInGoal ? spot.y + (spot.h - 0.9) / 2 : spot.y + 1 / LH + 0.55,
    w,
    h: 0.9,
  }
}

const cardZones = (spot: CardSpot, isInGoal: boolean, at: string, level: number): Zone[] => {
  const { card } = spot

  return [
    ...(level > 2
      ? []
      : [
          {
            ...checkOf(spot, isInGoal, level),
            key: `${at}check-${card.id}`,
            label: `${card.isDone === true ? 'Bỏ xong' : 'Xong'}: ${card.title}`,
            data: { type: 'done', id: card.id, isDone: card.isDone !== true },
          },
        ]),
    ...(level > 1
      ? []
      : card.isRunning === true
        ? [
            {
              ...timeOf(spot, isInGoal),
              key: `${at}stop-${card.id}`,
              label: `Dừng: ${card.title}`,
              data: { type: 'stop' },
            },
          ]
        : card.canStart === true && level === 0
          ? [
              {
                ...timeOf(spot, isInGoal),
                key: `${at}start-${card.id}`,
                label: `Bắt đầu: ${card.title}`,
                data: { type: 'start', id: card.id },
              },
            ]
          : []),
  ]
}

/** Hai nút ‹ ›, mép phải của chúng ở `right`. */
const steps = (at: string, unit: string, right: number, y: number): Zone[] => [
  {
    ...icon(right - ICON * 2, y),
    key: `${at}prev`,
    label: `${unit} trước`,
    data: { type: 'side-step', step: -1 },
  },
  {
    ...icon(right - ICON, y),
    key: `${at}next`,
    label: `${unit} sau`,
    data: { type: 'side-step', step: 1 },
  },
]

const laneZones = (board: Board, spot: LaneSpot, at: string): Zone[] => {
  const { lane, panel } = spot

  if (lane.kind === 'day') {
    const head = insetHead(spot, panel)

    return [
      ...(lane.hasSteps === true ? steps(at, 'Ngày', head.x + head.w + 0.6, spot.y + 1.45) : []),
      ...(lane.isPast
        ? []
        : [
            {
              x: spot.x,
              y: spot.y + DAY_ADD,
              w: spot.w,
              h: ADD_ROW,
              key: `${at}add-${lane.id}`,
              label: 'Thêm việc',
              data: { type: 'add', date: lane.id },
            },
          ]),
    ]
  }

  if (lane.kind === 'bucket') {
    // Màn Lưu trữ: đầu ngăn là một thanh có viền; ở thanh bên thì chỉ có chữ.
    const pad = panel.isSide === true ? 1 : 1.3 + 1 / CH

    return [
      {
        x: spot.x + pad - 0.7,
        y: spot.y + 0.35,
        w: textWidth(lane.title) + 7,
        h: 1,
        key: `${at}toggle-${lane.id}`,
        label: `${lane.isClosed ? 'Mở' : 'Thu gọn'} ngăn ${lane.title}`,
        data: { type: 'toggle', bucket: lane.id },
      },
      {
        ...icon(spot.x + spot.w - pad - ICON, spot.y + 0.35),
        key: `${at}add-${lane.id}`,
        label: `Thêm việc vào ${lane.title}`,
        data: { type: 'add', bucket: lane.id },
      },
    ]
  }

  if (lane.kind === 'goal') {
    const isPlain = lane.isPlain === true

    return [
      {
        ...halo(spot.x + (isPlain ? 0 : 1.3), spot.y + (isPlain ? 0 : 0.55)),
        key: `${at}goal-check-${lane.id}`,
        label: `${lane.state === 'done' ? 'Mở lại' : 'Hoàn thành'} mục tiêu: ${lane.title}`,
        data: { type: 'goal-done', id: lane.id, isDone: lane.state !== 'done' },
      },
    ]
  }

  if (lane.kind === 'hours') {
    const { zoom } = board.hours
    const x = spot.x - GUTTER + (GUTTER - icon(0, 0, 12).w) / 2

    return [
      ...(lane.hasSteps === true ? steps(at, 'Ngày', spot.x + spot.w - 0.8, spot.y + 1.6) : []),
      ...(panel.lanes[0] !== lane || zoom >= 3
        ? []
        : [
            {
              ...icon(x, spot.y + 0.35, 12),
              key: `${at}zoom-plus`,
              label: 'Phóng to lưới giờ',
              data: { type: 'zoom', step: 1 },
            },
          ]),
      ...(panel.lanes[0] !== lane || zoom <= 1
        ? []
        : [
            {
              ...icon(x, spot.y + 2.45, 12),
              key: `${at}zoom-minus`,
              label: 'Thu nhỏ lưới giờ',
              data: { type: 'zoom', step: -1 },
            },
          ]),
    ]
  }

  return []
}

const panelZones = (panel: Panel, at: string, lanes: LaneSpot[]): Zone[] => {
  const { head } = panel
  const top = panel.top ?? 0

  if (head?.add === undefined) {
    return []
  }

  const add = { key: `${at}add`, label: head.add, data: { type: 'add-goal' } }

  if (head.isLabel === true) {
    const last = lanes.at(-1)

    return [
      {
        x: panel.x,
        y: last === undefined ? top + headRows(head) : last.y + last.h + 0.5,
        w: Math.min(panel.width, textWidth(head.add) + 4.4),
        h: 1.2,
        ...add,
      },
    ]
  }

  const spot = insetHead({ x: panel.x, y: top, w: panel.width, h: 0 }, panel)

  return [
    ...(head.hasSteps === true ? steps(at, 'Tuần', spot.x + spot.w + 0.6, top + 1.45) : []),
    { x: panel.x, y: top + DAY_ADD, w: panel.width, h: ADD_ROW, ...add },
  ]
}

/** Mọi nút trên vùng, theo thứ tự phím Tab đi qua. */
export const zonesOf = (board: Board, layout: Layout, level: number): Zone[] =>
  board.panels.flatMap((panel, p) => {
    const lanes = layout.lanes.filter(spot => spot.panel === panel)

    return [
      ...panelZones(panel, `p${p}-`, lanes),
      ...lanes.flatMap(spot => {
        const at = keyOf(board, spot)

        return [
          ...laneZones(board, spot, at),
          ...spot.cards.flatMap(card => cardZones(card, spot.lane.kind === 'goal', at, level)),
        ]
      }),
    ]
  })
