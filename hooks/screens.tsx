// Các màn của pane: thanh bên trái, vùng chính, thanh bên phải.

import type { RenderElement } from 'claude-code'

import type { CalendarSpan, Data, Screen, SideTab, Task } from '../types'
import { boardOf, MAIN_PAD, mainRoom } from './boards'
import { changesOf } from './changes'
import { COLOR, CORNER } from './colors'
import {
  addDays,
  addMonths,
  clockTime,
  dateKey,
  dayLabel,
  dayName,
  daysBetween,
  duration,
  length,
  mondayOf,
  pad,
  rangeLabel,
  shortDay,
  toMinutes,
  weekday,
  weekDays,
} from './dates'
import {
  goalTotals,
  goalsOf,
  isPastShutdown,
  loadOf,
  tasksOn,
  toReview,
  weekStats,
} from './day'
import { hideCalendar } from './google'
import {
  type $,
  change,
  focusOn,
  go,
  goSettings,
  hush,
  openPane,
  openPopup,
  openTarget,
  show,
  togglePip,
  tweak,
  undoLast,
} from './io'
import { type Board, type Lane, type Panel, GUTTER, LANE_GAP, layOut } from './lanes'
import {
  BUCKETS,
  LEVELS,
  PRIORITIES,
  actualMs,
  channelOf,
  closeRun,
  hoursOn,
  logsNow,
  pullToday,
  putTask,
  restoreTask,
  resumeRest,
  setActual,
  setDone,
  setPlan,
  startRest,
  trashDaysLeft,
} from './model'
import {
  addButton,
  bar,
  bigButton,
  CH_PX,
  channelFilter,
  channelMark,
  chipButton,
  chipLabel,
  colorDot,
  COLUMN_PX,
  dropdown,
  goalCard,
  heading,
  iconButton,
  isNarrow,
  markPress,
  menuBox,
  menuItem,
  menuRule,
  monthPicker,
  overline,
  panel,
  picture,
  planMenu,
  priorityMark,
  stackUp,
  startTask,
  symbol,
  taskCard,
  textButton,
  textPress,
  wishField,
  withTip,
  type Child,
  type Scene,
  type TipSide,
} from './parts'
import { type IconName, checkCircle, goalChart, PLANNED, SHADE_PX, sideShade } from './pictures'
import { newGoal, newTask, popupLayer, subtaskKey, subtaskList, taskNote } from './popups'
import {
  CLOSE_DAY_PROMPT,
  TIDY_PROMPT,
  planDayPrompt,
  planWeekPrompt,
  reviewWeekPrompt,
} from './prompts'
import { searchFields } from './search'
import { settingsScreen } from './settings'
import { rangeMenu, statsScreen, tile, turnStats, weekNumbers } from './stats'
import { welcomeFrame, welcomeStep } from './welcome'

const NAV_WIDE = 27
const NAV_NARROW = 7
const SIDE = 36
const RAIL = 6
/** Thanh công cụ và viền, lề của tấm chính: phần còn lại của pane là vùng kéo thả. */
const BAR = 2.2
const CHROME_ROWS = BAR + 0.9
/** Pane rộng từ ngần này cột thì thanh bên trái tự mở. */
const NAV_OPENS_AT = 96
/** Vùng chính phải còn ít nhất ngần này cột thì mới hiện thanh bên phải. */
const MAIN_MIN = 48
/** Vùng chính hẹp hơn mức này thì nút trên thanh công cụ bỏ chữ. */
const BAR_WIDE = 74
const BAR_TIGHT = 58
/** Dòng "Claude đã thay đổi n mục" cần thêm chừng này mới đủ chỗ. */
const BAR_NOTE = 98
const BOARD_COLUMN = 31
const HOURS_COLUMN = 9

const NAV: { title?: string; items: { screen: Screen; title: string; icon: IconName }[] }[] = [
  {
    items: [
      { screen: 'today', title: 'Hôm nay', icon: 'today' },
      { screen: 'week', title: 'Tuần này', icon: 'week' },
      { screen: 'board', title: 'Bảng', icon: 'board' },
      { screen: 'calendar', title: 'Lịch', icon: 'calendar' },
      { screen: 'focus', title: 'Tập trung', icon: 'focus' },
      { screen: 'stats', title: 'Số liệu', icon: 'stats' },
    ],
  },
  {
    title: 'Mỗi ngày',
    items: [
      { screen: 'plan-day', title: 'Lập kế hoạch ngày', icon: 'sunrise' },
      { screen: 'close-day', title: 'Tổng kết ngày', icon: 'moon' },
    ],
  },
  {
    title: 'Mỗi tuần',
    items: [
      { screen: 'plan-week', title: 'Lập kế hoạch tuần', icon: 'plan' },
      { screen: 'review-week', title: 'Nhìn lại tuần', icon: 'review' },
    ],
  },
  {
    items: [
      { screen: 'drift', title: 'Lưu trữ', icon: 'drift' },
      { screen: 'trash', title: 'Thùng rác', icon: 'trash' },
      { screen: 'settings', title: 'Cài đặt', icon: 'settings' },
    ],
  },
]

// Thanh bên của một màn hiện bản gọn của màn khác, không lặp màn đang mở (ADR-0008).
const SIDE_TABS: Partial<Record<Screen, SideTab[]>> = {
  today: ['calendar', 'goals', 'drift', 'search'],
  board: ['calendar', 'goals', 'drift', 'search'],
  calendar: ['today', 'goals', 'drift', 'search'],
  drift: ['today', 'calendar', 'goals', 'search'],
}

/** Màn vẽ bằng vùng kéo thả. */
const BOARD_SCREENS: Screen[] = ['today', 'board', 'calendar', 'drift']

const SIDE_TITLES: Record<SideTab, { title: string; icon: IconName }> = {
  today: { title: 'Hôm nay', icon: 'plan' },
  calendar: { title: 'Lịch', icon: 'calendar' },
  goals: { title: 'Mục tiêu', icon: 'target' },
  drift: { title: 'Lưu trữ', icon: 'drift' },
  search: { title: 'Tìm kiếm', icon: 'search' },
}

/** Ngày mà màn Lập kế hoạch ngày đang lập: hết giờ làm thì là ngày mai. */
const planTarget = (d: Data, now: number): string =>
  isPastShutdown(d, now) ? addDays(dateKey(now), 1) : dateKey(now)

/** Tuần mà màn Lập kế hoạch tuần đang lập: Chủ Nhật thì là tuần sau. */
const planWeekTarget = (today: string): string => mondayOf(addDays(today, 1))

const weekLabel = (monday: string): string => rangeLabel(monday, addDays(monday, 6))

/** Nghi thức đã làm xong thì có dấu tick. */
const isRitualDone = (s: Scene, screen: Screen): boolean => {
  const { rituals } = s.d

  return (
    (screen === 'plan-day' && rituals.planDay === planTarget(s.d, s.now)) ||
    (screen === 'close-day' && rituals.closeDay === s.today) ||
    (screen === 'plan-week' && rituals.planWeek === planWeekTarget(s.today)) ||
    (screen === 'review-week' && rituals.reviewWeek === mondayOf(s.today))
  )
}

async function finishRitual(
  $: $,
  patch: Data['rituals'],
  screen: Screen,
  then: (d: Data, now: number) => Data = d => d,
): Promise<void> {
  await tweak($, (d, now) => {
    const after = then(d, now)

    return { ...after, rituals: { ...after.rituals, ...patch } }
  })
  await go($, screen)
}

// ---- Khung -----------------------------------------------------------------

