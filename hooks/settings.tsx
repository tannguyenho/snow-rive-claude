// Màn Cài đặt: thanh mục bên trái, mỗi lần mở một mục.

import type { RenderElement } from 'claude-code'

import type { Data, HotkeyState, Hours, Job, Reminders, SettingsSection } from '../types'
import { CIRCLE, COLOR, CORNER } from './colors'
import { clockTime, hourLabel, length, shortDay, shortWeekdayName, weekdayName } from './dates'
import { MAX_JOBS } from './day'
import { daysTitle } from './dialogs'
import { backUp, exportData, findBackups, importData } from './files'
import { PUSH_CALENDAR, connectGoogle, disconnectGoogle, pickCalendar, setPushing, syncGoogle } from './google'
import {
  type $,
  change,
  focusOn,
  openPopup,
  ring,
  say,
  show,
  showQuick,
  syncQuick,
  toggleMenu,
  tweak,
} from './io'
import {
  PALETTE,
  addChannel,
  channelOf,
  isChannelUsed,
  moveChannel,
  patchChannel,
  removeChannel,
} from './model'
import {
  channelMark,
  chipFace,
  chipLabel,
  colorDot,
  dropdown,
  hourMenu,
  planMenu,
  iconButton,
  menuBox,
  menuItem,
  rule,
  stackUp,
  symbol,
  textButton,
  textField,
  textPress,
  type Child,
  type Scene,
} from './parts'
import type { IconName } from './pictures'
import { setWorkdays } from './repeat'

/** Công tắc bật tắt. */
const toggle = (
  s: Scene,
  key: string,
  label: string,
  isOn: boolean,
  onPress: () => unknown,
): RenderElement => {
  const { Box, Button } = s.kit

  return (
    <Button key={key} label={`${isOn ? 'Tắt' : 'Bật'}: ${label}`} plain onPress={() => void onPress()}>
      <Box
        key={`${key}-box`}
        width={5}
        height={0.95}
        padding={0}
        paddingX={0.35}
        alignItems="center"
        justifyContent={isOn ? 'flex-end' : 'flex-start'}
        borderStyle={CIRCLE}
        borderColor={isOn ? COLOR.switchEdge : COLOR.off}
        backgroundColor={isOn ? COLOR.switchOn : COLOR.off}
        hover={
          isOn
            ? { backgroundColor: COLOR.switchOnHover, borderColor: COLOR.switchOnHover }
            : { backgroundColor: COLOR.switchOffHover, borderColor: COLOR.switchOffHover }
        }
      >
        <Box
          width={1.6}
          height={0.6}
          padding={0}
          borderStyle={CIRCLE}
          borderColor="#FFFFFF"
          backgroundColor="#FFFFFF"
        />
      </Box>
    </Button>
  )
}

/** Mặt của hộp chọn: giá trị và dấu mở. */
const boxFace = (s: Scene, text: string): RenderElement => {
  const { Box, Text } = s.kit

  return (
    <Box alignItems="center" gap={1}>
      <Text weight="medium" color={COLOR.ink} tabular wrap="end">
        {text}
      </Text>
      {symbol(s, 'open', COLOR.soft, 13)}
    </Box>
  )
}

/** Ô của một dòng đang tắt: giữ giá trị, không bấm được (FR-TB-37). */
const offFace = (s: Scene, text: string): RenderElement => {
  const { Box, Text } = s.kit

  return (
    <Box
      height={1.5}
      padding={0}
      paddingX={1.5}
      alignItems="center"
      gap={1}
      borderStyle={CORNER}
      borderColor={COLOR.line}
    >
      <Text weight="medium" color={COLOR.off} tabular wrap="end">
        {text}
      </Text>
      {symbol(s, 'open', COLOR.off, 13)}
    </Box>
  )
}

/** Hộp chọn một giá trị trong danh sách; dòng đang tắt thì chỉ còn mặt chữ. */
function choice<T extends string | number>(
  $: $,
  s: Scene,
  key: string,
  label: string,
  items: { id: T; title: string }[],
  current: T,
  onPick: (id: T) => unknown,
  isOff = false,
  width = 24,
): RenderElement {
  const face = items.find(item => item.id === current)?.title ?? String(current)

  return isOff
    ? offFace(s, face)
    : dropdown(
        $,
        s,
        key,
        label,
        boxFace(s, face),
        () =>
          menuBox(
            s,
            items.map(item =>
              menuItem(s, `${key}-${item.id}`, item.title, () => onPick(item.id), {
                isOn: item.id === current,
              }),
            ),
            width,
          ),
        true,
        'box',
      )
}

