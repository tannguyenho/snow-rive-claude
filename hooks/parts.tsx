// Mảnh dùng chung của các màn: nút, dropdown, ô chọn, thẻ việc, thẻ mục tiêu.

import type { Elements, RenderElement } from 'claude-code'

import type { Bucket, Data, Goal, Place, Priority, Task, Toast, View } from '../types'
import { CIRCLE, COLOR, CORNER, under } from './colors'
import {
  addDays,
  addMonths,
  dayName,
  daysInMonth,
  duration,
  hourLabel,
  length,
  mondayOf,
  shortDay,
  shortWeekdayName,
  toMinutes,
  weekdayOf,
} from './dates'
import { boxLabel, boxOn, goalTasks, goalTotals } from './day'
import { type $, change, closePopup, go, goSettings, openPopup, pushPopup, show, toggleMenu, tweak } from './io'
import {
  BUCKETS,
  LEVELS,
  PRIORITIES,
  actualMs,
  bucketTitle,
  channelOf,
  goalState,
  isLate,
  priorityOf,
  setDone,
  setGoalDone,
  startFocus,
} from './model'
import { type IconName, checkCircle, chip, chipWidth, dayDot, dot, icon, solidIcon } from './pictures'

export type Kit = Pick<Elements['desktop'], 'Box' | 'Button' | 'Input' | 'Link' | 'Text'> & {
  /** Terminal không có Svg: chỗ đó vẽ ký tự thay hình. */
  Svg?: Elements['desktop']['Svg']
  /** Chỉ app desktop có Client, tức có kéo thả. */
  Client?: Elements['desktop']['Client']
}

/** Thứ mọi màn cần để vẽ. */
export type Scene = {
  kit: Kit
  d: Data
  v: View
  toast: Toast | null
  now: number
  today: string
  /** Ngày đang xem. */
  day: string
  /** Bề rộng của vùng đang vẽ, tính bằng cột. */
  columns: number
  /** Số hàng nhìn thấy của pane, và hàng đầu tiên đang thấy. */
  rows: number
  offset: number
  isFull: boolean
}

/** Bề rộng một cột tính bằng pixel, ước lượng: hình tự co khi chỗ hẹp hơn. */
export const COLUMN_PX = 7.6

export type Child = RenderElement | string | false | null | undefined

/** Pane đứng cạnh khung chat: nút còn biểu tượng, dropdown to thì xếp dọc. */
export const isNarrow = (s: Scene): boolean => s.columns < 80

// ---- Mảnh nhỏ --------------------------------------------------------------

export const picture = (s: Scene, source: string, alt: string, glyph: string): RenderElement => {
  const { Svg, Text } = s.kit

  return Svg === undefined ? (
    <Text color={COLOR.soft}>{glyph}</Text>
  ) : (
    <Svg source={source} alt={alt} />
  )
}

const GLYPHS: Partial<Record<IconName, string>> = {
  plus: '+',
  left: '‹',
  right: '›',
  collapse: '«',
  extend: '»',
  check: '✓',
  up: '↑',
  down: '↓',
  close: '×',
  pip: 'PiP',
  expand: '⤢',
  shrink: '⤡',
  hash: '#',
  flag: '⚑',
  target: '◎',
  sort: '↕',
  more: '⋯',
  repeat: '↻',
  undo: '↶',
  play: '▶',
  pause: '❚❚',
}

export const symbol = (
  s: Scene,
  name: IconName,
  color: string = COLOR.soft,
  size?: number,
): RenderElement => picture(s, icon(name, color, size), name, GLYPHS[name] ?? '•')

/** Tooltip nằm phía nào của nút. */
export type TipSide = 'below' | 'below-end' | 'left' | 'right'

const TIP_AT = {
  below: { top: 1.5, left: 0 },
  'below-end': { top: 1.5, right: 0 },
  left: { top: 0.1, right: 5.4 },
  right: { top: 0.05, left: 5.6 },
} as const

/** Nút chỉ có biểu tượng thì rê vào hiện tên của nó. */
export const withTip = (
  s: Scene,
  key: string,
  text: string,
  button: RenderElement,
  side: TipSide = 'below',
): RenderElement => {
  const { Box, Svg, Text } = s.kit

  return Svg === undefined ? (
    button
  ) : (
    <Box key={`${key}-tip`} flexShrink={0}>
      {button}
      <Box
        position="absolute"
        {...TIP_AT[side]}
        display="none"
        hover={{ display: 'flex' }}
        width={Math.ceil([...text].length * 0.9 + 3)}
        height={1.35}
        padding={0}
        paddingX={1}
        alignItems="center"
        borderStyle={CORNER}
        borderColor={COLOR.ring}
        backgroundColor={COLOR.card}
      >
        <Text size="caption" weight="medium" color={COLOR.soft} wrap="end">
          {text}
        </Text>
      </Box>
    </Box>
  )
}

/**
 * Hình nhỏ bấm được: vòng đánh dấu (`isRound`), ▶, dấu ×. Rê vào thì có nền sáng quanh hình.
 * Nút chiếm đúng chỗ một hàng chữ, phần nền cao hơn thì lề âm bù lại.
 */
export const markPress = (
  s: Scene,
  key: string,
  label: string,
  onPress: () => unknown,
  mark: RenderElement,
  size: number,
  isRound = false,
): RenderElement => {
  const { Box, Button, Svg } = s.kit
  const tall = isRound ? size + 8 : Math.max(20, size + 6)

  return Svg === undefined ? (
    <Button key={key} label={label} plain onPress={() => void onPress()}>
      {mark}
    </Button>
  ) : (
    <Box flexShrink={0} marginY={-(tall - Math.max(20, size)) / 20}>
      <Button key={key} label={label} plain onPress={() => void onPress()}>
        <Box
          key={`${key}-box`}
          width={(size + 8) / CH_PX}
          height={tall / 20}
          padding={0}
          alignItems="center"
          justifyContent="center"
          borderStyle={isRound ? CIRCLE : CORNER}
          borderColor={COLOR.none}
          backgroundColor={COLOR.none}
          hover={{ backgroundColor: COLOR.lit, borderColor: COLOR.lit }}
        >
          {mark}
        </Box>
      </Button>
    </Box>
  )
}