function navigation($: $, s: Scene, isOpen: boolean): RenderElement {
  const { Box, Button, Text } = s.kit
  const item = (screen: Screen, title: string, name: IconName): RenderElement => {
    const isDone = isRitualDone(s, screen)
    const key = `go-${screen}`
    const button = (
      <Button key={key} label={title} plain onPress={() => void go($, screen)}>
        <Box
          key={`${key}-box`}
          width={isOpen ? NAV_WIDE - 3.8 : NAV_NARROW - 1.8}
          height={isOpen ? 1.4 : 1.7}
          padding={0}
          paddingX={isOpen ? 0.8 : 0}
          alignItems="center"
          justifyContent={isOpen ? 'space-between' : 'center'}
          borderStyle={CORNER}
          borderColor={s.v.screen === screen ? COLOR.selected : COLOR.none}
          backgroundColor={s.v.screen === screen ? COLOR.selected : COLOR.none}
          hover={{ backgroundColor: s.v.screen === screen ? COLOR.on : COLOR.selected }}
        >
          <Box alignItems="center" gap={1.1}>
            {symbol(s, name, isDone ? COLOR.faint : COLOR.soft, isOpen ? 16 : 20)}
            {isOpen && (
              <Text weight="medium" color={isDone ? COLOR.faint : COLOR.navInk} wrap="end">
                {title}
              </Text>
            )}
          </Box>
          {isOpen && isDone && symbol(s, 'check', COLOR.faint, 13)}
        </Box>
      </Button>
    )

    // Nằm trong một hàng thì nút rộng đúng bằng khung của nó, lớp phủ của app không thò ra.
    return isOpen ? <Box>{button}</Box> : withTip(s, key, title, button, 'right')
  }

  return (
    <Box
      flexDirection="column"
      gap={2}
      width={isOpen ? NAV_WIDE : NAV_NARROW}
      flexShrink={0}
      paddingX={isOpen ? 1.6 : 0.9}
      paddingTop={1.4}
      paddingBottom={1}
      backgroundColor={COLOR.nav}
    >
      <Box
        justifyContent={isOpen ? 'space-between' : 'center'}
        alignItems="center"
        paddingLeft={isOpen ? 1 : 0}
      >
        {isOpen && (
          <Text size="heading" weight="semibold" color={COLOR.soft}>
            Snow Rise
          </Text>
        )}
        {iconButton(
          s,
          'nav-toggle',
          isOpen ? 'Thu gọn thanh bên' : 'Mở thanh bên',
          isOpen ? 'collapse' : 'extend',
          () => show($, { isNavOpen: !isOpen }),
          isOpen ? 14 : 18,
        )}
      </Box>
      {NAV.map((group, index) => (
        <Box key={`nav-group-${index}`} flexDirection="column" gap={0.2}>
          {isOpen && group.title !== undefined && (
            <Box paddingLeft={1} paddingBottom={0.6}>
              {overline(s, group.title)}
            </Box>
          )}
          {group.items.map(({ screen, title, icon }) => item(screen, title, icon))}
        </Box>
      ))}
    </Box>
  )
}

/** Màn nào lật được ngày, tuần, tháng; `turn` là ngày xem sau một lần lật. */
const stepperOf = (
  s: Scene,
): { turn: (step: number) => string; unit: 'day' | 'week' | 'month' } | undefined => {
  const { screen, span } = s.v

  if (screen === 'calendar' && span === 'month') {
    return { turn: step => addMonths(s.day, step), unit: 'month' }
  }

  if (screen === 'calendar' && span === 'three') {
    return { turn: step => addDays(s.day, step * 3), unit: 'day' }
  }

  if (screen === 'today' || screen === 'board' || (screen === 'calendar' && span === 'day')) {
    return { turn: step => addDays(s.day, step), unit: 'day' }
  }

  return ['calendar', 'week', 'stats', 'review-week'].includes(screen)
    ? { turn: step => addDays(s.day, step * 7), unit: 'week' }
    : undefined
}

const NOW: Record<'day' | 'week' | 'month', string> = {
  day: 'Quay lại hôm nay',
  week: 'Quay lại tuần này',
  month: 'Quay lại tháng này',
}

/** "07–13/12", hay "28/12–03/01" khi tuần nằm giữa hai tháng. */
const weekRange = (monday: string): string => {
  const sunday = addDays(monday, 6)

  return monday.slice(0, 7) === sunday.slice(0, 7)
    ? `${monday.slice(8)}–${shortDay(sunday)}`
    : `${shortDay(monday)}–${shortDay(sunday)}`
}

/** Chữ trên nút ngày: đang xem lúc nào (bang-va-lich.md mục 3.8). */
const whenLabel = (s: Scene, unit: 'day' | 'week' | 'month'): string => {
  if (unit === 'month') {
    return `Tháng ${Number(s.day.slice(5, 7))}, ${s.day.slice(0, 4)}`
  }

  if (unit === 'day') {
    return dayName(s.day, s.today)
  }

  const monday = mondayOf(s.day)
  const weeks = Math.round(daysBetween(mondayOf(s.today), monday) / 7)

  return weeks === 0
    ? 'Tuần này'
    : weeks === -1
      ? 'Tuần trước'
      : weeks === 1
        ? 'Tuần sau'
        : weekRange(monday)
}

/** Nút ngày: mở ra để về hôm nay, hay chọn một ngày bất kỳ. */
function whenMenu($: $, s: Scene, unit: 'day' | 'week' | 'month', isBrief: boolean): RenderElement {
  return dropdown(
    $,
    s,
    'home',
    'Chọn ngày xem',
    chipLabel(s, whenLabel(s, unit), isBrief ? undefined : 'calendar'),
    () =>
      menuBox(
        s,
        [
          menuItem(s, 'home-now', NOW[unit], () => show($, { day: null, menu: null, month: null })),
          menuRule(s),
          monthPicker($, s, 'home-day', s.day, day => show($, { day, menu: null, month: null })),
        ],
        34,
      ),
    false,
    'chip',
  )
}

const SPANS: { id: CalendarSpan; title: string }[] = [
  { id: 'day', title: 'Ngày' },
  { id: 'three', title: '3 ngày' },
  { id: 'workweek', title: '5 ngày' },
  { id: 'week', title: 'Tuần' },
  { id: 'month', title: 'Tháng' },
]

function priorityFilter($: $, s: Scene, isBrief = false): RenderElement {
  const picked = s.v.driftPriorities
  const names = PRIORITIES.filter(p => picked.includes(p.id)).map(p => p.title)

  return dropdown(
    $,
    s,
    'drift-priorities',
    'Lọc theo ưu tiên',
    chipLabel(
      s,
      isBrief ? '' : names.length === 0 ? 'Ưu tiên' : names.join(', '),
      'flag',
      names.length === 0 ? COLOR.soft : COLOR.accent,
    ),
    () =>
      menuBox(
        s,
        PRIORITIES.map(p =>
          menuItem(
            s,
            `drift-priorities-${p.id}`,
            p.title,
            () =>
              show($, {
                driftPriorities: picked.includes(p.id)
                  ? picked.filter(id => id !== p.id)
                  : [...picked, p.id],
              }),
            { mark: priorityMark(s, p), isOn: picked.includes(p.id) },
          ),
        ),
        24,
        'Lọc theo ưu tiên:',
      ),
    false,
    'chip',
  )
}

function undoButton($: $, s: Scene, isBrief: boolean): RenderElement | null {
  const { undo } = s.d

  if (undo === null) {
    return null
  }

  if (undo.by !== 'agent') {
    return chipButton(s, 'undo', 'Hoàn tác', 'undo', () => undoLast($), 'below-end')
  }

  const count = changesOf(s.d, s.now).length

  return textButton(
    s,
    'undo',
    isBrief ? String(count) : `Claude đã thay đổi ${count} mục`,
    () => openPopup($, { kind: 'changes' }),
    { name: 'undo' },
  )
}