const line = (s: Scene, label: string, controls: Child[]): RenderElement => {
  const { Box, Text } = s.kit

  return (
    <Box
      alignItems="center"
      justifyContent="space-between"
      flexWrap="wrap"
      gap={1}
      width="100%"
    >
      <Box flexShrink={0}>
        <Text weight="semibold" color={COLOR.ink} wrap="end">
          {label}
        </Text>
      </Box>
      <Box alignItems="center" gap={0.8} flexShrink={0}>
        {controls}
      </Box>
    </Box>
  )
}

/** Một nhóm cài đặt: tên lớn, rồi từng mục cách nhau bằng vạch. */
const block = (s: Scene, title: string, children: Child[]): RenderElement => {
  const { Box, Text } = s.kit
  const rows = children.filter(child => child !== null && child !== false && child !== undefined)

  return stackUp(
    s,
    [
      <Box paddingBottom={0.6}>
        <Text size="title" weight="medium" color={COLOR.ink}>
          {title}
        </Text>
      </Box>,
      ...rows.flatMap((row, i) => [
        i > 0 && rule(s),
        <Box width="100%" paddingY={1.3}>
          {row}
        </Box>,
      ]),
    ],
    0,
  )
}

// ---- Phím tắt --------------------------------------------------------------

const MODIFIERS = [
  { id: 'ctrl', title: 'Ctrl' },
  { id: 'alt', title: 'Alt' },
  { id: 'shift', title: 'Shift' },
  { id: 'win', title: 'Win' },
]
const KEYS = [
  ...'abcdefghijklmnopqrstuvwxyz0123456789',
  ...Array.from({ length: 12 }, (_, i) => `f${i + 1}`),
  'space',
]

const keyTitle = (key: string): string => (key === 'space' ? 'Space' : key.toUpperCase())

export const keysTitle = (keys: string): string =>
  keys
    .split('+')
    .map(part => MODIFIERS.find(m => m.id === part)?.title ?? keyTitle(part))
    .join(' + ')

const HOTKEY_NOTES = {
  on: '',
  off: '',
  taken: 'Ứng dụng khác đang dùng phím này',
  failed: 'Chỉ chạy trên Windows',
} as const

type Hotkey = 'quickAdd' | 'timerKey'

/** Phím đã có việc khác trong app hay trong Windows (FR-WIN-27). */
const TAKEN_KEYS = ['alt+f4', 'alt+space', ...'dzf12345'.split('').map(key => `ctrl+${key}`)]

const isKeysAllowed = (keys: string): boolean =>
  (keys.includes('ctrl+') || keys.includes('alt+')) && !TAKEN_KEYS.includes(keys)

async function setKeys($: $, s: Scene, which: Hotkey, keys: string): Promise<void> {
  await show($, { menu: null })
  const other = which === 'quickAdd' ? s.d.timerKey : s.d.quickAdd

  if (keys === other.keys) {
    await say($, {
      text: `${keysTitle(keys)} đang dùng cho ${which === 'quickAdd' ? 'bật dừng timer' : 'Thêm việc nhanh'}`,
    })

    return
  }

  if (!isKeysAllowed(keys)) {
    await say($, { text: `${keysTitle(keys)} không dùng làm phím toàn máy được` })

    return
  }

  await tweak($, d => ({ ...d, [which]: { ...d[which], keys } }))
  await syncQuick($)
}

/** Một phím toàn máy: công tắc, và hàng đổi phím khi đang bật. */
function hotkeyLines(
  $: $,
  s: Scene,
  title: string,
  key: 'hotkey' | 'timer',
  which: Hotkey,
  state: HotkeyState,
): Child[] {
  const { Box, Button, Text } = s.kit
  const { isOn, keys } = s.d[which]
  const parts = keys.split('+')
  const held = parts.slice(0, -1)
  const main = parts.at(-1) ?? 'n'
  const note = isOn ? HOTKEY_NOTES[state] : ''

  return [
    line(s, `${title}: ${keysTitle(keys)}`, [
      toggle(s, `${key}-toggle`, title, isOn, async () => {
        await tweak($, d => ({ ...d, [which]: { ...d[which], isOn: !d[which].isOn } }))
        await syncQuick($)
      }),
    ]),
    isOn && (
      <Box alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1} width="100%">
        <Box alignItems="center" gap={1}>
          {key === 'hotkey' && textButton(s, 'hotkey-try', 'Mở thử', () => showQuick($))}
          {note !== '' && <Text color={COLOR.red}>{note}</Text>}
        </Box>
        <Box alignItems="center" gap={0.8}>
          {MODIFIERS.map(m =>
            textButton(
              s,
              `${key}-${m.id}`,
              m.title,
              () => {
                const next = MODIFIERS.map(x => x.id).filter(id =>
                  id === m.id ? !held.includes(id) : held.includes(id),
                )

                return setKeys($, s, which, [...next, main].join('+'))
              },
              { isOn: held.includes(m.id) },
            ),
          )}
          {dropdown(
            $,
            s,
            `${key}-key`,
            'Phím chính',
            boxFace(s, keyTitle(main)),
            () =>
              menuBox(
                s,
                [
                  <Box flexWrap="wrap" width="100%" paddingX={0.9}>
                    {KEYS.map(name => (
                      <Button
                        key={`${key}-key-${name}`}
                        label={keyTitle(name)}
                        plain
                        onPress={() => void setKeys($, s, which, [...held, name].join('+'))}
                      >
                        <Box
                          key={`${key}-key-${name}-box`}
                          width={5.4}
                          height={1.4}
                          alignItems="center"
                          justifyContent="center"
                          backgroundColor={name === main ? COLOR.menuHover : COLOR.none}
                          hover={{
                            backgroundColor: name === main ? COLOR.menuLit : COLOR.menuHover,
                          }}
                        >
                          <Text size="caption" color={COLOR.ink}>
                            {keyTitle(name)}
                          </Text>
                        </Box>
                      </Button>
                    ))}
                  </Box>,
                ],
                42,
                'Phím chính:',
              ),
            true,
            'box',
          )}
        </Box>
      </Box>
    ),
  ]
}

