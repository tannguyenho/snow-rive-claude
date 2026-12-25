// Màn Số liệu: thời gian đã đi vào đâu, trong một tuần, một tháng, một quý hay khoảng tự chọn.

import type { RenderElement } from 'claude-code'

import type { StatsView } from '../types'
import { dashMark, donut, sizeChart, stepChart, swatch } from './charts'
import { COLOR, CORNER } from './colors'
import {
  addDays,
  addMonths,
  dayName,
  daysBetween,
  duration,
  keyStart,
  mondayOf,
  rangeLabel,
} from './dates'
import { windowOf } from './google'
import { saveFile } from './files'
import { type $, load, show } from './io'
import {
  EVERYTHING,
  csvOf,
  meetingsIn,
  rangeOf,
  statsOf,
  type Range,
  type Share,
  type Stats,
} from './numbers'
import { PRIORITIES } from './model'
import {
  COLUMN_PX,
  blockTitle,
  channelFilter,
  chipLabel,
  dropdown,
  heading,
  menuBox,
  menuItem,
  menuRule,
  monthPicker,
  overline,
  panel,
  picture,
  priorityMark,
  rule,
  stackUp,
  symbol,
  textButton,
  textPress,
  type Scene,
} from './parts'
import { ACTUAL, PLANNED } from './pictures'

/** Nội dung rộng nhất, và từ bề rộng nào thì xếp hai khối cạnh nhau. */
const WIDEST = 170
const TWO_COLUMNS = 100
const GAP = 2
/** Đệm và viền hai bên của một khối. */
const PADDING = 4.6
const TILE_GAP = 1.6

function setStats($: $, patch: Partial<StatsView>, more: { day?: string | null } = {}): unknown {
  return show($, v => ({ ...more, menu: null, month: null, stats: { ...v.stats, ...patch } }))
}

// ---- Khoảng ngày, trên thanh công cụ ---------------------------------------

/** ‹ và ›: đi đúng một khoảng cùng cỡ. */
export function turnStats($: $, s: Scene, step: number): unknown {
  const { stats } = s.v
  const { from, to } = rangeOf(stats, s.day)

  switch (stats.unit) {
    case 'week':
      return show($, { day: addDays(s.day, step * 7) })
    case 'month':
      return show($, { day: addMonths(s.day, step) })
    case 'quarter':
      return show($, { day: addMonths(s.day, step * 3) })
    case 'range': {
      const days = (daysBetween(from, to) + 1) * step

      return setStats($, { from: addDays(from, days), to: addDays(to, days) })
    }
  }
}

const rangesOf = (today: string): { id: string; title: string; unit: StatsView['unit']; day: string | null }[] => [
  { id: 'week', title: 'Tuần này', unit: 'week', day: null },
  { id: 'last-week', title: 'Tuần trước', unit: 'week', day: addDays(today, -7) },
  { id: 'month', title: 'Tháng này', unit: 'month', day: null },
  { id: 'last-month', title: 'Tháng trước', unit: 'month', day: addMonths(today, -1) },
  { id: 'quarter', title: 'Quý này', unit: 'quarter', day: null },
]

/** Nút khoảng ngày: năm khoảng hay dùng, rồi lịch để bấm ngày đầu và ngày cuối. */
export function rangeMenu($: $, s: Scene, isBrief: boolean): RenderElement {
  const { stats } = s.v
  const range = rangeOf(stats, s.day)
  const isSame = (other: Range): boolean => other.from === range.from && other.to === range.to
  const named = rangesOf(s.today).find(r =>
    isSame(rangeOf({ ...stats, unit: r.unit }, r.day ?? s.today)),
  )
  const text = rangeLabel(range.from, range.to)
  const isPicking = stats.unit === 'range' && stats.to === null && stats.from !== null
  const pick = (date: string): unknown =>
    isPicking
      ? setStats($, { to: date })
      : show($, v => ({ stats: { ...v.stats, unit: 'range', from: date, to: null } }))

  return dropdown(
    $,
    s,
    'stats-when',
    'Chọn khoảng ngày',
    chipLabel(s, named?.title ?? text, isBrief ? undefined : 'calendar'),
    () =>
      menuBox(
        s,
        [
          ...rangesOf(s.today).map(r =>
            menuItem(
              s,
              `stats-when-${r.id}`,
              r.title,
              () => setStats($, { unit: r.unit, from: null, to: null }, { day: r.day }),
              { isOn: r.id === named?.id },
            ),
          ),
          menuRule(s),
          monthPicker($, s, 'stats-day', stats.unit === 'range' ? range.to : undefined, pick),
        ],
        34,
      ),
    false,
    'chip',
  )
}