/** Nút trần: chỉ có biểu tượng, nền hiện khi rê. */
export const iconButton = (
  s: Scene,
  key: string,
  label: string,
  name: IconName,
  onPress: () => unknown,
  size = 14,
): RenderElement => {
  const { Box, Button } = s.kit

  return (
    <Button key={key} label={label} plain onPress={() => void onPress()}>
      <Box
        key={`${key}-box`}
        padding={0}
        paddingX={0.57}
        paddingY={0.4}
        borderStyle={CORNER}
        borderColor={COLOR.none}
        hover={{ backgroundColor: COLOR.on, borderColor: COLOR.on }}
      >
        {symbol(s, name, COLOR.soft, size)}
      </Box>
    </Button>
  )
}

/**
 * Chữ bấm được. Rê vào thì hiện nền ôm quanh chữ, nên chữ có đệm hai bên; lề âm kéo chữ về
 * đúng hàng với thứ trên dưới nó, và bù viền 1 px mỗi phía.
 */
export const textPress = (
  s: Scene,
  key: string,
  label: string,
  onPress: () => unknown,
  content: RenderElement | (RenderElement | null | false)[],
  box: { gap?: number; minHeight?: number; isRow?: true; isWide?: true } = {},
): RenderElement => {
  const { Box, Button, Svg } = s.kit
  // Terminal không có nền khi rê.
  const isPlain = Svg === undefined

  return (
    <Box
      {...(isPlain ? {} : { marginLeft: -0.8, marginY: -0.1 })}
      flexShrink={1}
      minWidth={0}
      {...(box.isWide === true ? { width: '100%' } : {})}
    >
      <Button key={key} label={label} plain onPress={() => void onPress()}>
        <Box
          {...(isPlain
            ? {}
            : {
                key: `${key}-box`,
                padding: 0,
                paddingX: 0.67,
                borderStyle: CORNER,
                borderColor: COLOR.none,
                hover: { backgroundColor: COLOR.on, borderColor: COLOR.on },
              })}
          {...(box.isRow === true
            ? { alignItems: 'center' as const }
            : { flexDirection: 'column' as const })}
          {...(box.isWide === true ? { width: '100%' } : {})}
          {...(box.gap === undefined ? {} : { gap: box.gap })}
          {...(box.minHeight === undefined ? {} : { minHeight: box.minHeight })}
        >
          {content}
        </Box>
      </Button>
    </Box>
  )
}

/** Nút khung vuông trên thanh công cụ, tên hiện khi rê. */
export const chipButton = (
  s: Scene,
  key: string,
  label: string,
  name: IconName,
  onPress: () => unknown,
  side: TipSide = 'below',
): RenderElement => {
  const { Box, Button } = s.kit

  return withTip(
    s,
    key,
    label,
    <Button key={key} label={label} plain onPress={() => void onPress()}>
      <Box
        key={`${key}-box`}
        width={3.2}
        height={1.2}
        padding={0}
        alignItems="center"
        justifyContent="center"
        borderStyle={CORNER}
        borderColor={COLOR.strong}
        backgroundColor={COLOR.card}
        hover={{ backgroundColor: COLOR.on }}
      >
        {symbol(s, name, COLOR.soft, 14)}
      </Box>
    </Button>,
    side,
  )
}

/** Mặt của nút khung: biểu tượng và chữ nhỏ đậm. */
export const chipLabel = (
  s: Scene,
  text: string,
  name?: IconName,
  color: string = COLOR.soft,
): RenderElement => {
  const { Box, Text } = s.kit

  return (
    <Box alignItems="center" gap={0.6}>
      {name !== undefined && symbol(s, name, color, 14)}
      {text !== '' && (
        <Text size="caption" weight="semibold" color={color} tabular wrap="end">
          {text}
        </Text>
      )}
    </Box>
  )
}

/** Nút khung cao 24 px; `isPrimary` là nút chính của màn, mỗi màn một nút. */
export const textButton = (
  s: Scene,
  key: string,
  label: string,
  onPress: () => unknown,
  options: { name?: IconName; isPrimary?: boolean; isOn?: boolean } = {},
): RenderElement => {
  const { Box, Button } = s.kit
  const isPrimary = options.isPrimary === true
  const isOn = options.isOn === true

  return (
    <Button key={key} label={label} plain onPress={() => void onPress()}>
      <Box
        key={`${key}-box`}
        height={1.2}
        padding={0}
        paddingX={0.8}
        alignItems="center"
        borderStyle={CORNER}
        borderColor={isPrimary ? COLOR.button : COLOR.strong}
        backgroundColor={isPrimary ? COLOR.button : isOn ? COLOR.on : COLOR.card}
        hover={{ backgroundColor: isPrimary ? COLOR.buttonHover : isOn ? COLOR.lit : COLOR.on }}
      >
        {isPrimary && options.name === 'play' ? (
          <Box alignItems="center" gap={0.8}>
            {picture(s, solidIcon('play', '#FFFFFF', 12), 'Bắt đầu', '▶')}
            {chipLabel(s, label, undefined, '#FFFFFF')}
          </Box>
        ) : (
          chipLabel(s, label, options.name, isPrimary ? '#FFFFFF' : isOn ? COLOR.ink : COLOR.soft)
        )}
      </Box>
    </Button>
  )
}

/** Nút lớn của nghi thức: cao 36 px, rộng hết cột. */
export const bigButton = (
  s: Scene,
  key: string,
  label: string,
  onPress: () => unknown,
  isPrimary = false,
): RenderElement => {
  const { Box, Button, Text } = s.kit

  return (
    <Button key={key} label={label} plain onPress={() => void onPress()}>
      <Box
        key={`${key}-box`}
        width="100%"
        paddingX={1}
        height={1.8}
        padding={0}
        alignItems="center"
        justifyContent="center"
        borderStyle={CORNER}
        borderColor={isPrimary ? COLOR.button : COLOR.outline}
        backgroundColor={isPrimary ? COLOR.button : COLOR.card}
        hover={{ backgroundColor: isPrimary ? COLOR.buttonHover : COLOR.on }}
      >
        <Text weight="medium" color={isPrimary ? '#FFFFFF' : COLOR.ink} wrap="end">
          {label}
        </Text>
      </Box>
    </Button>
  )
}

/** Thanh tiến độ cao 8 px. */
export const bar = (
  s: Scene,
  value: number,
  max: number,
  color: string = COLOR.green,
  track: string = COLOR.track,
): RenderElement => {
  const { Box } = s.kit
  const share = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0

  return (
    <Box
      height={0.4}
      width="100%"
      padding={0}
      overflow="hidden"
      borderStyle={CIRCLE}
      borderColor={track}
      backgroundColor={track}
    >
      {share > 0 && (
        <Box
          height="100%"
          width={`${share}%`}
          padding={0}
          borderStyle={CIRCLE}
          borderColor={color}
          backgroundColor={color}
        />
      )}
    </Box>
  )
}