function keysBlock($: $, s: Scene): RenderElement {
  const { Box } = s.kit
  const { quickAdd, hasTray, opensPane } = s.d

  return block(s, 'Phím tắt và cửa sổ', [
    ...hotkeyLines($, s, 'Thêm việc nhanh', 'hotkey', 'quickAdd', s.v.hotkey),
    line(s, 'Thêm việc nhanh vào', [
      choice(
        $,
        s,
        'quick-place',
        'Thêm việc nhanh vào',
        [
          { id: 'today', title: 'Hôm nay' },
          { id: 'drift', title: 'Lưu trữ' },
        ],
        quickAdd.place,
        async place => {
          await show($, { menu: null })
          await tweak($, d => ({ ...d, quickAdd: { ...d.quickAdd, place } }))
        },
      ),
    ]),
    ...hotkeyLines($, s, 'Bật dừng timer', 'timer', 'timerKey', s.v.timerHotkey),
    line(s, 'Tự mở Snow Rise khi vào Claude Code', [
      toggle(s, 'opens-pane', 'Tự mở Snow Rise', opensPane, () =>
        tweak($, d => ({ ...d, opensPane: !d.opensPane })),
      ),
    ]),
    line(s, 'Biểu tượng ở khay hệ thống', [
      toggle(s, 'tray-toggle', 'Biểu tượng ở khay hệ thống', hasTray, async () => {
        await tweak($, d => ({ ...d, hasTray: !d.hasTray }))
        await syncQuick($)
      }),
    ]),
    <Box gap="sm" flexWrap="wrap">
      {textButton(s, 'open-keys', 'Bảng phím tắt', () => openPopup($, { kind: 'keys' }), {
        name: 'keyboard',
      })}
      {textButton(s, 'open-welcome', 'Mở lại phần giới thiệu', () =>
        show($, { welcome: 0, menu: null }),
      )}
    </Box>,
  ])
}

// ---- Việc mới --------------------------------------------------------------

function newBlock($: $, s: Scene): RenderElement {
  const { defaults } = s.d
  const set = async (patch: Partial<Data['defaults']>): Promise<void> => {
    await show($, { menu: null })
    await tweak($, d => ({ ...d, defaults: { ...d.defaults, ...patch } }))
  }

  return block(s, 'Việc mới', [
    line(s, 'Kế hoạch mặc định', [
      dropdown(
        $,
        s,
        'new-plan',
        'Kế hoạch mặc định',
        boxFace(s, length(defaults.planMinutes)),
        () => planMenu(s, 'new-plan', defaults.planMinutes, planMinutes => set({ planMinutes })),
        true,
        'box',
      ),
    ]),
    line(
      s,
      'Thêm vào',
      [false, true].map(isTop =>
        textButton(
          s,
          `new-order-${isTop ? 'top' : 'end'}`,
          isTop ? 'Đầu danh sách' : 'Cuối danh sách',
          () => set({ isTop }),
          { isOn: defaults.isTop === isTop },
        ),
      ),
    ),
  ])
}

// ---- Tập trung -------------------------------------------------------------

function focusBlock($: $, s: Scene): RenderElement {
  const { focus, hasBell } = s.d
  const set = (patch: Partial<Data['focus']>): unknown =>
    tweak($, d => ({ ...d, focus: { ...d.focus, ...patch } }))

  return block(s, 'Tập trung', [
    line(s, 'Bấm ▶ thì mở màn Tập trung', [
      toggle(s, 'focus-screen', 'Mở màn Tập trung', focus.opensScreen, () =>
        set({ opensScreen: !focus.opensScreen }),
      ),
    ]),
    line(
      s,
      'Giờ nghỉ',
      [5, 10, 15].map(minutes =>
        textButton(s, `focus-rest-${minutes}`, `${minutes}p`, () => set({ restMinutes: minutes }), {
          isOn: focus.restMinutes === minutes,
        }),
      ),
    ),
    line(s, 'Tự hiện PiP khi timer chạy', [
      toggle(s, 'focus-pip', 'Tự hiện PiP', focus.showsPip, () =>
        set({ showsPip: !focus.showsPip }),
      ),
    ]),
    line(s, 'Tiếng chuông', [
      textButton(s, 'bell-try', 'Nghe thử', () => ring($, { ...s.d, hasBell: true })),
      toggle(s, 'bell', 'Tiếng chuông', hasBell, () =>
        tweak($, d => ({ ...d, hasBell: !d.hasBell })),
      ),
    ]),
  ])
}