// ---- Bộ lọc ----------------------------------------------------------------

const KINDS: { id: StatsView['kind']; title: string }[] = [
  { id: 'all', title: 'Mọi việc' },
  { id: 'repeat', title: 'Việc lặp' },
  { id: 'once', title: 'Việc một lần' },
]

const COLORS: { id: StatsView['color']; title: string }[] = [
  { id: 'channel', title: 'Theo channel' },
  { id: 'priority', title: 'Theo ưu tiên' },
  { id: 'kind', title: 'Lặp hay một lần' },
]

async function exportCsv($: $, s: Scene, range: Range): Promise<void> {
  await saveFile(
    $,
    `snow-rise-${range.from}-den-${range.to}.csv`,
    csvOf(await load($), range, s.v.stats, s.now),
  )
}

function controls($: $, s: Scene, range: Range): RenderElement {
  const { Box } = s.kit
  const { stats } = s.v
  const flags = PRIORITIES.filter(p => stats.priorities.includes(p.id))
  const kind = KINDS.find(k => k.id === stats.kind)

  return (
    <Box justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={0.8} width="100%">
      <Box alignItems="center" flexWrap="wrap" gap={0.8}>
        {channelFilter($, s, 'stats-filter', stats.channels, channels =>
          show($, v => ({ stats: { ...v.stats, channels } })),
        )}
        {dropdown(
          $,
          s,
          'stats-priority',
          'Lọc theo ưu tiên',
          chipLabel(
            s,
            flags.length === 0 ? 'Ưu tiên' : flags.map(p => p.title).join(', '),
            'flag',
            flags.length === 0 ? COLOR.soft : COLOR.accent,
          ),
          () =>
            menuBox(
              s,
              PRIORITIES.map(p =>
                menuItem(
                  s,
                  `stats-priority-${p.id}`,
                  p.title,
                  () =>
                    show($, v => ({
                      stats: {
                        ...v.stats,
                        priorities: v.stats.priorities.includes(p.id)
                          ? v.stats.priorities.filter(id => id !== p.id)
                          : [...v.stats.priorities, p.id],
                      },
                    })),
                  { mark: priorityMark(s, p), isOn: stats.priorities.includes(p.id) },
                ),
              ),
              24,
              'Lọc theo ưu tiên:',
            ),
          false,
          'chip',
        )}
        {dropdown(
          $,
          s,
          'stats-kind',
          'Lọc theo loại việc',
          chipLabel(
            s,
            kind?.title ?? '',
            'repeat',
            stats.kind === 'all' ? COLOR.soft : COLOR.accent,
          ),
          () =>
            menuBox(
              s,
              KINDS.map(k =>
                menuItem(s, `stats-kind-${k.id}`, k.title, () => setStats($, { kind: k.id }), {
                  isOn: k.id === stats.kind,
                }),
              ),
              22,
            ),
          false,
          'chip',
        )}
      </Box>
      <Box alignItems="center" gap={0.8}>
        {textButton(
          s,
          'stats-weekend',
          'Cuối tuần',
          () => setStats($, { hasWeekend: !stats.hasWeekend }),
          stats.hasWeekend ? { isOn: true, name: 'check' } : {},
        )}
        {textButton(s, 'stats-csv', 'Xuất CSV', () => exportCsv($, s, range))}
      </Box>
    </Box>
  )
}

// ---- Thẻ số ----------------------------------------------------------------