/** Một `ch` của app desktop, tính bằng px. */
export const CH_PX = 7.6

export const timeChip = (s: Scene, label: string, isLive = false): RenderElement =>
  picture(s, chip(label, isLive), label, label)

/** Nhãn nhỏ chữ hoa đầu một nhóm. */
export const overline = (s: Scene, text: string): RenderElement => {
  const { Text } = s.kit

  return (
    <Text size="caption" weight="semibold" color={COLOR.soft}>
      {text.toUpperCase()}
    </Text>
  )
}

/** Khối nền thẻ, không viền thấy được. */
export const panel = (s: Scene, children: Child[]): RenderElement => {
  const { Box } = s.kit

  return (
    <Box
      flexDirection="column"
      gap={0.8}
      width="100%"
      padding={0}
      paddingX={2.1}
      paddingY={1.4}
      borderStyle={CORNER}
      borderColor={COLOR.card}
      backgroundColor={COLOR.card}
    >
      {children}
    </Box>
  )
}

export const heading = (s: Scene, title: string, subtitle: string): RenderElement => {
  const { Box, Text } = s.kit

  return (
    <Box flexDirection="column">
      <Text size="title" weight="semibold" color={COLOR.ink}>
        {title}
      </Text>
      {subtitle !== '' && (
        <Text weight="medium" color={COLOR.soft}>
          {subtitle}
        </Text>
      )}
    </Box>
  )
}

/** Tên của một khối lớn. */
export const blockTitle = (s: Scene, title: string): RenderElement => {
  const { Text } = s.kit

  return (
    <Text size="heading" weight="semibold" color={COLOR.ink}>
      {title}
    </Text>
  )
}

/**
 * Các khối chồng từ trên xuống, nhưng vẽ từ dưới lên: dropdown mở ra từ khối trên
 * được vẽ sau, nên đè lên khối dưới.
 */
export const stackUp = (s: Scene, children: Child[], gap: number | string = 'sm'): RenderElement => {
  const { Box } = s.kit

  return (
    <Box flexDirection="column-reverse" gap={gap as never} width="100%">
      {children.filter(child => child !== null && child !== false && child !== undefined).reverse()}
    </Box>
  )
}

// ---- Ô nhập ----------------------------------------------------------------

type Field = {
  key: string
  value: string
  placeholder?: string
  autoFocus?: true
  /** Số dòng ít nhất và nhiều nhất để lộ: ô cao dần theo chữ, quá nữa thì cuộn. */
  lines?: number
  max?: number
  /** Bề rộng dành cho chữ, tính bằng cột, để đoán chỗ xuống dòng. */
  room?: number
  /** Màu nền chỗ ô nằm. */
  ground?: string
  width?: number
  onInput?: (text: string) => void
  onSubmit: (text: string) => void
}

/** Số dòng chữ cần khi mỗi dòng rộng `room` cột, tính dư một chút vì chữ xuống dòng theo từ. */
const linesOf = (text: string, room: number): number =>
  text
    .split('\n')
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / Math.max(8, room - 3))), 0)

/**
 * Ô nhập không khung (DESIGN.md 7.26). App vẽ viền và vòng focus ở mép ô, nên ô lệch ra ngoài
 * khối cắt vài pixel là mất cả hai; chữ thụt 12 px trong ô thì về sát mép trái. Ô luôn là
 * loại nhiều dòng vì ô một dòng của app chỉ rộng 183 px.
 */
export function textField(
  $: $,
  s: Scene,
  {
    lines: least = 1,
    max = least > 1 ? 14 : 4,
    room = 60,
    ground = COLOR.card,
    width,
    onInput,
    onSubmit,
    ...rest
  }: Field,
): RenderElement {
  const { Box, Input, Svg } = s.kit
  const isLong = least > 1
  // Ô dài thì luôn dư một dòng trống ở cuối.
  const need = (text: string): number =>
    Math.min(max, Math.max(least, linesOf(text, room) + (isLong ? 1 : 0)))
  const lines = s.v.field?.key === rest.key ? s.v.field.lines : need(rest.value)
  // Tên thì chỉ một dòng, dù dán vào nhiều dòng.
  const flat = (text: string): string => (isLong ? text : text.replace(/\s*\n\s*/g, ' '))
  const field = {
    ...rest,
    onInput: (text: string) => {
      if (need(text) !== lines) {
        void show($, { field: { key: rest.key, lines: need(text) } })
      }

      onInput?.(flat(text))
    },
    onSubmit: (text: string) => onSubmit(flat(text)),
  }

  // Terminal không có khung để giấu.
  if (Svg === undefined) {
    return <Input {...field} {...(lines > 1 ? { rows: lines } : {})} />
  }

  return (
    <Box
      width={width ?? '100%'}
      height={lines + 0.4}
      flexShrink={1}
      overflow="hidden"
      backgroundColor={under(ground)}
    >
      <Box
        position="absolute"
        top={-0.2}
        left={-1.35}
        // Ô cao thì chừa thanh cuộn ở mép phải.
        right={lines > 1 ? -0.3 : -1.35}
        flexDirection="column"
      >
        <Input {...field} rows={Math.max(2, lines)} />
      </Box>
    </Box>
  )
}

/** Ô nhờ Claude: viết vài chữ, Claude lập kế hoạch. */
export function wishField($: $, s: Scene, prompt: (wish: string) => string): RenderElement {
  const { Box } = s.kit

  return (
    <Box
      width="100%"
      padding={0}
      paddingX={1.4}
      paddingY={0.8}
      borderStyle={CORNER}
      borderColor={COLOR.card}
      backgroundColor={COLOR.card}
    >
      {textField($, s, {
        key: 'wish',
        lines: 3,
        room: isNarrow(s) ? Math.max(20, s.columns - 14) : 30,
        placeholder: 'Viết vài chữ, Claude sẽ lập kế hoạch',
        value: '',
        onSubmit: text => {
          if (text.trim() !== '') {
            void $.prompt.submit({ text: prompt(text.trim()) })
          }
        },
      })}
    </Box>
  )
}

// ---- Dropdown --------------------------------------------------------------

/** Hộp menu; `title` nói menu làm gì, ví dụ "Chọn channel:". */
export const menuBox = (
  s: Scene,
  children: Child[],
  width: number,
  title?: string,
): RenderElement => {
  const { Box, Text } = s.kit

  return (
    <Box
      flexDirection="column"
      width={width}
      padding={0}
      paddingY={0.5}
      borderStyle={CORNER}
      borderColor={COLOR.edge}
      backgroundColor={COLOR.card}
    >
      {title !== undefined && (
        <Box paddingX={1.9} paddingBottom={0.4}>
          <Text size="caption" color={COLOR.soft} wrap="end">
            {title}
          </Text>
        </Box>
      )}
      {children}
    </Box>
  )
}