// ---- Lịch làm việc ---------------------------------------------------------

const hourChip = (s: Scene, minutes: number): RenderElement =>
  boxFace(s, hourLabel(minutes))

/** Giờ riêng của một thứ, đè lên giờ chung (FR-BL-02). */
function ownHours($: $, s: Scene, day: number, own: Hours): RenderElement {
  const key = `hours-${day}`
  const save = (next: Hours | null): unknown =>
    show($, { menu: null }).then(() =>
      tweak($, d => {
        const { [String(day)]: _old, ...rest } = d.dayHours

        return next === null
          ? { ...d, dayHours: rest }
          : next.workStart < next.shutdown
            ? { ...d, dayHours: { ...rest, [String(day)]: next } }
            : d
      }),
    )

  return line(s, weekdayName(day), [
    dropdown($, s, `${key}-start`, `Giờ bắt đầu ${weekdayName(day)}`, hourChip(s, own.workStart), () =>
      hourMenu(s, `${key}-start`, own.workStart, workStart => save({ ...own, workStart })),
      true,
      'box',
    ),
    dropdown($, s, `${key}-end`, `Giờ kết thúc ${weekdayName(day)}`, hourChip(s, own.shutdown), () =>
      hourMenu(s, `${key}-end`, own.shutdown, shutdown => save({ ...own, shutdown })),
      true,
      'box',
    ),
    iconButton(s, `${key}-clear`, `Bỏ giờ riêng ${weekdayName(day)}`, 'close', () => save(null)),
  ])
}

const WEEK = [1, 2, 3, 4, 5, 6, 0]

function hoursBlock($: $, s: Scene): RenderElement {
  const { hours, workdays, dayHours } = s.d
  const rest = WEEK.filter(day => dayHours[String(day)] === undefined)
  const set = async (patch: Partial<Data['hours']>): Promise<void> => {
    await show($, { menu: null })
    await tweak($, d => {
      const next = { ...d.hours, ...patch }

      return next.workStart < next.shutdown ? { ...d, hours: next } : d
    })
  }

  return block(s, 'Lịch làm việc', [
    line(s, 'Bắt đầu', [
      dropdown($, s, 'hours-start', 'Giờ bắt đầu', hourChip(s, hours.workStart), () =>
        hourMenu(s, 'hours-start', hours.workStart, workStart => set({ workStart })),
        true,
        'box',
      ),
    ]),
    line(s, 'Kết thúc', [
      dropdown($, s, 'hours-end', 'Giờ kết thúc', hourChip(s, hours.shutdown), () =>
        hourMenu(s, 'hours-end', hours.shutdown, shutdown => set({ shutdown })),
        true,
        'box',
      ),
    ]),
    line(
      s,
      'Ngày làm việc',
      [1, 2, 3, 4, 5, 6, 0].map(day =>
        textButton(
          s,
          `workday-${day}`,
          shortWeekdayName(day),
          () =>
            tweak($, (d, now) => {
              const next = d.workdays.includes(day)
                ? d.workdays.filter(other => other !== day)
                : [...d.workdays, day]

              // Luôn còn ít nhất một ngày làm việc.
              return next.length === 0 ? d : setWorkdays(d, now, next)
            }),
          { isOn: workdays.includes(day) },
        ),
      ),
    ),
    ...WEEK.map(day => {
      const own = dayHours[String(day)]

      return own === undefined ? null : ownHours($, s, day, own)
    }),
    rest.length > 0 &&
      line(s, 'Giờ riêng theo thứ', [
        dropdown(
          $,
          s,
          'hours-own',
          'Thêm giờ riêng cho một thứ',
          chipLabel(s, 'Thêm', 'plus'),
          () =>
            menuBox(
              s,
              rest.map(day =>
                menuItem(s, `hours-own-${day}`, weekdayName(day), () =>
                  show($, { menu: null }).then(() =>
                    tweak($, d => ({ ...d, dayHours: { ...d.dayHours, [String(day)]: d.hours } })),
                  ),
                ),
              ),
              20,
            ),
          true,
          'chip',
        ),
      ]),
  ])
}

// ---- Lịch Google -----------------------------------------------------------