export const tile = (
  s: Scene,
  label: string,
  value: string,
  note: string,
  width?: number,
): RenderElement => {
  const { Box, Text } = s.kit

  return (
    <Box
      flexDirection="column"
      flexGrow={1}
      {...(width === undefined ? { minWidth: 15 } : { width })}
      padding={0}
      paddingX={2.1}
      paddingY={1.4}
      borderStyle={CORNER}
      borderColor={COLOR.card}
      backgroundColor={COLOR.card}
    >
      {overline(s, label)}
      <Text size="title" weight="semibold" color={COLOR.ink} tabular>
        {value}
      </Text>
      <Text size="caption" weight="medium" color={COLOR.soft}>
        {note}
      </Text>
    </Box>
  )
}

const tiles = (s: Scene, stats: Stats): RenderElement => {
  const { Box } = s.kit
  const { actualMinutes, planMinutes, activeDays, doneCount, taskCount } = stats
  const share = planMinutes === 0 ? 0 : Math.round((actualMinutes / planMinutes) * 100)
  const room = Math.min(WIDEST, s.columns)
  // Bốn thẻ một hàng, chật thì hai hàng hai thẻ; bề rộng bằng nhau.
  const inRow = room >= 72 ? 4 : 2
  const width = Math.floor(((room - TILE_GAP * (inRow - 1)) / inRow) * 10) / 10 - 0.1

  return (
    <Box gap={TILE_GAP} flexWrap="wrap" width="100%">
      {tile(s, 'Thực tế', duration(actualMinutes), `${share}% Kế hoạch`, width)}
      {tile(s, 'Kế hoạch', duration(planMinutes), `${taskCount} việc`, width)}
      {tile(
        s,
        'Trung bình ngày',
        duration(activeDays === 0 ? 0 : Math.round(actualMinutes / activeDays)),
        `${activeDays} ngày có làm`,
        width,
      )}
      {tile(s, 'Đã xong', String(doneCount), `trên ${taskCount} việc`, width)}
    </Box>
  )
}

// ---- Từng ngày -------------------------------------------------------------

const legend = (s: Scene, items: { title: string; source: string }[]): RenderElement => {
  const { Box, Text } = s.kit

  return (
    <Box flexWrap="wrap" alignItems="center" gap={1.8}>
      {items.map(({ title, source }) => (
        <Box alignItems="center" gap={0.8}>
          {picture(s, source, title, '■')}
          <Text size="caption" weight="medium" color={COLOR.soft}>
            {title}
          </Text>
        </Box>
      ))}
    </Box>
  )
}

const PAIR = [
  { title: 'Kế hoạch', source: swatch(PLANNED) },
  { title: 'Thực tế', source: swatch(ACTUAL) },
]

/** Nút nhiều nấc: các nấc nằm chung một khung. */
const segmented = <T extends string>(
  s: Scene,
  key: string,
  items: { id: T; title: string }[],
  current: T,
  onPick: (id: T) => unknown,
): RenderElement => {
  const { Box, Button, Text } = s.kit

  return (
    <Box
      height={1.3}
      padding={0}
      alignItems="stretch"
      flexShrink={0}
      borderStyle={CORNER}
      borderColor={COLOR.strong}
    >
      {items.map(item => (
        <Button key={`${key}-${item.id}`} label={item.title} plain onPress={() => void onPick(item.id)}>
          <Box
            key={`${key}-${item.id}-box`}
            height={1.2}
            paddingX={1}
            alignItems="center"
            backgroundColor={item.id === current ? COLOR.on : COLOR.none}
            hover={{ backgroundColor: item.id === current ? COLOR.lit : COLOR.on }}
          >
            <Text
              size="caption"
              weight="semibold"
              color={item.id === current ? COLOR.ink : COLOR.soft}
              wrap="end"
            >
              {item.title}
            </Text>
          </Box>
        </Button>
      ))}
    </Box>
  )
}

/** Hình của biểu đồ; nơi không vẽ được hình thì là chữ. */
const chart = (s: Scene, source: string, text: string): RenderElement => {
  const { Svg, Text } = s.kit

  return Svg === undefined ? (
    <Text color={COLOR.soft}>{text}</Text>
  ) : (
    <Svg source={source} alt={text} isInteractive />
  )
}

const stepText = (stats: Stats): string =>
  stats.steps
    .map(
      x =>
        `${stats.isWeekly ? rangeLabel(x.from, x.to) : dayName(x.from, '')} ${duration(x.actualMinutes)} / ${duration(x.planMinutes)}`,
    )
    .join(', ')
    .slice(0, 900)