/** Menu Hiện lịch: Snow Rise, từng lịch Google, việc đã hoàn thành (FR-HN-25). */
function calendarMenu($: $, s: Scene, isBrief: boolean, isRight = false): RenderElement {
  const { hidden } = s.v
  const { google } = s.d
  const flip = (name: 'snow' | 'done'): unknown =>
    show($, v => ({
      hidden: v.hidden.includes(name) ? v.hidden.filter(x => x !== name) : [...v.hidden, name],
    }))

  return dropdown(
    $,
    s,
    'calendars',
    'Hiện lịch',
    chipLabel(s, isBrief ? '' : 'Hiện lịch', 'eye'),
    () =>
      menuBox(
        s,
        [
          menuItem(s, 'calendars-snow', 'Snow Rise', () => flip('snow'), {
            mark: colorDot(s, COLOR.accent),
            isOn: !hidden.includes('snow'),
          }),
          ...(google.isOn ? google.calendars.filter(c => c.isOn) : []).map(c =>
            menuItem(
              s,
              `calendars-${c.id}`,
              c.name,
              () => hideCalendar($, c.id, c.isHidden !== true),
              { mark: colorDot(s, c.color), isOn: c.isHidden !== true },
            ),
          ),
          menuItem(s, 'calendars-done', 'Việc đã hoàn thành', () => flip('done'), {
            mark: symbol(s, 'check', COLOR.soft, 13),
            isOn: !hidden.includes('done'),
          }),
          menuItem(
            s,
            'calendars-manage',
            google.isOn ? 'Quản lý lịch…' : 'Kết nối Google Calendar…',
            () => goSettings($, 'google'),
            { isLink: true },
          ),
        ],
        31.6,
        'Hiện lịch:',
      ),
    isRight,
    'chip',
  )
}

function toolbar(
  $: $,
  s: Scene,
  hasRail: boolean,
  side: SideTab | null,
  width: number,
): RenderElement {
  const { Box } = s.kit
  const { screen, span } = s.v
  const stepper = stepperOf(s)
  // Tab Hôm nay của thanh phải mang nút lọc ở đầu của nó.
  const hasFilter =
    side !== 'today' && (screen === 'today' || screen === 'board' || screen === 'calendar')
  const isBrief = isNarrow(s) || width < BAR_WIDE
  const isTight = width < BAR_TIGHT
  const place =
    screen === 'drift'
      ? { bucket: 'draft' as const }
      : { date: screen === 'today' && s.day > s.today ? s.day : s.today }
  const add = (): unknown => openPopup($, newTask(place))
  const isStale = screen === 'drift' && toReview(s.d, s.now).length > 0

  const turn = (step: number): unknown =>
    stepper === undefined
      ? undefined
      : screen === 'stats'
        ? turnStats($, s, step)
        : show($, { day: stepper.turn(step) })

  return (
    <Box
      justifyContent="space-between"
      alignItems="center"
      gap="sm"
      height={BAR}
      width={width}
      flexShrink={0}
      paddingX={1.3}
    >
      <Box alignItems="center" gap={isBrief ? 0.7 : 1.1}>
        {stepper !== undefined && chipButton(s, 'prev', 'Lùi lại', 'left', () => turn(-1))}
        {stepper !== undefined && chipButton(s, 'next', 'Tới tiếp', 'right', () => turn(1))}
        {stepper !== undefined &&
          (screen === 'stats' ? rangeMenu($, s, isBrief) : whenMenu($, s, stepper.unit, isBrief))}
        {hasFilter &&
          channelFilter($, s, 'filter', s.v.channels, channels => show($, { channels }), {
            isBrief,
          })}
        {screen === 'drift' &&
          channelFilter(
            $,
            s,
            'drift-filter',
            s.v.driftChannels,
            driftChannels => show($, { driftChannels }),
            { isBrief },
          )}
        {screen === 'drift' && priorityFilter($, s)}
        {screen === 'calendar' && calendarMenu($, s, isBrief)}
        {screen === 'focus' &&
          s.d.running !== null &&
          textButton(
            s,
            'focus-rest',
            `Nghỉ ${s.d.focus.restMinutes} phút`,
            () =>
              show($, { focusId: s.d.running?.taskId ?? null }).then(() =>
                tweak($, (d, now) => startRest(d, now)),
              ),
            { name: 'focus' },
          )}
      </Box>
      <Box alignItems="center" gap={isBrief ? 0.7 : 1.1}>
        {undoButton($, s, isNarrow(s) || width < BAR_NOTE)}
        {isStale &&
          textButton(
            s,
            'tidy',
            isBrief ? 'Dọn' : 'Nhờ Claude dọn',
            () => $.prompt.submit({ text: TIDY_PROMPT }),
            { name: 'bolt' },
          )}
        {screen === 'calendar' &&
          dropdown(
            $,
            s,
            'span',
            'Kiểu xem',
            chipLabel(s, SPANS.find(x => x.id === span)?.title ?? '', isBrief ? undefined : 'calendar'),
            () =>
              menuBox(
                s,
                SPANS.map(x =>
                  menuItem(s, `span-${x.id}`, x.title, () => show($, { span: x.id, menu: null }), {
                    isOn: x.id === span,
                  }),
                ),
                18,
              ),
            true,
            'chip',
          )}
        {!hasRail &&
          chipButton(
            s,
            'search-open',
            'Tìm kiếm',
            'search',
            () => openPopup($, { kind: 'search' }).then(() => focusOn($, 'search')),
            'below-end',
          )}
        {chipButton(s, 'add', 'Thêm việc', 'plus', add, 'below-end')}
        {!isTight && chipButton(s, 'pip', 'Cửa sổ PiP', 'pip', () => togglePip($), 'below-end')}
        {chipButton(
          s,
          'expand',
          s.isFull ? 'Thu về cạnh khung chat' : 'Mở rộng cả cửa sổ',
          s.isFull ? 'shrink' : 'expand',
          () => openPane($, !s.isFull),
          'below-end',
        )}
      </Box>
    </Box>
  )
}

/** Hai nút lọc của Lưu trữ, chỉ có biểu tượng: channel và ưu tiên. */
function driftChips($: $, s: Scene): RenderElement {
  const { Box } = s.kit

  return (
    <Box alignItems="center" gap={0.8}>
      {channelFilter(
        $,
        s,
        'drift-filter',
        s.v.driftChannels,
        driftChannels => show($, { driftChannels }),
        { isBrief: true, icon: 'hash' },
      )}
      {priorityFilter($, s, true)}
    </Box>
  )
}

/** Vạch trái và bóng đổ của thanh phải: tách nó khỏi vùng chính. */
const sideEdge = (s: Scene, rows: number): Child[] => {
  const { Box, Svg } = s.kit

  return [
    <Box width={0.13} flexShrink={0} backgroundColor={COLOR.line} />,
    Svg !== undefined && (
      <Box position="absolute" top={0} left={-SHADE_PX / CH_PX}>
        {picture(s, sideShade(rows * 20), 'Bóng', '')}
      </Box>
    ),
  ]
}

/** Đầu thanh phải, ngang hàng thanh công cụ: nút lọc của tab, hay tên tab. */
function sideHeader($: $, s: Scene, side: SideTab): RenderElement {
  const { Box, Text } = s.kit

  return (
    <Box width={SIDE} height={BAR} flexShrink={0} alignItems="stretch" backgroundColor={COLOR.rail}>
      {sideEdge(s, BAR)}
      <Box
        flexGrow={1}
        paddingLeft={side === 'today' || side === 'calendar' ? 1.4 : 2.7}
        paddingRight={1.4}
        alignItems="center"
        justifyContent="space-between"
      >
        {side === 'today' ? (
          channelFilter($, s, 'filter', s.v.channels, channels => show($, { channels }))
        ) : side === 'calendar' ? (
          calendarMenu($, s, false)
        ) : (
          <Text size="caption" weight="semibold" color={COLOR.soft}>
            {SIDE_TITLES[side].title}
          </Text>
        )}
        {side === 'drift' && chipButton(s, 'open-drift', 'Mở màn Lưu trữ', 'expand', () => go($, 'drift'), 'below-end')}
      </Box>
    </Box>
  )
}