/** Vạch chia trong menu. */
export const menuRule = (s: Scene): RenderElement => {
  const { Box } = s.kit

  return <Box width="100%" height={0.05} marginY={0.6} backgroundColor={COLOR.rule} />
}

export const menuItem = (
  s: Scene,
  key: string,
  label: string,
  onPress: () => unknown,
  options: { mark?: RenderElement; isOn?: boolean; isLink?: boolean; detail?: string; isShort?: true } = {},
): RenderElement => {
  const { Box, Button, Text } = s.kit
  const isLink = options.isLink === true

  return (
    <Button key={key} label={label} plain onPress={() => void onPress()}>
      <Box
        key={`${key}-box`}
        width="100%"
        height={options.isShort === true ? 1.2 : 1.4}
        padding={0}
        paddingX={1.9}
        alignItems="center"
        justifyContent="space-between"
        gap={1}
        hover={{ backgroundColor: options.isOn === true ? COLOR.menuLit : COLOR.menuHover }}
      >
        <Box alignItems="center" gap={1.1} flexShrink={1} minWidth={0}>
          {options.mark}
          <Text
            {...(isLink ? { size: 'caption' as const } : {})}
            weight="medium"
            color={isLink ? COLOR.accent : COLOR.ink}
            wrap="end"
          >
            {label}
          </Text>
        </Box>
        {options.detail !== undefined && (
          <Text size="caption" weight="medium" color={COLOR.soft} wrap="end">
            {options.detail}
          </Text>
        )}
        {options.isOn === true && symbol(s, 'check', COLOR.ink, 15)}
      </Box>
    </Button>
  )
}

/** Mặt nút mở menu: `chip` trên thanh công cụ, `box` trong Cài đặt, `bare` ở đầu popup. */
export type DropdownLook = 'bare' | 'chip' | 'box'

const LOOKS = {
  bare: { height: 1.5, paddingX: 0.9, borderColor: COLOR.none, color: COLOR.none, top: 1.7 },
  chip: { height: 1.2, paddingX: 0.8, borderColor: COLOR.strong, color: COLOR.card, top: 1.4 },
  box: { height: 1.5, paddingX: 1.5, borderColor: COLOR.edge, color: COLOR.none, top: 1.7 },
} as const

/** Nút mở dropdown, và dropdown nằm ngay dưới nó. */
export function dropdown(
  $: $,
  s: Scene,
  key: string,
  label: string,
  trigger: RenderElement,
  menu: () => RenderElement,
  isRight = false,
  look: DropdownLook | 'tall' = 'bare',
): RenderElement {
  const { Box, Button } = s.kit
  const isOpen = s.v.menu === key
  // `tall`: nút trần có nhãn ở trên giá trị.
  const isTall = look === 'tall'
  const face = LOOKS[isTall ? 'bare' : look]
  const open = look === 'chip' ? COLOR.on : COLOR.rail
  const hot = isOpen && look === 'chip' ? COLOR.lit : COLOR.on

  return (
    <Box key={`${key}-at`} flexDirection="column" flexShrink={0}>
      <Button key={key} label={label} plain onPress={() => void toggleMenu($, key)}>
        <Box
          key={`${key}-box`}
          {...(isTall ? { paddingY: 0.3 } : { height: face.height })}
          padding={0}
          paddingX={face.paddingX}
          alignItems="center"
          borderStyle={CORNER}
          borderColor={isOpen && look !== 'chip' ? open : face.borderColor}
          backgroundColor={isOpen ? open : face.color}
          hover={{ backgroundColor: hot, ...(look === 'chip' ? {} : { borderColor: hot }) }}
        >
          {trigger}
        </Box>
      </Button>
      {isOpen && (
        <Box
          position="absolute"
          top={isTall ? 2.5 : face.top}
          {...(isRight ? { right: 0 } : { left: 0 })}
        >
          {menu()}
        </Box>
      )}
    </Box>
  )
}

/** Nhãn nhỏ đứng trên một giá trị: "NGÀY" trên "Hôm nay". */
export const labelled = (
  s: Scene,
  label: string,
  value: RenderElement,
  isRight = false,
): RenderElement => {
  const { Box, Text } = s.kit

  return (
    <Box flexDirection="column" alignItems={isRight ? 'flex-end' : 'flex-start'}>
      <Text size="caption" color={COLOR.faint}>
        {label.toUpperCase()}
      </Text>
      {value}
    </Box>
  )
}

/** Biểu tượng kèm chữ, trong một nút dropdown. */
export const chipFace = (
  s: Scene,
  name: IconName,
  text: string,
  color: string = COLOR.soft,
  textColor: string = color === COLOR.soft ? COLOR.soft : COLOR.ink,
): RenderElement => {
  const { Box, Text } = s.kit

  return (
    <Box alignItems="center" gap={0.9}>
      {symbol(s, name, color)}
      {text !== '' && (
        <Text weight="medium" color={textColor} tabular wrap="end">
          {text}
        </Text>
      )}
    </Box>
  )
}

/** Ưu tiên ở đầu popup: chưa đặt thì mờ, đã đặt thì cờ đặc mang màu. */
export const priorityFace = (
  s: Scene,
  priority: { id: Priority; title: string; color: string },
  hasWords: boolean,
): RenderElement => {
  const { Box, Text } = s.kit
  const isSet = priority.id !== 'medium'
  const text = isSet ? priority.title : 'Ưu tiên'

  return (
    <Box alignItems="center" gap={0.9}>
      {isSet ? priorityMark(s, priority, 16) : symbol(s, 'flag', COLOR.faint)}
      {hasWords && (
        <Text weight="medium" color={isSet ? COLOR.ink : COLOR.faint} wrap="end">
          {text}
        </Text>
      )}
    </Box>
  )
}

/** Chấm màu: chỉ cho lịch Google. */
export const colorDot = (s: Scene, color: string): RenderElement =>
  picture(s, dot(color), 'màu', '●')

/** Dấu # mang màu của channel. */
export const channelMark = (s: Scene, color: string, size = 15): RenderElement =>
  symbol(s, 'hash', color, size)