const nothing = (s: Scene, text: string): RenderElement => {
  const { Box, Text } = s.kit

  return (
    <Box width="100%" paddingY={1.4} justifyContent="center">
      <Text weight="medium" color={COLOR.faint}>
        {text}
      </Text>
    </Box>
  )
}

type Column = { title: string; width: number }

/** Bảng số: cột đầu lấy hết chỗ còn lại, các cột sau canh phải. */
const table = (s: Scene, first: string, columns: Column[], rows: [RenderElement, ...string[]][]): RenderElement => {
  const { Box, Text } = s.kit

  return (
    <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0} width="100%">
      <Box alignItems="center" height={1.5} width="100%">
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Text size="caption" weight="medium" color={COLOR.soft} wrap="end">
            {first}
          </Text>
        </Box>
        {columns.map(({ title, width }) => (
          <Box width={width} flexShrink={0} justifyContent="flex-end">
            <Text size="caption" weight="medium" color={COLOR.soft} wrap="end">
              {title}
            </Text>
          </Box>
        ))}
      </Box>
      {rows.flatMap(([name, ...values]) => [
        rule(s),
        <Box alignItems="center" height={2.1} width="100%">
          <Box flexGrow={1} flexShrink={1} minWidth={0}>
            {name}
          </Box>
          {values.map((value, i) => (
            <Box width={columns[i]?.width ?? 8} flexShrink={0} justifyContent="flex-end">
              <Text size="caption" weight="medium" color={columns[i]?.title === 'Thực tế' ? COLOR.ink : COLOR.soft} tabular>
                {value}
              </Text>
            </Box>
          ))}
        </Box>,
      ])}
    </Box>
  )
}

const name = (s: Scene, text: string, mark?: RenderElement): RenderElement => {
  const { Box, Text } = s.kit

  return (
    <Box alignItems="center" gap={0.8} width="100%">
      {mark}
      <Box flexShrink={1} minWidth={0}>
        <Text weight="medium" color={COLOR.ink} wrap="end">
          {text}
        </Text>
      </Box>
    </Box>
  )
}

/** Khối "Từng ngày" không có nút: dùng cho Nhìn lại tuần. */
const stepPicture = (s: Scene, stats: Stats, mode: StatsView['mode'], width: number): RenderElement =>
  chart(
    s,
    stepChart(stats, mode, s.today, Math.round((width - PADDING) * COLUMN_PX)),
    stepText(stats),
  )