/** Tab mở gần nhất, để nút « mở lại đúng tab đó. */
let lastSide: SideTab | null = null

/** Dải biểu tượng bên phải: nút đóng mở thanh phải, rồi mỗi ô một tab. */
function rail($: $, s: Scene, tabs: SideTab[], open: SideTab | null): RenderElement {
  const { Box, Button } = s.kit
  const side: TipSide = 'left'
  const again = lastSide !== null && tabs.includes(lastSide) ? lastSide : (tabs[0] ?? null)

  if (open !== null) {
    lastSide = open
  }

  return (
    <Box width={RAIL} flexShrink={0} backgroundColor={COLOR.rail}>
      <Box width={0.13} flexShrink={0} backgroundColor={COLOR.line} />
      <Box flexDirection="column" alignItems="center" gap={1.6} width="100%">
        <Box height={BAR} alignItems="center">
          {withTip(
            s,
            'side-toggle',
            open === null ? 'Mở thanh bên' : 'Đóng thanh bên',
            iconButton(
              s,
              'side-toggle',
              open === null ? 'Mở thanh bên' : 'Đóng thanh bên',
              open === null ? 'collapse' : 'extend',
              () => show($, { side: open === null ? again : null }),
            ),
            side,
          )}
        </Box>
        {tabs.map((tab, index) => {
          const { title, icon } = SIDE_TITLES[tab]
          const isOn = tab === open
          const key = `side-${tab}`
          const ink = !isOn ? COLOR.soft : tab === 'goals' ? COLOR.purple : COLOR.ink

          return (
            <Box marginTop={index === 0 ? -0.8 : 0}>
              {withTip(
                s,
                key,
                title,
                <Button
                  key={key}
                  label={title}
                  plain
                  onPress={() => void show($, { side: isOn ? null : tab })}
                >
                  <Box
                    key={`${key}-box`}
                    width={4.2}
                    height={1.6}
                    padding={0}
                    alignItems="center"
                    justifyContent="center"
                    borderStyle={CORNER}
                    borderColor={isOn ? COLOR.tile : COLOR.none}
                    backgroundColor={isOn ? COLOR.tile : COLOR.none}
                    hover={{ backgroundColor: isOn ? COLOR.lit : COLOR.tile }}
                  >
                    {symbol(s, icon, ink)}
                  </Box>
                </Button>,
                side,
              )}
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}

/** Dòng báo ở góc dưới: việc vừa đổi chỗ, lời nhắc. Tự tắt sau 6 giây. */
function toastLayer($: $, s: Scene): RenderElement | null {
  const { Box, Text } = s.kit
  const { toast } = s
  const startId = toast?.startId
  const target = toast?.target

  if (toast === null) {
    return null
  }

  const words = (
    <Box flexDirection="column">
      <Text weight="medium" color={COLOR.ink}>
        {toast.text}
      </Text>
      {toast.detail !== undefined && (
        <Text size="caption" color={COLOR.soft}>
          {toast.detail}
        </Text>
      )}
    </Box>
  )

  return (
    <Box
      key="toast"
      position="absolute"
      top={Math.max(1, s.offset + s.rows - 4)}
      left={2}
      alignItems="center"
      gap={1.4}
      padding={0}
      paddingX={1.6}
      paddingY={0.9}
      borderStyle={CORNER}
      borderColor={COLOR.ring}
      backgroundColor={COLOR.card}
    >
      {target === undefined ? (
        words
      ) : (
        textPress(
          s,
          'toast-open',
          `Mở: ${toast.text}`,
          () => hush($).then(() => openTarget($, target)),
          words,
        )
      )}
      {toast.canUndo === true && textButton(s, 'toast-undo', 'Hoàn tác', () => undoLast($))}
      {startId !== undefined &&
        textButton(
          s,
          'toast-start',
          'Bắt đầu',
          async () => {
            await hush($)
            await startTask($, startId)
          },
          { isPrimary: true },
        )}
      {iconButton(s, 'toast-close', 'Đóng', 'close', () => hush($))}
    </Box>
  )
}

// ---- Tìm kiếm --------------------------------------------------------------

function searchPanel($: $, s: Scene, rows: number): RenderElement {
  const { Box } = s.kit

  return (
    <Box width={SIDE} minHeight={rows} flexShrink={0} alignItems="stretch" backgroundColor={COLOR.rail}>
      {sideEdge(s, rows)}
      <Box flexDirection="column" flexGrow={1} minWidth={0} gap={1}>
        {stackUp(s, searchFields($, s, false))}
      </Box>
    </Box>
  )
}

// ---- Vùng kéo thả ----------------------------------------------------------

const columnBox = (s: Scene, children: Child[]): RenderElement => {
  const { Box } = s.kit

  return (
    <Box flexDirection="column" gap="sm" width="100%">
      {children}
    </Box>
  )
}

const laneTitle = (lane: Lane): [string, string] =>
  lane.kind === 'day'
    ? [lane.title, lane.subtitle]
    : lane.kind === 'hours'
      ? [`${lane.title} ${lane.day}`, '']
      : lane.kind === 'cell'
        ? [dayLabel(lane.id), '']
        : [lane.title, lane.kind === 'goal' ? lane.subtitle : '']

/** Cùng nội dung với vùng kéo thả, vẽ bằng thẻ thường: nơi không có Client, hay Client lỗi. */
function plainBoard($: $, s: Scene, board: Board): RenderElement {
  const { Box, Text } = s.kit
  const laneBox = (lane: Lane, at: string, width: number | string): RenderElement => {
    const [title, subtitle] = laneTitle(lane)
    const cards =
      lane.kind === 'hours' || lane.kind === 'cell'
        ? []
        : lane.kind === 'bucket'
          ? lane.open
          : [...lane.open, ...lane.done]
    const place =
      lane.kind === 'day' && !lane.isPast
        ? { date: lane.id }
        : lane.kind === 'bucket'
          ? { bucket: BUCKETS.find(b => b.id === lane.id)?.id ?? ('draft' as const) }
          : undefined

    return (
      <Box key={`${at}lane-${lane.id}`} flexDirection="column" gap="xs" width={width} flexShrink={1}>
        {heading(s, title, subtitle)}
        {place !== undefined &&
          addButton($, s, `${at}add-${lane.id}`, 'Thêm việc', newTask(place))}
        {lane.kind === 'hours' &&
          (lane.blocks.length === 0 ? (
            <Text color={COLOR.soft}>Chưa có việc nào</Text>
          ) : (
            [...lane.blocks]
              .sort((a, b) => a.from - b.from)
              .map(b => (
                <Text color={COLOR.soft} wrap="end">
                  {`${pad(Math.floor(b.from / 60))}:${pad(b.from % 60)} ${b.title}`}
                </Text>
              ))
          ))}
        {lane.kind === 'cell' &&
          lane.rows.map(row => (
            <Text color={row.isDone === true ? COLOR.faint : COLOR.ink} wrap="end">
              {[row.time, row.title].filter(Boolean).join(' ')}
            </Text>
          ))}
        {cards.map(card => {
          const task = s.d.tasks.find(t => t.id === card.id)

          return task === undefined
            ? null
            : taskCard($, s, task, { at, note: card.place ?? '' })
        })}
      </Box>
    )
  }

  const panelBox = (part: Panel, p: number, width: number): RenderElement => (
    <Box
      key={`panel-${p}`}
      flexDirection={part.kind === 'row' ? 'row' : 'column'}
      gap={1.6}
      width={width}
      flexShrink={1}
    >
      {part.lanes
        .filter(lane => lane.kind !== 'cell' || lane.rows.length > 0)
        .map(lane =>
          laneBox(
            lane,
            p === 0 ? '' : `p${p}-`,
            part.kind === 'row' ? Math.floor(width / part.lanes.length - 1.6) : '100%',
          ),
        )}
    </Box>
  )
  const side = board.panels.find(part => part.edge !== undefined)
  const main = board.panels.filter(part => part !== side)
  const isFlush = s.v.screen !== 'plan-day'

  return (
    <Box alignItems="stretch" minHeight={isFlush ? board.minHeight : 0}>
      <Box
        gap={2}
        alignItems="flex-start"
        width={side?.edge ?? board.width}
        flexShrink={1}
        {...(isFlush ? { paddingX: MAIN_PAD, paddingTop: 1.4, paddingBottom: 1.4 } : {})}
      >
        {main.map((part, p) => panelBox(part, p, Math.floor(part.width - (part.x === 0 && isFlush ? 4 : 0))))}
      </Box>
      {side !== undefined && (
        <Box width={SIDE} flexShrink={0} alignItems="stretch" backgroundColor={COLOR.rail}>
          {sideEdge(s, board.minHeight)}
          <Box flexDirection="column" flexGrow={1} minWidth={0} gap={1.2} paddingX={1.3} paddingY={1.4}>
            {side.head !== undefined && heading(s, side.head.title, side.head.subtitle)}
            {side.lanes[0]?.kind === 'bucket' && driftChips($, s)}
            {panelBox(side, main.length, 33)}
          </Box>
        </Box>
      )}
    </Box>
  )
}

/** Engine nhận tối đa 100.000 ký tự cho một vùng; vượt thì vẽ thẻ thường. */
const BOARD_LIMIT = 95_000

const isPlainBoard = (s: Scene, board: Board): boolean =>
  s.kit.Client === undefined || s.v.isPlain || JSON.stringify(board).length > BOARD_LIMIT

function boardArea($: $, s: Scene, board: Board): RenderElement {
  const { Client } = s.kit

  return Client === undefined || isPlainBoard(s, board) ? (
    plainBoard($, s, board)
  ) : (
    <Client
      key={s.v.mount === 0 ? 'board' : `board~${s.v.mount}`}
      module="./board.tsx"
      width={Math.ceil(board.width)}
      height={layOut(board).height}
      props={board}
    />
  )
}

// ---- Tuần này --------------------------------------------------------------

/** Danh sách mục tiêu của một tuần kèm nút thêm. */
function goalList($: $, s: Scene, monday: string): Child[] {
  return [
    addDays(monday, 6) >= s.today &&
      addButton($, s, `add-goal-${monday}`, 'Thêm mục tiêu', newGoal(monday, s.today)),
    ...goalsOf(s.d, monday).map(goal => goalCard($, s, goal, monday)),
  ]
}

function weekScreen($: $, s: Scene): RenderElement {
  const { Box, Text } = s.kit
  const monday = mondayOf(s.day)
  const goals = goalsOf(s.d, monday)
  const isWide = s.columns >= 72
  const cardWidth = s.columns >= 110 ? 42 : isWide ? 34 : s.columns
  const now = weekStats(s.d, monday, s.now)
  const before = weekStats(s.d, addDays(monday, -7), s.now)
  const sum = (list: typeof now): number => list.reduce((all, day) => all + day.goalMinutes, 0)
  const sameDays = before.slice(0, now.filter(day => day.key <= s.today).length)
  const difference = sum(now) - sum(sameDays)
  const left = goals.reduce((all, goal) => all + goalTotals(s.d, goal.id, s.now).leftMinutes, 0)
  const figure = (value: number, note: string): RenderElement => (
    <Box gap="xs" alignItems="flex-end">
      <Text size="title" weight="semibold" color={COLOR.ink} tabular>
        {duration(value)}
      </Text>
      <Text weight="medium" color={COLOR.soft}>
        {note}
      </Text>
    </Box>
  )

  return (
    <Box gap="xl" alignItems="flex-start" flexDirection={isWide ? 'row' : 'column'}>
      <Box flexDirection="column" gap="sm" width={isWide ? s.columns - cardWidth - 4 : '100%'}>
        {heading(
          s,
          monday === mondayOf(s.today) ? 'Tuần này' : `Tuần ${shortDay(monday)}`,
          weekLabel(monday),
        )}
        {bar(s, goals.filter(g => g.isDone).length, goals.length)}
        {goalList($, s, monday)}
      </Box>
      <Box
        flexDirection="column"
        gap={1.2}
        width={cardWidth}
        flexShrink={0}
        paddingTop={isWide ? 7.6 : 0}
      >
        {panel(s, [overline(s, 'Còn lại'), figure(left, 'cho mục tiêu')])}
        {panel(s, [
          overline(s, 'Đã làm trong tuần'),
          figure(sum(now), 'vào mục tiêu'),
          <Text size="caption" color={COLOR.soft}>
            {`${difference >= 0 ? '▲' : '▼'} ${duration(Math.abs(difference))} so với cùng lúc tuần trước`}
          </Text>,
          picture(
            s,
            goalChart(now, before, s.now, Math.round((cardWidth - 4.6) * COLUMN_PX)),
            `Thời gian vào mục tiêu: tuần này ${duration(sum(now))}, tuần trước ${duration(sum(before))}`,
            '',
          ),
        ])}
      </Box>
    </Box>
  )
}

// ---- Tập trung -------------------------------------------------------------

function clockFace(s: Scene, ms: number, mode: 'down' | 'up' | 'still', color: string): RenderElement {
  const { Client, Text } = s.kit

  return Client === undefined || s.v.isPlain ? (
    <Text size="title" weight="bold" color={color} tabular>
      {duration(Math.max(0, Math.ceil(ms / 60_000)))}
    </Text>
  ) : (
    <Client key="clock" module="./clock.tsx" width={11} height={1.6} props={{ ms, mode, color }} />
  )
}

function restScreen($: $, s: Scene, until: number): RenderElement {
  const { Box, Text } = s.kit

  return (
    <Box flexDirection="column" gap="lg" alignItems="center" paddingTop={8}>
      <Text size="title" weight="semibold" color={COLOR.ink}>
        Nghỉ một chút
      </Text>
      {clockFace(s, until - s.now, 'down', COLOR.ink)}
      <Box gap="sm">
        {textButton(
          s,
          'rest-resume',
          'Tiếp tục công việc',
          () => tweak($, (d, now) => resumeRest(d, now)),
          { isPrimary: true },
        )}
        {textButton(s, 'rest-end', 'Thôi nghỉ', () => tweak($, d => ({ ...d, rest: null })))}
      </Box>
    </Box>
  )
}

/** Thực tế ▾: đặt một mức cao hơn, xem ba bản ghi gần nhất, sửa bản ghi. */
function actualMenu($: $, s: Scene, task: Task): RenderElement {
  const { Box, Text } = s.kit
  const actual = toMinutes(actualMs(s.d, task.id, s.now))
  const logs = logsNow(s.d, s.now)
    .filter(l => l.taskId === task.id)
    .slice(-3)
    .reverse()

  return menuBox(
    s,
    [
      <Box flexWrap="wrap" width="100%">
        {LEVELS.map(minutes => (
          <Box key={`actual-${minutes}-at`} width="25%">
            {minutes <= actual ? (
              <Box height={1.4} padding={0} paddingX={1.9} alignItems="center">
                <Text weight="medium" color={COLOR.off}>
                  {length(minutes)}
                </Text>
              </Box>
            ) : (
              menuItem(s, `actual-${minutes}`, length(minutes), () =>
                show($, { menu: null }).then(() =>
                  change($, (d, now) => setActual(d, now, task.id, minutes), { isTime: true }),
                ),
              )
            )}
          </Box>
        ))}
      </Box>,
      ...logs.map(l => (
        <Box paddingX={1.9} paddingY={0.2} justifyContent="space-between">
          <Text size="caption" color={COLOR.soft} tabular>
            {`${shortDay(dateKey(l.startedAt))} ${clockTime(l.startedAt)} – ${clockTime(l.endedAt)}`}
          </Text>
          <Text size="caption" color={COLOR.soft} tabular>
            {length(toMinutes(l.endedAt - l.startedAt))}
          </Text>
        </Box>
      )),
      menuItem(s, 'actual-edit', 'Sửa bản ghi…', () => openPopup($, { kind: 'logs', id: task.id }), {
        isLink: true,
      }),
    ],
    34,
    'Thực tế:',
  )
}

function focusScreen($: $, s: Scene): RenderElement {
  const { Box, Text } = s.kit
  const { d } = s
  const { open } = tasksOn(d, s.today, s.today)
  const run = d.running
  const task =
    d.tasks.find(t => t.id === run?.taskId) ??
    open.find(t => t.id === s.v.focusId) ??
    open.find(t => t.date !== null)
  const isRunning = task !== undefined && run?.taskId === task.id
  const width = Math.min(96, s.columns)

  if (d.rest !== null && run === null) {
    return restScreen($, s, d.rest.until)
  }

  if (task === undefined) {
    return (
      <Box flexDirection="column" gap="md" width={width} paddingTop={6} alignItems="center">
        <Text size="title" weight="semibold" color={COLOR.ink}>
          {tasksOn(d, s.today, s.today).done.length > 0
            ? '🎉 Hoàn thành mọi công việc'
            : 'Hôm nay chưa có việc nào'}
        </Text>
        {textButton(s, 'focus-add', 'Thêm việc', () => openPopup($, newTask({ date: s.today })), {
          name: 'plus',
        })}
      </Box>
    )
  }

  const next = open.find(t => t.id !== task.id && t.date !== null)
  const ms = actualMs(d, task.id, s.now)
  // Nhãn là chỗ bấm để sửa, số nằm dưới: số đang chạy là một vùng riêng, không nằm trong nút.
  const column = (
    key: string,
    label: string,
    face: RenderElement,
    menu: () => RenderElement,
  ): RenderElement => (
    <Box flexDirection="column-reverse" alignItems="flex-end">
      <Box paddingRight={0.9}>{face}</Box>
      {dropdown(
        $,
        s,
        key,
        label,
        <Box alignItems="center" gap={0.4}>
          <Text size="caption" color={COLOR.soft}>
            {label.toUpperCase()}
          </Text>
          {symbol(s, 'open', COLOR.faint, 11)}
        </Box>,
        menu,
        true,
      )}
    </Box>
  )
  const inset = 4.7
  const isWide = width >= 70

  return (
    <Box flexDirection="column" width={width} paddingTop={isWide ? 9 : 3}>
      {stackUp(
        s,
        [
          <Box
            alignItems={isWide ? 'center' : 'flex-start'}
            justifyContent="space-between"
            flexDirection={isWide ? 'row' : 'column'}
            gap={1.6}
            width="100%"
          >
            <Box alignItems="center" gap={1.7} flexShrink={1} minWidth={0}>
              {markPress(
                s,
                `focus-check-${task.id}`,
                `Xong: ${task.title}`,
                () => change($, (x, now) => setDone(x, now, task.id, true)),
                picture(s, checkCircle(false, 23), 'Chưa xong', '○'),
                23,
                true,
              )}
              {textPress(
                s,
                'focus-open',
                `Chi tiết: ${task.title}`,
                () => openPopup($, { kind: 'task', id: task.id }),
                <Text size="title" weight="bold" color={COLOR.ink}>
                  {task.title}
                </Text>,
              )}
            </Box>
            <Box
              alignItems="flex-end"
              gap={1.4}
              flexShrink={0}
              paddingLeft={isWide ? 0 : inset - 0.9}
            >
              {column(
                'focus-actual',
                'Thực tế',
                clockFace(s, ms, isRunning ? 'up' : 'still', isRunning ? COLOR.green : COLOR.faint),
                () => actualMenu($, s, task),
              )}
              {column(
                'focus-plan',
                'Kế hoạch',
                <Text size="title" weight="medium" color={COLOR.soft} tabular>
                  {duration(task.planMinutes)}
                </Text>,
                () =>
                  planMenu(s, 'focus-plan', task.planMinutes, minutes =>
                    show($, { menu: null }).then(() =>
                      change($, (x, now) => setPlan(pullToday(x, now, task.id), now, task.id, minutes)),
                    ),
                  ),
              )}
              <Box paddingBottom={0.4}>
                {isRunning
                  ? textButton(
                      s,
                      'focus-stop',
                      'Dừng',
                      () =>
                        show($, { focusId: task.id }).then(() =>
                          tweak($, (x, now) => closeRun(x, now)),
                        ),
                      { name: 'pause' },
                    )
                  : textButton(s, 'focus-start', 'Bắt đầu', () => startTask($, task.id), {
                      name: 'play',
                      isPrimary: true,
                    })}
              </Box>
            </Box>
          </Box>,
          <Box flexDirection="column" gap={0.8} width="100%" paddingLeft={0.3}>
            {subtaskList($, s, task)}
            {textPress(
              s,
              'focus-sub-add',
              'Thêm subtask',
              () =>
                show($, { menu: 'sub-new', month: null }).then(() => focusOn($, subtaskKey(task))),
              [
                symbol(s, 'plus', COLOR.faint, 17),
                <Text size="heading" weight="medium" color={COLOR.faint}>
                  Thêm subtask
                </Text>,
              ],
              { isRow: true, gap: 1.9, minHeight: 1.4 },
            )}
          </Box>,
          <Box width="100%" paddingLeft={inset}>
            {taskNote($, s, task)}
          </Box>,
          next !== undefined && (
            <Box flexDirection="column" gap={0.8} width="100%" paddingLeft={inset} paddingTop={6}>
              {overline(s, 'Tiếp theo')}
              {taskCard($, s, next, { at: 'next-' })}
            </Box>
          ),
        ],
        2.2,
      )}
    </Box>
  )
}

// ---- Nghi thức -------------------------------------------------------------

const RITUAL_LEFT = 35
const RITUAL_GAP = 5
const isRitualWide = (s: Scene): boolean => s.columns >= RITUAL_LEFT + RITUAL_GAP + 40
/** Bề rộng của phần bên phải. */
const ritualRoom = (s: Scene): number =>
  isRitualWide(s) ? s.columns - RITUAL_LEFT - RITUAL_GAP : s.columns

/** Màn nghi thức: cột trái nói đang làm gì và có nút xong, bên phải là chỗ làm. */
const ritual = (
  s: Scene,
  title: string,
  subtitle: string,
  left: Child[],
  right: Child[],
): RenderElement => {
  const { Box } = s.kit
  const isWide = isRitualWide(s)

  return (
    <Box flexDirection={isWide ? 'row' : 'column'} alignItems="flex-start" gap={isWide ? RITUAL_GAP : 2.4}>
      <Box flexDirection="column" gap={1.8} width={isWide ? RITUAL_LEFT : '100%'} flexShrink={0}>
        {heading(s, title, subtitle)}
        {left}
      </Box>
      <Box flexDirection="column" gap="sm" width={ritualRoom(s)} flexShrink={0}>
        {right}
      </Box>
    </Box>
  )
}

function planDayScreen($: $, s: Scene): RenderElement {
  const { Text } = s.kit
  const date = planTarget(s.d, s.now)
  const load = loadOf(s.d, date, s.now)
  // Lập cho ngày mai thì việc chưa xong hôm nay đứng cạnh, để kéo sang.
  const days = date === s.today ? [date] : [s.today, date]

  return ritual(
    s,
    `${dayName(date, s.today)} bạn muốn làm gì?`,
    `${weekday(date)}, ${dayLabel(date)}`,
    [
      load.plannedMinutes > 0 && (
        <Text weight="medium" color={load.overMinutes > 0 ? COLOR.red : COLOR.soft}>
          {load.overMinutes > 0
            ? `Quá giờ kết thúc ${length(load.overMinutes)}`
            : `Xong lúc ${clockTime(load.finishAt)}, còn rảnh ${length(load.freeMinutes)}`}
        </Text>
      ),
      wishField($, s, wish => planDayPrompt(wish, date)),
      bigButton(s, 'finish-plan-day', 'Xong kế hoạch', () =>
        finishRitual($, { planDay: date }, 'today'),
      ),
    ],
    [boardArea($, s, boardOf(s, days, ritualRoom(s), null, 24))],
  )
}

function closeDayScreen($: $, s: Scene): RenderElement {
  const { Box, Text } = s.kit
  const { open, done } = tasksOn(s.d, s.today, s.today)
  const stats = weekStats(s.d, mondayOf(s.today), s.now).find(day => day.key === s.today)
  const tomorrow = addDays(s.today, 1)
  const move = (task: Task, to: Parameters<typeof putTask>[3], say: string): unknown =>
    change($, (d, now) => putTask(d, now, task.id, to), { say })

  return ritual(
    s,
    'Tổng kết ngày',
    `${weekday(s.today)}, ${dayLabel(s.today)}`,
    [
      <Box gap="sm" flexWrap="wrap" width="100%">
        {tile(s, 'Thực tế', duration(stats?.actualMinutes ?? 0), 'trong ngày')}
        {tile(s, 'Đã xong', String(done.length), 'việc')}
      </Box>,
      <Box>
        {textButton(
          s,
          'ask-close-day',
          'Nhờ Claude tổng kết',
          () => $.prompt.submit({ text: CLOSE_DAY_PROMPT }),
          { name: 'bolt' },
        )}
      </Box>,
      bigButton(s, 'finish-close-day', 'Kết thúc ngày', () =>
        finishRitual($, { closeDay: s.today }, 'today', (d, now) => closeRun(d, now)),
      ),
    ],
    [
      open.length > 0 && overline(s, 'Chưa xong'),
      ...open.map(task =>
        taskCard($, s, task, {
          actions: [
            textButton(s, `tomorrow-${task.id}`, 'Ngày mai', () =>
              move(task, { date: tomorrow }, 'Đã chuyển sang ngày mai'),
            ),
            task.series === undefined &&
              textButton(s, `store-${task.id}`, 'Lưu trữ', () =>
                move(task, { bucket: 'draft' }, 'Đã chuyển vào Lưu trữ · Nháp'),
              ),
          ],
        }),
      ),
      done.length > 0 && overline(s, 'Đã xong'),
      ...done.map(task => taskCard($, s, task)),
      open.length === 0 && done.length === 0 && (
        <Text color={COLOR.soft}>Hôm nay chưa có việc nào.</Text>
      ),
    ],
  )
}

/** Bảy ngày của tuần, mỗi ngày một thanh Kế hoạch so với giờ làm việc. */
const weekLoad = (s: Scene, monday: string): RenderElement => {
  const { Box, Text } = s.kit

  return panel(
    s,
    weekStats(s.d, monday, s.now).map(day => {
      const { workStart, shutdown } = hoursOn(s.d, day.key)
      const capacity = shutdown - workStart
      const isOver = day.planMinutes > capacity

      return (
        <Box flexDirection="column" gap={0.4} width="100%">
          <Box justifyContent="space-between" gap="sm">
            <Text size="caption" weight="medium" color={day.key < s.today ? COLOR.faint : COLOR.ink}>
              {`${weekday(day.key)} ${shortDay(day.key)}`}
            </Text>
            <Text size="caption" weight="medium" color={isOver ? COLOR.red : COLOR.soft} tabular>
              {`${duration(day.planMinutes)} / ${duration(capacity)}`}
            </Text>
          </Box>
          {bar(s, day.planMinutes, capacity, isOver ? COLOR.red : PLANNED, COLOR.on)}
        </Box>
      )
    }),
  )
}

function planWeekScreen($: $, s: Scene): RenderElement {
  const monday = planWeekTarget(s.today)
  const goals = goalsOf(s.d, monday)

  return ritual(
    s,
    `${monday === mondayOf(s.today) ? 'Tuần này' : 'Tuần sau'} bạn muốn đạt được gì?`,
    weekLabel(monday),
    [
      weekLoad(s, monday),
      wishField($, s, wish => planWeekPrompt(wish, monday)),
      bigButton(s, 'finish-plan-week', 'Xong kế hoạch', () =>
        finishRitual($, { planWeek: monday }, 'week'),
      ),
    ],
    [
      heading(s, monday === mondayOf(s.today) ? 'Tuần này' : 'Tuần sau', weekLabel(monday)),
      bar(s, goals.filter(g => g.isDone).length, goals.length),
      ...goalList($, s, monday),
    ],
  )
}

function reviewWeekScreen($: $, s: Scene): RenderElement {
  const { Box, Text } = s.kit
  const monday = mondayOf(s.day)
  const goals = goalsOf(s.d, monday)
  const done = weekDays(monday).flatMap(key => tasksOn(s.d, key, s.today).done)
  const left = isRitualWide(s) ? { ...s, columns: RITUAL_LEFT } : s

  return ritual(
    s,
    'Nhìn lại tuần',
    weekLabel(monday),
    [
      ...weekNumbers(left, monday),
      <Box>
        {textButton(
          s,
          'ask-review-week',
          'Nhờ Claude nhìn lại',
          () => $.prompt.submit({ text: reviewWeekPrompt(monday) }),
          { name: 'bolt' },
        )}
      </Box>,
      bigButton(s, 'finish-review-week', 'Xong', () =>
        finishRitual($, { reviewWeek: monday }, 'plan-week'),
      ),
    ],
    [
      goals.length > 0 && overline(s, 'Mục tiêu'),
      ...goals.map(goal => goalCard($, s, goal, monday)),
      done.length > 0 && overline(s, 'Việc đã xong'),
      ...done.map(task =>
        taskCard($, s, task, { note: task.date === null ? '' : dayName(task.date, s.today) }),
      ),
      goals.length === 0 && done.length === 0 && (
        <Text color={COLOR.soft}>Tuần này chưa có việc nào xong.</Text>
      ),
    ],
  )
}

// ---- Thùng rác -------------------------------------------------------------

function trashScreen($: $, s: Scene): RenderElement {
  const { Box, Text } = s.kit

  return columnBox(s, [
    heading(s, 'Thùng rác', ''),
    s.d.trash.length === 0 && <Text color={COLOR.soft}>Thùng rác đang trống.</Text>,
    ...s.d.trash.map(({ task, at }) => {
      const channel = channelOf(s.d, task.channelId)

      return (
        <Box
          key={`trash-${task.id}`}
          alignItems="center"
          justifyContent="space-between"
          gap="sm"
          padding={0}
          paddingX={1.4}
          paddingY={1}
          borderStyle={CORNER}
          borderColor={COLOR.card}
          backgroundColor={COLOR.card}
          hover={{ borderColor: COLOR.ring }}
        >
          <Box flexDirection="column" flexShrink={1} minWidth={0}>
            {textPress(
              s,
              `trash-open-${task.id}`,
              `Chi tiết: ${task.title}`,
              () => openPopup($, { kind: 'task', id: task.id }),
              <Text weight="medium" color={COLOR.ink}>
                {task.title}
              </Text>,
            )}
            <Box alignItems="center" gap={0.5}>
              {channelMark(s, channel.color, 13)}
              <Text size="caption" weight="medium" color={COLOR.soft}>
                {`${channel.name} · xoá ${shortDay(dateKey(at))} · còn ${trashDaysLeft(at, s.now)} ngày`}
              </Text>
            </Box>
          </Box>
          {textButton(s, `restore-${task.id}`, 'Khôi phục', () =>
            change($, d => restoreTask(d, task.id)),
          )}
        </Box>
      )
    }),
  ])
}

// ---- Cả pane ---------------------------------------------------------------

/** Các ngày vùng chính hiện, theo màn và bề rộng. */
const daysShown = (s: Scene, width: number): string[] => {
  const { screen, span } = s.v

  if (screen === 'board') {
    const room = mainRoom(s, width)
    const count = Math.min(7, Math.max(1, Math.floor((room + LANE_GAP) / (BOARD_COLUMN + LANE_GAP))))

    return Array.from({ length: count }, (_, i) => addDays(s.day, i))
  }

  if (screen !== 'calendar' || span === 'day') {
    return [s.day]
  }

  const all =
    span === 'three'
      ? [0, 1, 2].map(at => addDays(s.day, at))
      : weekDays(mondayOf(s.day)).slice(0, span === 'workweek' ? 5 : 7)

  // Chật quá thì hiện ít ngày hơn, bắt đầu từ ngày đang xem.
  const count = Math.max(1, Math.floor((width - GUTTER) / HOURS_COLUMN))

  return count >= all.length ? all : Array.from({ length: count }, (_, i) => addDays(s.day, i))
}

function mainScreen($: $, s: Scene, side: SideTab | null): RenderElement {
  const { screen } = s.v

  switch (screen) {
    case 'week':
      return weekScreen($, s)
    case 'focus':
      return focusScreen($, s)
    case 'stats':
      return statsScreen($, s)
    case 'plan-day':
      return planDayScreen($, s)
    case 'close-day':
      return closeDayScreen($, s)
    case 'plan-week':
      return planWeekScreen($, s)
    case 'review-week':
      return reviewWeekScreen($, s)
    case 'trash':
      return trashScreen($, s)
    case 'settings':
      return settingsScreen($, s)
    default: {
      const { Box } = s.kit
      const main = s.columns - (side === null ? 0 : SIDE)
      const inBoard = side === null || side === 'search' ? null : { tab: side, width: SIDE }
      const height = Math.max(20, s.rows - CHROME_ROWS)
      const board = boardOf(s, daysShown(s, main), main, inBoard, height)
      const area = boardArea($, s, board)

      if (side === 'search') {
        return (
          <Box alignItems="stretch">
            <Box width={main} flexShrink={0}>
              {area}
            </Box>
            {searchPanel($, s, isPlainBoard(s, board) ? height : layOut(board).height)}
          </Box>
        )
      }

      // Nút lọc của Lưu trữ nằm dưới tên, đè lên vùng kéo thả: menu của nó cần cả pane.
      return side === 'drift' && !isPlainBoard(s, board) ? (
        <Box>
          {area}
          <Box position="absolute" top={2.5} left={main + 2.7}>
            {driftChips($, s)}
          </Box>
        </Box>
      ) : (
        area
      )
    }
  }
}

/** Cả pane: thanh trái, vùng chính kèm thanh phải, dải biểu tượng, rồi popup. */
export function appFrame($: $, s: Scene): RenderElement {
  const { Box } = s.kit
  const { screen } = s.v
  const step = welcomeStep(s)

  if (step !== null) {
    return welcomeFrame($, s, step)
  }

  // Vào Tập trung thì thanh trái thu lại (FR-TT-03).
  const isNavOpen = screen === 'focus' ? false : (s.v.isNavOpen ?? s.columns >= NAV_OPENS_AT)
  const nav = isNavOpen ? NAV_WIDE : NAV_NARROW
  const tabs = SIDE_TABS[screen] ?? []
  // Pane hẹp thì tấm chính sát mép, không viền.
  const isInset = !isNarrow(s)
  const room = Math.floor(s.columns - nav - (isInset ? 1.3 : 0))
  // Không đủ chỗ mở thanh phải thì bỏ luôn dải biểu tượng: các màn đó có ở thanh trái.
  const hasRail = tabs.length > 0 && room - RAIL - SIDE >= MAIN_MIN
  const wanted = s.v.side === null ? null : tabs.includes(s.v.side) ? s.v.side : (tabs[0] ?? null)
  const side = hasRail ? wanted : null
  const body = room - (hasRail ? RAIL : 0)
  // Màn có vùng kéo thả thì chạy sát mép tấm chính, vùng đó tự chừa lề.
  const isFlush = BOARD_SCREENS.includes(screen)
  const scene = { ...s, columns: isFlush ? body : body - 4 }

  const ground = screen === 'focus' ? COLOR.card : COLOR.main

  // Thanh trái vẽ sau tấm chính, để tooltip của nó nằm trên.
  return (
    <Box
      width="100%"
      minHeight={s.rows}
      flexDirection="row-reverse"
      justifyContent="flex-end"
      alignItems="stretch"
      backgroundColor={COLOR.nav}
    >
      <Box
        flexGrow={1}
        flexShrink={1}
        minWidth={0}
        padding={0}
        alignItems="stretch"
        backgroundColor={ground}
        {...(isInset
          ? { borderStyle: CORNER, borderColor: COLOR.line, marginY: 0.7, marginRight: 1 }
          : {})}
      >
        <Box
          flexDirection="column-reverse"
          justifyContent="flex-end"
          flexGrow={1}
          flexShrink={1}
          minWidth={0}
        >
          <Box
            flexDirection="column"
            alignItems={screen === 'focus' || screen === 'settings' ? 'center' : 'stretch'}
            {...(isFlush ? {} : { paddingX: 2, paddingTop: 1.4, paddingBottom: 'lg' as const })}
          >
            {mainScreen($, scene, side)}
          </Box>
          <Box width="100%" height={0.05} flexShrink={0} backgroundColor={COLOR.line} />
          <Box>
            {toolbar($, s, hasRail, side, body - (side === null ? 0 : SIDE))}
            {side !== null && sideHeader($, s, side)}
          </Box>
        </Box>
        {hasRail && rail($, s, tabs, side)}
      </Box>
      {navigation($, s, isNavOpen)}
      {popupLayer($, s)}
      {toastLayer($, s)}
    </Box>
  )
}

/** Bản thu nhỏ của pane: bấm có thể không ăn, nên chỉ để nhìn. */
export const glanceFrame = (s: Scene): RenderElement => {
  const { Box, Text } = s.kit
  const { open } = tasksOn(s.d, s.today, s.today)
  const running = s.d.tasks.find(t => t.id === s.d.running?.taskId)
  const task = running ?? open[0]

  return (
    <Box flexDirection="column" gap="xs" padding="sm" backgroundColor={COLOR.main}>
      <Text size="caption" color={running === undefined ? COLOR.soft : COLOR.green}>
        {task === undefined ? 'Hôm nay' : running === undefined ? 'Tiếp theo' : 'Đang tập trung'}
      </Text>
      <Text weight="semibold" color={COLOR.ink}>
        {task?.title ?? 'Chưa có việc nào'}
      </Text>
      {task !== undefined && (
        <Text size="caption" color={COLOR.soft} tabular>
          {`${length(toMinutes(actualMs(s.d, task.id, s.now)))} / ${length(task.planMinutes)}`}
        </Text>
      )}
    </Box>
  )
}