/** Cờ ưu tiên: đã đặt thì tô đặc, Trung bình thì rỗng. */
export const priorityMark = (
  s: Scene,
  priority: { id: Priority; color: string },
  size = 14,
): RenderElement =>
  priority.id === 'medium'
    ? symbol(s, 'flag', priority.color, size)
    : picture(s, solidIcon('flag', priority.color, size), 'Ưu tiên', '⚑')

// ---- Ô chọn ----------------------------------------------------------------

/** Lịch tháng nhỏ. `min` là ngày sớm nhất chọn được. */
export function monthPicker(
  $: $,
  s: Scene,
  key: string,
  selected: string | undefined,
  onPick: (date: string) => unknown,
  min = '',
): RenderElement {
  const { Box, Button, Text } = s.kit
  const month = s.v.month ?? selected ?? s.today
  const first = `${month.slice(0, 8)}01`
  const total = daysInMonth(Number(month.slice(0, 4)), Number(month.slice(5, 7)))
  const start = mondayOf(first)
  const weeks = Math.ceil((((weekdayOf(first) + 6) % 7) + total) / 7)
  const turn = (step: number): unknown => show($, { month: addMonths(first, step) })
  const cell = (text: string, color: string, isHead = false): RenderElement => (
    <Box width={4} height={isHead ? 1 : 1.5} alignItems="center" justifyContent="center">
      <Text size="caption" weight="medium" color={color} tabular>
        {text}
      </Text>
    </Box>
  )

  return (
    <Box flexDirection="column" alignItems="center" width="100%">
      <Box alignItems="center" justifyContent="space-between" width={28}>
        {iconButton(s, `${key}-prev`, 'Tháng trước', 'left', () => turn(-1))}
        <Text weight="semibold" color={COLOR.ink}>
          {`Tháng ${Number(month.slice(5, 7))}, ${month.slice(0, 4)}`}
        </Text>
        {iconButton(s, `${key}-next`, 'Tháng sau', 'right', () => turn(1))}
      </Box>
      <Box>
        {[1, 2, 3, 4, 5, 6, 0].map(day => cell(shortWeekdayName(day), COLOR.faint, true))}
      </Box>
      {Array.from({ length: weeks }, (_, week) => (
        <Box>
          {Array.from({ length: 7 }, (_unused, i) => addDays(start, week * 7 + i)).map(date => {
            const isOther = date.slice(0, 7) !== month.slice(0, 7)
            const text = String(Number(date.slice(8)))

            return date < min ? (
              cell(text, COLOR.off)
            ) : (
              <Button
                key={`${key}-${date}`}
                label={shortDay(date)}
                plain
                onPress={() => void onPick(date)}
              >
                <Box
                  key={`${key}-${date}-box`}
                  width={4}
                  height={1.5}
                  padding={0}
                  alignItems="center"
                  justifyContent="center"
                  borderStyle={CIRCLE}
                  borderColor={COLOR.none}
                  hover={
                    date === selected
                      ? { backgroundColor: COLOR.menuLit, borderColor: COLOR.menuLit }
                      : { backgroundColor: COLOR.menuHover, borderColor: COLOR.menuHover }
                  }
                >
                  {date === selected ? (
                    picture(s, dayDot(text), text, `[${text}]`)
                  ) : (
                    <Text
                      size="caption"
                      weight="medium"
                      color={date === s.today ? COLOR.accent : isOther ? COLOR.faint : COLOR.ink}
                      tabular
                    >
                      {text}
                    </Text>
                  )}
                </Box>
              </Button>
            )
          })}
        </Box>
      ))}
    </Box>
  )
}

/** Chọn ngày, hay một ngăn của Lưu trữ. */
export function placeMenu(
  $: $,
  s: Scene,
  key: string,
  place: Place,
  onPick: (place: Place) => unknown,
  /** Việc đã xong và lần lặp không vào Lưu trữ. */
  hasBuckets = true,
): RenderElement {
  const { Box } = s.kit
  const date = 'date' in place ? place.date : undefined
  const quick = [
    { title: 'Hôm nay', date: s.today },
    { title: 'Ngày mai', date: addDays(s.today, 1) },
    { title: 'Thứ Hai tới', date: addDays(mondayOf(s.today), 7) },
  ]

  return menuBox(
    s,
    [
      ...quick.map(q =>
        menuItem(s, `${key}-to-${q.title}`, q.title, () => onPick({ date: q.date }), {
          isOn: q.date === date,
        }),
      ),
      hasBuckets && menuRule(s),
      hasBuckets && (
        <Box flexWrap="wrap" width="100%">
          {BUCKETS.map(b => (
            <Box key={`${key}-in-${b.id}-at`} width="50%">
              {menuItem(s, `${key}-in-${b.id}`, b.title, () => onPick({ bucket: b.id }), {
                isOn: 'bucket' in place && place.bucket === b.id,
              })}
            </Box>
          ))}
        </Box>
      ),
      menuRule(s),
      monthPicker($, s, key, date, picked => onPick({ date: picked }), s.today),
    ],
    34,
    'Chuyển tới:',
  )
}

/** Mười sáu mức Kế hoạch, bốn hàng; giá trị lẻ đứng đầu. */
export const planMenu = (
  s: Scene,
  key: string,
  current: number,
  onPick: (minutes: number) => unknown,
  title = 'Kế hoạch:',
): RenderElement => {
  const levels = LEVELS.includes(current) ? LEVELS : [current, ...LEVELS]

  return menuBox(
    s,
    levels.map(minutes =>
      menuItem(s, `${key}-${minutes}`, length(minutes), () => onPick(minutes), {
        isOn: minutes === current,
        isShort: true,
      }),
    ),
    18,
    title,
  )
}

export function channelMenu(
  $: $,
  s: Scene,
  key: string,
  current: string,
  onPick: (id: string) => unknown,
): RenderElement {
  return menuBox(
    s,
    [
      ...s.d.channels.map(c =>
        menuItem(s, `${key}-${c.id}`, c.name, () => onPick(c.id), {
          mark: channelMark(s, channelOf(s.d, c.id).color),
          isOn: c.id === current,
        }),
      ),
      menuItem(s, `${key}-manage`, 'Quản lý channel', () => goSettings($, 'channels'), { isLink: true }),
    ],
    31.6,
    'Chọn channel:',
  )
}

export const priorityMenu = (
  s: Scene,
  key: string,
  current: Priority,
  onPick: (priority: Priority) => unknown,
): RenderElement =>
  menuBox(
    s,
    PRIORITIES.map(p =>
      menuItem(s, `${key}-${p.id}`, p.title, () => onPick(p.id), {
        mark: priorityMark(s, p),
        isOn: p.id === current,
      }),
    ),
    22,
    'Ưu tiên:',
  )