function stepPanel($: $, s: Scene, stats: Stats, range: Range, width: number): RenderElement {
  const { Box, Text } = s.kit
  const { mode, color, hasTable, hasWeekend } = s.v.stats
  const isEmpty = stats.actualMinutes + stats.planMinutes === 0
  // Mod chỉ giữ sự kiện từ đầu tháng trước: xa hơn thì không biết, nên không nói.
  const knowsMeetings = s.d.google.isOn && keyStart(range.from) >= windowOf(s.now).from
  const meetings = knowsMeetings ? meetingsIn(s.d, range, hasWeekend) : undefined

  return panel(s, [
    stackUp(
      s,
      [
        <Box justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={0.8} width="100%">
          {blockTitle(s, stats.isWeekly ? 'Từng tuần' : 'Từng ngày')}
          <Box alignItems="center" gap={0.8}>
            {mode === 'actual' &&
              dropdown(
                $,
                s,
                'stats-color',
                'Tô màu theo',
                chipLabel(s, COLORS.find(c => c.id === color)?.title ?? ''),
                () =>
                  menuBox(
                    s,
                    COLORS.map(c =>
                      menuItem(s, `stats-color-${c.id}`, c.title, () => setStats($, { color: c.id }), {
                        isOn: c.id === color,
                      }),
                    ),
                    22,
                    'Tô màu:',
                  ),
                false,
                'chip',
              )}
            {segmented(
              s,
              'stats-mode',
              [
                { id: 'actual', title: 'Thực tế' },
                { id: 'both', title: 'Kế hoạch và Thực tế' },
              ],
              mode,
              id => setStats($, { mode: id }),
            )}
          </Box>
        </Box>,
        isEmpty ? nothing(s, 'Chưa có giờ nào') : stepPicture(s, stats, mode, width),
        !isEmpty &&
          legend(
            s,
            mode === 'both'
              ? PAIR
              : [
                  ...stats.groups.map(g => ({ title: g.title, source: swatch(g.color) })),
                  { title: 'Kế hoạch', source: dashMark },
                ],
          ),
        meetings !== undefined && rule(s),
        meetings !== undefined && (
          <Box alignItems="center" gap={0.8}>
            {symbol(s, 'calendar', COLOR.soft, 14)}
            <Text size="caption" weight="medium" color={COLOR.soft} tabular>
              {`${meetings.count} cuộc họp · ${duration(meetings.minutes)}`}
            </Text>
          </Box>
        ),
        !isEmpty && rule(s),
        !isEmpty &&
          textPress(
            s,
            'stats-table',
            hasTable ? 'Đóng bảng số' : 'Mở bảng số',
            () => setStats($, { hasTable: !hasTable }),
            [
              <Text size="caption" weight="semibold" color={COLOR.soft}>
                Bảng số
              </Text>,
              symbol(s, hasTable ? 'close' : 'open', COLOR.soft, 13),
            ],
            { isRow: true, gap: 0.6 },
          ),
        !isEmpty &&
          hasTable &&
          table(
            s,
            stats.isWeekly ? 'Tuần' : 'Ngày',
            [
              { title: 'Kế hoạch', width: 9 },
              { title: 'Thực tế', width: 9 },
              { title: 'Đã xong', width: 9 },
            ],
            stats.steps.map(x => [
              name(s, stats.isWeekly ? rangeLabel(x.from, x.to) : dayName(x.from, s.today)),
              duration(x.planMinutes),
              duration(x.actualMinutes),
              String(x.doneCount),
            ]),
          ),
      ],
      0.8,
    ),
  ])
}

// ---- Bốn khối dưới ---------------------------------------------------------

const DONUT_PX = 147
const DONUT = DONUT_PX / COLUMN_PX
/** Dài hơn chừng này thì cắt: phần đuôi toàn việc vài phút. */
const ROWS = 8

const TIMES: Column[] = [
  { title: 'Kế hoạch', width: 8.6 },
  { title: 'Thực tế', width: 7.6 },
]

function channelPanel(s: Scene, stats: Stats, width: number): RenderElement {
  const { Box } = s.kit
  const isWide = width - PADDING >= DONUT + 40
  const shares = stats.channels

  return panel(s, [
    blockTitle(s, 'Theo channel'),
    shares.length === 0 ? (
      nothing(s, 'Chưa có giờ nào')
    ) : (
      <Box
        flexDirection={isWide ? 'row' : 'column'}
        alignItems={isWide ? 'flex-start' : 'center'}
        gap={isWide ? 2.4 : 0.8}
        width="100%"
      >
        {stats.actualMinutes > 0 && s.kit.Svg !== undefined && (
          <Box flexShrink={0} paddingTop={0.4}>
            {chart(s, donut(shares, DONUT_PX), 'Thực tế theo channel')}
          </Box>
        )}
        {table(
          s,
          'Channel',
          [...TIMES, { title: 'Tỉ lệ', width: 6 }],
          shares.map(x => [
            name(s, x.title, picture(s, swatch(x.color), x.title, '■')),
            duration(x.planMinutes),
            duration(x.actualMinutes),
            `${stats.actualMinutes === 0 ? 0 : Math.round((x.actualMinutes / stats.actualMinutes) * 100)}%`,
          ]),
        )}
      </Box>
    ),
  ])
}