function googleBlock($: $, s: Scene): RenderElement {
  const { Box, Text } = s.kit
  const { google } = s.d
  const { isSyncing } = s.v
  const hasHome = google.calendars.some(c => c.name === PUSH_CALENDAR)
  const error = google.error !== undefined && <Text color={COLOR.red}>{google.error}</Text>

  if (!google.isOn) {
    return block(s, 'Lịch Google', [
      <Box>
        {textButton(
          s,
          'google-connect',
          isSyncing ? 'Đang kết nối…' : 'Kết nối Google Calendar',
          () => connectGoogle($),
          { name: 'calendar' },
        )}
      </Box>,
      error,
    ])
  }

  return block(s, 'Lịch Google', [
    ...google.calendars.map(c =>
      line(s, c.name, [
        colorDot(s, c.color),
        toggle(s, `google-${c.id}`, c.name, c.isOn, () => pickCalendar($, c.id, !c.isOn)),
      ]),
    ),
    // Connector không tạo được lịch, nên cần lịch tên này có sẵn.
    line(
      s,
      hasHome
        ? `Đưa timebox lên lịch ${PUSH_CALENDAR}`
        : `Đưa timebox lên Google: cần một lịch tên ${PUSH_CALENDAR}`,
      [
        hasHome &&
          toggle(s, 'google-push', 'Đưa timebox lên Google', google.isPushing, () =>
            setPushing($, !google.isPushing),
          ),
      ],
    ),
    <Box alignItems="center" flexWrap="wrap" gap={1}>
      {textButton(
        s,
        'google-sync',
        isSyncing ? 'Đang đồng bộ…' : 'Đồng bộ ngay',
        () => syncGoogle($),
        { name: 'refresh' },
      )}
      {textButton(s, 'google-off', 'Ngắt kết nối', () => disconnectGoogle($))}
      {google.syncedAt !== null && (
        <Text size="caption" color={COLOR.soft}>
          {`Lần cuối ${clockTime(google.syncedAt)}`}
        </Text>
      )}
    </Box>,
    error,
  ])
}

// ---- Claude ----------------------------------------------------------------

const MAX_MEMORY = 100
const MAX_MEMORY_TEXT = 500

const newJob = (): Job => ({
  id: '',
  name: '',
  prompt: '',
  at: 8 * 60,
  days: [1, 2, 3, 4, 5],
  isOn: true,
})

function agentBlock($: $, s: Scene): RenderElement {
  const { Box, Text } = s.kit
  const { jobs, isJobsOn, memory } = s.d
  const isAdding = s.v.menu === 'memory-new'

  return block(s, 'Claude', [
    line(s, 'Lịch chạy', [
      jobs.length < MAX_JOBS &&
        iconButton(s, 'job-new', 'Thêm lịch chạy', 'plus', () =>
          openPopup($, { kind: 'job', job: newJob() }),
        ),
      toggle(s, 'jobs-toggle', 'Mọi lịch chạy', isJobsOn, () =>
        tweak($, d => ({ ...d, isJobsOn: !d.isJobsOn })),
      ),
    ]),
    ...jobs.map(job => (
      <Box alignItems="center" justifyContent="space-between" gap={1} width="100%" paddingLeft={1.6}>
        <Box flexShrink={1} minWidth={0}>
          {textPress(
            s,
            `job-${job.id}`,
            `Sửa lịch chạy ${job.name}`,
            () => openPopup($, { kind: 'job', job }),
            [
              <Text weight="medium" color={isJobsOn && job.isOn ? COLOR.ink : COLOR.faint} wrap="end">
                {job.name}
              </Text>,
              <Text size="caption" color={COLOR.soft} tabular>
                {`${daysTitle(job.days)} · ${hourLabel(job.at)}`}
              </Text>,
            ],
          )}
        </Box>
        {toggle(s, `job-${job.id}-toggle`, job.name, job.isOn, () =>
          tweak($, d => ({
            ...d,
            jobs: d.jobs.map(x => (x.id === job.id ? { ...x, isOn: !x.isOn } : x)),
          })),
        )}
      </Box>
    )),
    line(s, 'Ghi nhớ', [
      memory.length < MAX_MEMORY &&
        iconButton(s, 'memory-add', 'Thêm ghi nhớ', 'plus', () =>
          show($, { menu: 'memory-new' }).then(() => focusOn($, `memory-new-${memory.length}`)),
        ),
    ]),
    isAdding &&
      textField($, s, {
        key: `memory-new-${memory.length}`,
        ground: COLOR.main,
        autoFocus: true,
        placeholder: 'Ví dụ: buổi sáng chỉ xếp việc cần tập trung',
        value: '',
        onSubmit: text =>
          void show($, { menu: null }).then(() =>
            text.trim() === ''
              ? undefined
              : tweak($, d => ({
                  ...d,
                  nextId: d.nextId + 1,
                  memory: [
                    { id: String(d.nextId), text: text.trim().slice(0, MAX_MEMORY_TEXT) },
                    ...d.memory,
                  ],
                })),
          ),
      }),
    ...memory.map(item => (
      <Box alignItems="center" justifyContent="space-between" gap={1} width="100%" paddingLeft={1.6}>
        <Box flexShrink={1} minWidth={0}>
          <Text weight="medium" color={COLOR.ink}>
            {item.text}
          </Text>
        </Box>
        {iconButton(s, `memory-${item.id}-delete`, `Xoá ghi nhớ: ${item.text}`, 'close', () =>
          tweak($, d => ({ ...d, memory: d.memory.filter(m => m.id !== item.id) })),
        )}
      </Box>
    )),
  ])
}