const GOAL_STATES = [
  { id: 'doing', title: 'Đang thực hiện', color: COLOR.purple },
  { id: 'new', title: 'Mới tạo', color: COLOR.soft },
  { id: 'done', title: 'Đã hoàn thành', color: COLOR.green },
] as const

export const goalColor = (goal: Goal): string =>
  GOAL_STATES.find(state => state.id === goalState(goal))?.color ?? COLOR.soft

export function goalMenu(
  s: Scene,
  key: string,
  current: string | undefined,
  onPick: (id: string | null) => unknown,
): RenderElement {
  const { Box } = s.kit

  return menuBox(
    s,
    [
      ...GOAL_STATES.flatMap(state => {
        const goals = s.d.goals.filter(g => goalState(g) === state.id)

        return goals.length === 0
          ? []
          : [
              <Box paddingX={1.9} paddingY={0.4}>
                {overline(s, state.title)}
              </Box>,
              ...goals
                .slice(-12)
                .reverse()
                .map(g =>
                  menuItem(s, `${key}-${g.id}`, g.title, () => onPick(g.id), {
                    mark: symbol(s, 'target', state.color, 16),
                    isOn: g.id === current,
                  }),
                ),
            ]
      }),
      menuItem(s, `${key}-none`, 'Bỏ chọn', () => onPick(null), { isLink: true }),
    ],
    38,
    'Chọn mục tiêu:',
  )
}

/** "9:00", "17:30" từ một danh sách giờ cách nhau `step` phút. */
export const hourMenu = (
  s: Scene,
  key: string,
  current: number | undefined,
  onPick: (minutes: number) => unknown,
  step = 30,
): RenderElement => {
  const { Box, Button, Text } = s.kit

  return menuBox(
    s,
    [
      <Box flexWrap="wrap" width="100%" paddingX={0.9}>
        {Array.from({ length: (24 * 60) / step }, (_, i) => i * step).map(minutes => (
          <Button
            key={`${key}-${minutes}`}
            label={hourLabel(minutes)}
            plain
            onPress={() => void onPick(minutes)}
          >
            <Box
              key={`${key}-${minutes}-box`}
              width={6.2}
              height={1.4}
              alignItems="center"
              justifyContent="center"
              backgroundColor={minutes === current ? COLOR.menuHover : COLOR.none}
              hover={{ backgroundColor: minutes === current ? COLOR.menuLit : COLOR.menuHover }}
            >
              <Text size="caption" color={COLOR.ink} tabular>
                {hourLabel(minutes)}
              </Text>
            </Box>
          </Button>
        ))}
      </Box>,
    ],
    52,
  )
}

/** Nút lọc theo channel: "Bộ lọc", hay "#Công việc +1". */
export function channelFilter(
  $: $,
  s: Scene,
  key: string,
  picked: string[],
  onChange: (ids: string[]) => unknown,
  {
    isRight = false,
    isBrief = false,
    icon = 'filter',
  }: { isRight?: boolean; isBrief?: boolean; icon?: IconName } = {},
): RenderElement {
  const first = picked[0]
  const label =
    first === undefined
      ? isBrief
        ? ''
        : 'Bộ lọc'
      : `#${channelOf(s.d, first).name}${picked.length > 1 ? ` +${picked.length - 1}` : ''}`

  return dropdown(
    $,
    s,
    key,
    'Lọc theo channel',
    chipLabel(s, label, icon, first === undefined ? COLOR.soft : COLOR.accent),
    () =>
      menuBox(
        s,
        [
          ...s.d.channels.map(c =>
            menuItem(
              s,
              `${key}-${c.id}`,
              c.name,
              () =>
                onChange(
                  picked.includes(c.id) ? picked.filter(id => id !== c.id) : [...picked, c.id],
                ),
              { mark: channelMark(s, channelOf(s.d, c.id).color), isOn: picked.includes(c.id) },
            ),
          ),
          picked.length > 0 &&
            menuItem(s, `${key}-clear`, 'Bỏ lọc', () => onChange([]), { isLink: true }),
        ],
        31.6,
        'Lọc theo channel:',
      ),
    isRight,
    'chip',
  )
}

// ---- Việc ------------------------------------------------------------------

/** Chữ hạn chót trên dòng việc (FR-VIEC-15). */
export const dueTag = (
  task: Task,
  now: number,
  today: string,
): { text: string; isLate: boolean } | undefined => {
  const due = task.due

  if (due === undefined || task.isDone) {
    return undefined
  }

  return isLate(task, now)
    ? { text: 'Quá hạn', isLate: true }
    : {
        text:
          due.date !== today
            ? `Hạn ${shortDay(due.date)}`
            : due.minutes === undefined
              ? 'Hạn hôm nay'
              : `Hạn ${hourLabel(due.minutes)}`,
        isLate: false,
      }
}

/** Chỗ của việc: ngày dự định, hay ngăn trong Lưu trữ. */
export const placeLabel = (task: Task, today: string): string =>
  task.date === null ? `Lưu trữ · ${bucketTitle(task.bucket)}` : dayName(task.date, today)

/** Thực tế và Kế hoạch: "25p / 30p", chưa làm thì "30p". */
export const timeText = (d: Data, task: Task, now: number): string => {
  const actual = toMinutes(actualMs(d, task.id, now))

  return actual > 0 || d.running?.taskId === task.id
    ? `${length(actual)} / ${length(task.planMinutes)}`
    : length(task.planMinutes)
}

/** Bấm ▶: việc về hôm nay, timer chạy, mở Tập trung (FR-HN-25). */
export async function startTask($: $, id: string, subtaskId?: string): Promise<void> {
  const d = await tweak($, (before, now) => startFocus(before, now, id, subtaskId))

  if (d.focus.opensScreen) {
    await go($, 'focus')
  }
}

type CardOptions = {
  /** Tiền tố của key khi việc hiện hai chỗ trên cùng màn. */
  at?: string
  /** Chữ nhỏ đứng đầu hàng dưới, ví dụ ngày của việc. */
  note?: string
  /** Đang ở trong chính mục tiêu đó: không nhắc lại tên. */
  hidesGoal?: boolean
  /** Nút thêm ở cuối hàng dưới. */
  actions?: Child[]
  /** Popup mở chồng lên popup đang mở. */
  isPushed?: boolean
}

/**
 * Thẻ việc không kéo được: dùng ở nghi thức, tìm kiếm, và lúc không có Client. Bấm đâu trên thẻ
 * cũng mở việc; vòng đánh dấu và nút ▶ nằm đè lên trên, vì nút không chứa được nút khác.
 */