/** Một khối bảng có thanh mảnh dưới tên: Theo mục tiêu, Theo việc. */
const sharePanel = (
  s: Scene,
  title: string,
  first: string,
  shares: Share[],
  hasCount: boolean,
): RenderElement => {
  const { Box, Text } = s.kit
  const most = Math.max(1, ...shares.map(x => x.actualMinutes))
  const shown = shares.slice(0, ROWS)

  return panel(s, [
    blockTitle(s, title),
    shown.length === 0
      ? nothing(s, 'Chưa có giờ nào')
      : table(
          s,
          first,
          [...(hasCount ? [{ title: 'Việc', width: 5 }] : []), ...TIMES],
          shown.map(x => [
            <Box flexDirection="column" gap={0.25} width="100%" paddingRight={1}>
              {name(s, x.title)}
              {thin(s, x.actualMinutes / most, x.color)}
            </Box>,
            ...(hasCount ? [String(x.count)] : []),
            duration(x.planMinutes),
            duration(x.actualMinutes),
          ]),
        ),
    shares.length > ROWS && (
      <Text size="caption" weight="medium" color={COLOR.faint}>
        {`và ${shares.length - ROWS} mục nữa trong tệp CSV`}
      </Text>
    ),
  ])
}

/** Thanh cao 3 px. */
const thin = (s: Scene, share: number, color: string): RenderElement => {
  const { Box } = s.kit

  return (
    <Box height={0.15} width="100%" backgroundColor={COLOR.rule}>
      {share > 0 && (
        <Box
          height={0.15}
          width={`${Math.max(1, Math.round(share * 100))}%`}
          backgroundColor={color}
        />
      )}
    </Box>
  )
}

const sizePanel = (s: Scene, stats: Stats, width: number): RenderElement =>
  panel(s, [
    blockTitle(s, 'Kế hoạch và Thực tế theo cỡ việc'),
    stats.sizes.length === 0
      ? nothing(s, 'Chưa có việc nào xong mà có bấm giờ')
      : chart(
          s,
          sizeChart(stats.sizes, Math.round((width - PADDING) * COLUMN_PX)),
          stats.sizes
            .map(x => `${x.title} ${duration(x.actualMinutes)} / ${duration(x.planMinutes)}`)
            .join(', '),
        ),
    stats.sizes.length > 0 && legend(s, PAIR),
  ])

// ---- Cả màn ----------------------------------------------------------------

export function statsScreen($: $, s: Scene): RenderElement {
  const { Box } = s.kit
  const { stats: filter } = s.v
  const range = rangeOf(filter, s.day)
  const stats = statsOf(s.d, range, filter, filter.color, s.now)
  const width = Math.min(WIDEST, s.columns)
  const isTwo = width >= TWO_COLUMNS
  const left = isTwo ? Math.floor((width - GAP) * 0.46) : width
  const right = isTwo ? width - GAP - left : width
  const pair = (a: (width: number) => RenderElement, b: (width: number) => RenderElement): RenderElement => (
    <Box
      flexDirection={isTwo ? 'row' : 'column'}
      alignItems={isTwo ? 'stretch' : 'flex-start'}
      gap={isTwo ? GAP : 1}
      width="100%"
    >
      <Box width={left} flexShrink={0} alignItems="stretch">
        {a(left)}
      </Box>
      <Box width={right} flexShrink={0} alignItems="stretch">
        {b(right)}
      </Box>
    </Box>
  )

  return (
    <Box flexDirection="column" width={width}>
      {stackUp(
        s,
        [
          heading(s, 'Số liệu', rangeLabel(range.from, range.to)),
          controls($, s, range),
          tiles(s, stats),
          stepPanel($, s, stats, range, width),
          pair(
            w => channelPanel(s, stats, w),
            () => sharePanel(s, 'Theo mục tiêu', 'Mục tiêu', stats.goals, true),
          ),
          pair(
            () => sharePanel(s, 'Theo việc', 'Việc', stats.tasks, false),
            w => sizePanel(s, stats, w),
          ),
        ],
        1,
      )}
    </Box>
  )
}

/** Thẻ số và biểu đồ của một tuần, cho Nhìn lại tuần. */
export const weekNumbers = (s: Scene, monday: string): RenderElement[] => {
  const range = { from: mondayOf(monday), to: addDays(mondayOf(monday), 6) }
  const stats = statsOf(s.d, range, EVERYTHING, 'channel', s.now)

  return [
    tiles(s, stats),
    panel(s, [
      blockTitle(s, 'Từng ngày'),
      stepPicture(s, stats, 'both', Math.min(WIDEST, s.columns)),
      legend(s, PAIR),
    ]),
  ]
}