// ---- Channel ---------------------------------------------------------------

function channelRow($: $, s: Scene, id: string, index: number): RenderElement {
  const { Box, Button, Text } = s.kit
  const { d } = s
  const channel = channelOf(d, id)
  const key = `channel-${id}`
  const others = d.channels.filter(c => c.id !== id)

  return (
    <Box key={`${key}-row`} alignItems="center" justifyContent="space-between" width="100%">
      <Box alignItems="center" gap={0.6} flexGrow={1} flexShrink={1} minWidth={0}>
        {dropdown($, s, `${key}-color`, `Màu của ${channel.name}`, channelMark(s, channel.color), () =>
          menuBox(
            s,
            [
              <Box flexWrap="wrap" width="100%" paddingX={1}>
                {PALETTE.map((color, i) => (
                  <Button
                    key={`${key}-color-${i}`}
                    label={`Màu ${i + 1}`}
                    plain
                    onPress={() =>
                      void show($, { menu: null }).then(() =>
                        change($, before => patchChannel(before, id, { color: i })),
                      )
                    }
                  >
                    <Box
                      key={`${key}-color-${i}-box`}
                      width={4}
                      height={1.4}
                      alignItems="center"
                      justifyContent="center"
                      hover={{ backgroundColor: COLOR.menuHover }}
                    >
                      {channelMark(s, color, 16)}
                    </Box>
                  </Button>
                ))}
              </Box>,
            ],
            18.5,
            'Màu:',
          ),
        )}
        {s.v.menu === `${key}-name` ? (
          textField($, s, {
            key: `${key}-input`,
            ground: COLOR.main,
            width: 28,
            autoFocus: true,
            value: channel.name,
            onSubmit: name =>
              void show($, { menu: null }).then(() =>
                change($, before => patchChannel(before, id, { name })),
              ),
          })
        ) : (
          textPress(
            s,
            `${key}-name`,
            `Đổi tên ${channel.name}`,
            () => show($, { menu: `${key}-name` }),
            <Text weight="medium" color={COLOR.ink}>
              {channel.name}
            </Text>,
          )
        )}
      </Box>
      <Box alignItems="center" flexShrink={0}>
        {index > 0 &&
          iconButton(s, `${key}-up`, `Đưa ${channel.name} lên`, 'up', () =>
            change($, before => moveChannel(before, id, -1)),
          )}
        {index < d.channels.length - 1 &&
          iconButton(s, `${key}-down`, `Đưa ${channel.name} xuống`, 'down', () =>
            change($, before => moveChannel(before, id, 1)),
          )}
        {others[0] !== undefined &&
          (isChannelUsed(d, id) ? (
            // Channel đang dùng: chọn channel nhận việc của nó.
            dropdown(
              $,
              s,
              `${key}-delete`,
              `Xoá ${channel.name}`,
              chipFace(s, 'trash', ''),
              () =>
                menuBox(
                  s,
                  [
                    ...others.map(c =>
                      menuItem(
                        s,
                        `${key}-to-${c.id}`,
                        c.name,
                        () =>
                          show($, { menu: null }).then(() =>
                            change($, before => removeChannel(before, id, c.id), {
                              say: `Đã xoá channel ${channel.name}`,
                            }),
                          ),
                        { mark: channelMark(s, channelOf(d, c.id).color) },
                      ),
                    ),
                  ],
                  31.6,
                  'Xoá, chuyển việc sang:',
                ),
              true,
            )
          ) : (
            iconButton(s, `${key}-delete`, `Xoá ${channel.name}`, 'trash', () =>
              change($, before => removeChannel(before, id, others[0]?.id ?? ''), {
                say: `Đã xoá channel ${channel.name}`,
              }),
            )
          ))}
      </Box>
    </Box>
  )
}

function channelBlock($: $, s: Scene): RenderElement {
  return block(s, 'Channel', [
    stackUp(
      s,
      s.d.channels.map((c, i) => channelRow($, s, c.id, i)),
      0.4,
    ),
    textField($, s, {
      key: `channel-new-${s.d.channels.length}`,
      ground: COLOR.main,
      placeholder: 'Tên channel mới',
      value: '',
      onSubmit: name => void change($, d => addChannel(d, name)),
    }),
  ])
}