export function taskCard(
  $: $,
  s: Scene,
  task: Task,
  { at = '', note = '', actions, isPushed = false, hidesGoal = false }: CardOptions = {},
): RenderElement {
  const { Box, Button, Text } = s.kit
  const { d, now, today } = s
  const isRunning = d.running?.taskId === task.id
  const canStart = !task.isDone && task.date !== null && !isRunning
  const goal = hidesGoal ? undefined : d.goals.find(g => g.id === task.goalId)?.title
  const box = task.date === null ? undefined : boxOn(task, task.date)
  const due = dueTag(task, now, today)
  const priority = priorityOf(task)
  const channel = channelOf(d, task.channelId)
  const caption = [note, box === undefined ? '' : boxLabel(box), goal].filter(Boolean).join(' · ')
  const popup = { kind: 'task' as const, id: task.id }
  const time = timeText(d, task, now)
  // Trong nút, chữ `wrap="end"` đòi đủ bề ngang của nó và đẩy thẻ tràn cột; `maxLines` thì không.
  const lower = (
    <Box
      justifyContent="space-between"
      alignItems="center"
      gap="sm"
      width="100%"
      minWidth={0}
      paddingLeft={3.5}
    >
      <Box alignItems="center" gap={1} flexShrink={1} minWidth={0}>
        {priority.id !== 'medium' && priorityMark(s, priority, 13)}
        {due !== undefined && (
          <Text size="caption" weight="medium" color={due.isLate ? COLOR.red : COLOR.soft} maxLines={1}>
            {due.text}
          </Text>
        )}
        {caption !== '' && (
          <Text size="caption" weight="medium" color={COLOR.faint} tabular maxLines={1}>
            {caption}
          </Text>
        )}
      </Box>
      <Box alignItems="center" gap={0.5} flexShrink={0}>
        {channelMark(s, channel.color, 13)}
        <Text size="caption" weight="medium" color={COLOR.soft} wrap="end">
          {channel.name}
        </Text>
        {actions !== undefined && !isNarrow(s) && (
          <Box alignItems="center" gap={0.6} paddingLeft={0.8}>
            {actions}
          </Box>
        )}
      </Box>
    </Box>
  )

  return (
    <Box
      key={`${at}card-${task.id}`}
      flexDirection="column"
      padding={0}
      width="100%"
      borderStyle={CORNER}
      borderColor={isRunning ? COLOR.green : COLOR.card}
      backgroundColor={COLOR.card}
      hover={isRunning ? { backgroundColor: COLOR.cardHover } : { borderColor: COLOR.ring }}
    >
      <Button
        key={`${at}open-${task.id}`}
        label={`Chi tiết: ${task.title}`}
        plain
        onPress={() => void (isPushed ? pushPopup($, popup) : openPopup($, popup))}
      >
        <Box
          flexDirection="column"
          gap={0.7}
          width="100%"
          minWidth={0}
          paddingX={1.3}
          paddingTop={1}
          paddingBottom={actions === undefined ? 1 : 0.35}
        >
          <Box alignItems="flex-start" justifyContent="space-between" gap={1.2} width="100%">
            <Box
              flexShrink={1}
              minWidth={0}
              paddingLeft={3.5}
              {...(canStart ? { paddingRight: 2.4 } : {})}
            >
              <Text
                weight="medium"
                color={task.isDone ? COLOR.faint : COLOR.ink}
                strikethrough={task.isDone}
              >
                {task.title}
              </Text>
            </Box>
            <Box flexShrink={0}>{timeChip(s, time, isRunning)}</Box>
          </Box>
          {actions === undefined && lower}
        </Box>
      </Button>
      {actions !== undefined && (
        <Box
          flexDirection="column"
          gap={0.6}
          width="100%"
          paddingX={1.3}
          paddingTop={0.35}
          paddingBottom={1}
        >
          {lower}
          {isNarrow(s) && (
            <Box justifyContent="flex-end" gap={0.6} width="100%">
              {actions}
            </Box>
          )}
        </Box>
      )}
      <Box position="absolute" top={0.55} left={1.3}>
        {taskCheck($, s, task, at)}
      </Box>
      {canStart && (
        <Box position="absolute" top={0.6} right={2.1 + chipWidth(time) / CH_PX}>
          {startButton($, s, task, at)}
        </Box>
      )}
    </Box>
  )
}

function taskCheck($: $, s: Scene, task: Task, at: string): RenderElement {
  return markPress(
    s,
    `${at}check-${task.id}`,
    `${task.isDone ? 'Bỏ xong' : 'Xong'}: ${task.title}`,
    () => change($, (before, time) => setDone(before, time, task.id, !task.isDone)),
    picture(
      s,
      checkCircle(task.isDone),
      task.isDone ? 'Đã xong' : 'Chưa xong',
      task.isDone ? '✓' : '○',
    ),
    16,
    true,
  )
}

function startButton($: $, s: Scene, task: Task, at: string): RenderElement {
  return markPress(
    s,
    `${at}start-${task.id}`,
    `Bắt đầu: ${task.title}`,
    () => startTask($, task.id),
    symbol(s, 'play', COLOR.faint, 13),
    13,
  )
}

/** Việc nằm trong thẻ mục tiêu của nó: một hàng, không nền. */
function taskLine($: $, s: Scene, task: Task): RenderElement {
  const { Box, Text } = s.kit
  const { d, now } = s
  const isRunning = d.running?.taskId === task.id
  const note = placeLabel(task, s.today)

  return (
    <Box
      key={`g-card-${task.id}`}
      alignItems="flex-start"
      justifyContent="space-between"
      gap={1.2}
      width="100%"
      padding={0}
      paddingX={0.6}
      paddingY={0.4}
      hover={{ backgroundColor: COLOR.cardHover }}
    >
      <Box alignItems="flex-start" gap={1.2} flexGrow={1} flexShrink={1} minWidth={0}>
        <Box flexShrink={0} paddingTop={0.1}>
          {taskCheck($, s, task, 'g-')}
        </Box>
        {textPress(
          s,
          `g-open-${task.id}`,
          `Chi tiết: ${task.title}`,
          () => openPopup($, { kind: 'task', id: task.id }),
          <Text
            weight="medium"
            color={task.isDone ? COLOR.faint : COLOR.ink}
            strikethrough={task.isDone}
          >
            {task.title}
          </Text>,
          { isWide: true },
        )}
      </Box>
      <Box alignItems="center" gap={0.8} flexShrink={0}>
        {note !== '' && (
          <Text size="caption" weight="medium" color={COLOR.faint} tabular wrap="end">
            {note}
          </Text>
        )}
        {!task.isDone && task.date !== null && !isRunning && startButton($, s, task, 'g-')}
        {timeChip(s, timeText(d, task, now), isRunning)}
      </Box>
    </Box>
  )
}