// ---- Thông báo -------------------------------------------------------------

const LEADS = [0, 5, 10, 15, 30, 60].map(minutes => ({
  id: minutes,
  title: minutes === 0 ? 'Đúng giờ' : minutes === 60 ? 'Trước 1 giờ' : `Trước ${minutes} phút`,
}))
const END_LEADS = LEADS.filter(x => [0, 15, 30, 60].includes(x.id)).map(x =>
  x.id === 0 ? { ...x, title: 'Lúc kết thúc giờ làm' } : x,
)

/** Năm dòng theo thong-bao.md FR-TB-32; dòng Agent thì Claude Code tự báo. */
function reminderBlock($: $, s: Scene): RenderElement {
  const { reminders } = s.d
  const set = async <K extends keyof Reminders>(
    kind: K,
    patch: Partial<Reminders[K]>,
  ): Promise<void> => {
    await show($, { menu: null })
    await tweak($, d => ({
      ...d,
      reminders: { ...d.reminders, [kind]: { ...d.reminders[kind], ...patch } },
    }))
  }
  const isOn = (kind: keyof Reminders, label: string): RenderElement =>
    toggle(s, `remind-${kind}`, label, reminders[kind].isOn, () =>
      set(kind, { isOn: !reminders[kind].isOn }),
    )
  const lead = (kind: 'dayEnd' | 'task' | 'event', label: string): RenderElement =>
    line(s, label, [
      choice(
        $,
        s,
        `remind-${kind}-before`,
        `${label}: lúc nào`,
        kind === 'dayEnd' ? END_LEADS : LEADS,
        reminders[kind].before,
        before => set(kind, { before }),
        !reminders[kind].isOn,
      ),
      isOn(kind, label),
    ])
  const at = (kind: 'dayStart' | 'weekEnd', step: number): RenderElement =>
    reminders[kind].isOn
      ? dropdown(
          $,
          s,
          `remind-${kind}-at`,
          'Giờ nhắc',
          hourChip(s, reminders[kind].at),
          () =>
            hourMenu(
              s,
              `remind-${kind}-at`,
              reminders[kind].at,
              minutes => set(kind, { at: minutes }),
              step,
            ),
          true,
          'box',
        )
      : offFace(s, hourLabel(reminders[kind].at))
  const { weekEnd } = reminders

  return block(s, 'Thông báo', [
    line(s, 'Nhắc đầu ngày', [at('dayStart', 60), isOn('dayStart', 'Nhắc đầu ngày')]),
    lead('dayEnd', 'Nhắc cuối ngày'),
    line(s, 'Nhắc cuối tuần', [
      choice(
        $,
        s,
        'remind-weekEnd-day',
        'Thứ nhắc',
        [5, 6, 0].map(day => ({ id: day, title: weekdayName(day) })),
        weekEnd.weekday,
        day => set('weekEnd', { weekday: day }),
        !weekEnd.isOn,
        18,
      ),
      at('weekEnd', 15),
      isOn('weekEnd', 'Nhắc cuối tuần'),
    ]),
    lead('task', 'Việc tới giờ'),
    lead('event', 'Sự kiện Google'),
  ])
}

// ---- Dữ liệu ---------------------------------------------------------------

function dataBlock($: $, s: Scene): RenderElement {
  const { Box, Text } = s.kit
  const { backup } = s.d
  const files = s.v.backups ?? []

  return block(s, 'Dữ liệu', [
    line(s, 'Xuất ra tệp trong Downloads', [
      textButton(s, 'data-export', 'Xuất', () => exportData($)),
    ]),
    line(s, 'Nhập từ tệp, thay toàn bộ dữ liệu', [
      <Box flexDirection="column">
        {textButton(s, 'data-import', 'Nhập', async () => {
          await show($, { backups: await findBackups($) })
          await toggleMenu($, 'data-import')
        })}
        {s.v.menu === 'data-import' && (
          <Box position="absolute" top={1.4} right={0}>
            {menuBox(
              s,
              files.length === 0
                ? [
                    <Box paddingX={1.9} paddingY={0.4}>
                      <Text size="caption" color={COLOR.soft}>
                        Không thấy tệp nào trong Downloads
                      </Text>
                    </Box>,
                  ]
                : files.map(file =>
                    menuItem(s, `data-import-${file.name}`, file.name, () => importData($, file.path)),
                  ),
              48,
              files.length === 0 ? undefined : 'Nhập tệp:',
            )}
          </Box>
        )}
      </Box>,
    ]),
    line(s, 'Tự sao lưu mỗi ngày vào Documents', [
      backup.isOn && backup.last !== null && (
        <Text size="caption" color={COLOR.soft} tabular>
          {`Lần cuối ${shortDay(backup.last)}`}
        </Text>
      ),
      toggle(s, 'data-backup', 'Tự sao lưu', backup.isOn, async () => {
        await tweak($, d => ({ ...d, backup: { ...d.backup, isOn: !d.backup.isOn } }))
        await backUp($)
      }),
    ]),
  ])
}

// ---- Cả màn ----------------------------------------------------------------

const GROUPS: {
  title: string
  items: { id: SettingsSection; title: string; icon: IconName }[]
}[] = [
  {
    title: 'Kế hoạch',
    items: [
      { id: 'hours', title: 'Lịch làm việc', icon: 'clock' },
      { id: 'new', title: 'Việc mới', icon: 'plus' },
      { id: 'google', title: 'Lịch Google', icon: 'calendar' },
      { id: 'channels', title: 'Channel', icon: 'hash' },
    ],
  },
  {
    title: 'Tập trung',
    items: [
      { id: 'focus', title: 'Tập trung', icon: 'focus' },
      { id: 'reminders', title: 'Thông báo', icon: 'due' },
    ],
  },
  {
    title: 'Hệ thống',
    items: [
      { id: 'keys', title: 'Phím tắt và cửa sổ', icon: 'keyboard' },
      { id: 'claude', title: 'Claude', icon: 'bolt' },
      { id: 'data', title: 'Dữ liệu', icon: 'drift' },
    ],
  },
]

function sectionOf($: $, s: Scene): RenderElement {
  switch (s.v.section) {
    case 'hours':
      return hoursBlock($, s)
    case 'new':
      return newBlock($, s)
    case 'google':
      return googleBlock($, s)
    case 'channels':
      return channelBlock($, s)
    case 'focus':
      return focusBlock($, s)
    case 'reminders':
      return reminderBlock($, s)
    case 'keys':
      return keysBlock($, s)
    case 'claude':
      return agentBlock($, s)
    case 'data':
      return dataBlock($, s)
  }
}

const NAV_WIDTH = 24
const NAV_GAP = 6
/** Cột chính rộng 640 px. */
const MAIN_WIDTH = 84
/** Hẹp hơn thì thanh mục nằm trên, thành một hàng nút. */
const NAV_FITS = 72

function settingsNav($: $, s: Scene, isWide: boolean): RenderElement {
  const { Box, Button, Text } = s.kit
  const pick = (section: SettingsSection): unknown => show($, { section, menu: null })

  if (!isWide) {
    return (
      <Box flexWrap="wrap" gap={0.8} width="100%">
        {GROUPS.flatMap(group =>
          group.items.map(item =>
            textButton(s, `set-${item.id}`, item.title, () => pick(item.id), {
              isOn: item.id === s.v.section,
            }),
          ),
        )}
      </Box>
    )
  }

  return (
    <Box flexDirection="column" gap={1.6} width={NAV_WIDTH} flexShrink={0} paddingTop={0.4}>
      {GROUPS.map(group => (
        <Box flexDirection="column" gap={0.2} width="100%">
          <Box paddingLeft={1.2} paddingBottom={0.5}>
            <Text size="caption" weight="medium" color={COLOR.soft}>
              {group.title}
            </Text>
          </Box>
          {group.items.map(item => {
            const isOn = item.id === s.v.section

            return (
              <Button key={`set-${item.id}`} label={item.title} plain onPress={() => void pick(item.id)}>
                <Box
                  key={`set-${item.id}-box`}
                  width={NAV_WIDTH}
                  height={1.5}
                  padding={0}
                  paddingX={1.2}
                  alignItems="center"
                  gap={1.1}
                  borderStyle={CORNER}
                  borderColor={isOn ? COLOR.selected : COLOR.none}
                  backgroundColor={isOn ? COLOR.selected : COLOR.none}
                  hover={{ backgroundColor: isOn ? COLOR.on : COLOR.selected }}
                >
                  {symbol(s, item.icon, isOn ? COLOR.ink : COLOR.soft, 15)}
                  <Text weight="medium" color={isOn ? COLOR.ink : COLOR.navInk} wrap="end">
                    {item.title}
                  </Text>
                </Box>
              </Button>
            )
          })}
        </Box>
      ))}
    </Box>
  )
}

export function settingsScreen($: $, s: Scene): RenderElement {
  const { Box } = s.kit
  const isWide = s.columns >= NAV_FITS
  const width = Math.min(MAIN_WIDTH, isWide ? s.columns - NAV_WIDTH - NAV_GAP : s.columns)

  return (
    <Box
      flexDirection={isWide ? 'row' : 'column'}
      gap={isWide ? NAV_GAP : 1.6}
      alignItems="flex-start"
      width={isWide ? width + NAV_WIDTH + NAV_GAP : width}
    >
      {settingsNav($, s, isWide)}
      <Box width={width} flexShrink={0}>
        {sectionOf($, s)}
      </Box>
    </Box>
  )
}