// ---- Mục tiêu --------------------------------------------------------------

export function goalCheck($: $, s: Scene, goal: Goal, at = '', size = 18): RenderElement {
  const state = goalState(goal)

  return markPress(
    s,
    `${at}goal-check-${goal.id}`,
    `${goal.isDone ? 'Mở lại' : 'Hoàn thành'} mục tiêu: ${goal.title}`,
    () => change($, (d, now) => setGoalDone(d, now, goal.id, !goal.isDone)),
    picture(
      s,
      checkCircle(goal.isDone, size, goalColor(goal)),
      GOAL_STATES.find(g => g.id === state)?.title ?? '',
      goal.isDone ? '✓' : '○',
    ),
    size,
    true,
  )
}

/** "Thực tế / Kế hoạch" của mục tiêu, dạng giờ và phút. */
export const goalTime = (s: Scene, goal: Goal): string => {
  const { actualMinutes, planMinutes } = goalTotals(s.d, goal.id, s.now)

  return planMinutes + actualMinutes === 0
    ? ''
    : `${duration(actualMinutes)} / ${duration(planMinutes)}`
}

/** Thẻ mục tiêu kèm việc của nó trong tuần `monday`. */
export function goalCard($: $, s: Scene, goal: Goal, monday: string): RenderElement {
  const { Box, Button, Text } = s.kit
  const tasks = goalTasks(s.d, goal.id, s.today, monday)
  const time = goalTime(s, goal)
  const isPastWeek = addDays(monday, 6) < s.today
  const channel = channelOf(s.d, goal.channelId)
  const key = `goal-add-${goal.id}`

  return panel(s, [
    <Box justifyContent="space-between" alignItems="flex-start" gap="sm" width="100%">
      <Box alignItems="flex-start" gap={1.2} flexShrink={1} minWidth={0}>
        <Box flexShrink={0} paddingTop={0.1}>
          {goalCheck($, s, goal)}
        </Box>
        {textPress(
          s,
          `goal-open-${goal.id}`,
          `Chi tiết mục tiêu: ${goal.title}`,
          () => openPopup($, { kind: 'goal', id: goal.id }),
          [
            <Text
              weight="semibold"
              color={goal.isDone ? COLOR.faint : COLOR.ink}
              strikethrough={goal.isDone}
            >
              {goal.title}
            </Text>,
            <Box alignItems="center" gap={0.5}>
              {channelMark(s, channel.color, 13)}
              <Text size="caption" weight="medium" color={COLOR.soft} wrap="end">
                {channel.name}
              </Text>
            </Box>,
          ],
          { gap: 0.3 },
        )}
      </Box>
      {time !== '' && <Box flexShrink={0}>{timeChip(s, time)}</Box>}
    </Box>,
    tasks.length > 0 && rule(s),
    tasks.length > 0 && (
      <Box flexDirection="column" width="100%">
        {tasks.map(task => taskLine($, s, task))}
      </Box>
    ),
    !goal.isDone && !isPastWeek && (
      <Box>
        <Button
          key={key}
          label="Thêm việc"
          plain
          onPress={() => void openPopup($, goalPlace(goal))}
        >
          <Box
            key={`${key}-box`}
            alignItems="center"
            gap={1.3}
            padding={0}
            paddingX={0.67}
            paddingY={0.3}
            borderStyle={CORNER}
            borderColor={COLOR.none}
            hover={{ backgroundColor: COLOR.on, borderColor: COLOR.on }}
          >
            {symbol(s, 'plus', COLOR.faint, 15)}
            <Text weight="medium" color={COLOR.faint} hover={{ color: COLOR.ink }}>
              Thêm việc
            </Text>
          </Box>
        </Button>
      </Box>
    ),
  ])
}

/** Popup Thêm việc mở từ một mục tiêu: vào Nháp, theo channel của mục tiêu. */
export const goalPlace = (goal: Goal) => ({
  kind: 'add-task' as const,
  place: { bucket: 'draft' as Bucket },
  goalId: goal.id,
  channelId: goal.channelId,
  round: 0,
})

/** Dòng "+ Thêm việc" hay "+ Thêm mục tiêu", cao 34 px. */
export function addButton(
  $: $,
  s: Scene,
  key: string,
  label: string,
  popup: View['popups'][number],
  isPushed = false,
): RenderElement {
  const { Box, Button, Text } = s.kit

  return (
    <Button
      key={key}
      label={label}
      plain
      onPress={() => void (isPushed ? pushPopup($, popup) : openPopup($, popup))}
    >
      <Box
        key={`${key}-box`}
        alignItems="center"
        gap={1.3}
        width="100%"
        height={1.7}
        padding={0}
        paddingX={1.4}
        borderStyle={CORNER}
        borderColor={COLOR.card}
        backgroundColor={COLOR.card}
        hover={{ backgroundColor: COLOR.cardHover, borderColor: COLOR.ring }}
      >
        {symbol(s, 'plus', COLOR.faint, 15)}
        <Text weight="medium" color={COLOR.soft} hover={{ color: COLOR.ink }}>
          {label}
        </Text>
      </Box>
    </Button>
  )
}

// ---- Khung popup -----------------------------------------------------------

export const cardBox = (s: Scene, width: number, children: Child[], minHeight?: number): RenderElement => {
  const { Box } = s.kit

  return (
    <Box
      flexDirection="column"
      width={width}
      {...(minHeight === undefined ? {} : { minHeight })}
      padding={0}
      paddingX={2.6}
      paddingY={2}
      borderStyle={CORNER}
      borderColor={COLOR.card}
      backgroundColor={COLOR.card}
    >
      {children}
    </Box>
  )
}

/** Vạch mảnh giữa hai phần. */
export const rule = (s: Scene): RenderElement => {
  const { Box } = s.kit

  return <Box width="100%" height={0.05} backgroundColor={COLOR.rule} />
}

export function closeButton($: $, s: Scene): RenderElement {
  const isStacked = s.v.popups.length > 1

  return iconButton(
    s,
    'popup-close',
    isStacked ? 'Quay lại' : 'Đóng',
    isStacked ? 'left' : 'close',
    () => closePopup($),
  )
}
