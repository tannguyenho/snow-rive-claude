// Lần đầu mở Snow Rise: Giới thiệu, Chọn giờ làm việc, Kết nối lịch (onboarding.md).

import type { RenderElement } from 'claude-code'

import type { Data } from '../types'
import { CIRCLE, COLOR, CORNER } from './colors'
import { hourLabel } from './dates'
import { connectGoogle } from './google'
import { type $, go, show, tweak } from './io'
import { isNew } from './model'
import {
  dropdown,
  hourMenu,
  labelled,
  stackUp,
  symbol,
  textButton,
  type Child,
  type Scene,
} from './parts'
import type { IconName } from './pictures'

const STEPS = 3

/** Bước đang hiện; `null` là không ở phần giới thiệu. */
export const welcomeStep = (s: Scene): number | null => s.v.welcome ?? (isNew(s.d) ? 0 : null)

const CARDS: { icon: IconName; text: string }[] = [
  { icon: 'sunrise', text: 'Xây dựng thói quen lập kế hoạch mỗi ngày' },
  { icon: 'target', text: 'Tập trung mục tiêu và đánh giá hiệu quả' },
  { icon: 'bolt', text: 'Agent đồng hành hỗ trợ triển khai' },
]

async function finish($: $): Promise<void> {
  await tweak($, d => ({ ...d, isWelcomed: true }))
  await show($, { welcome: null })
  await go($, 'today')
}

/** Kéo thanh giờ: chỉ nhận khoảng hợp lệ. */
export async function setHoursFrom($: $, data: unknown): Promise<void> {
  const { from, to } = (typeof data === 'object' && data !== null ? data : {}) as Record<
    string,
    unknown
  >

  if (
    typeof from === 'number' &&
    typeof to === 'number' &&
    Number.isInteger(from) &&
    Number.isInteger(to) &&
    from >= 0 &&
    from < to &&
    to <= 24 * 60
  ) {
    await tweak($, d => ({ ...d, hours: { workStart: from, shutdown: to } }))
  }
}

function hoursPicker($: $, s: Scene, width: number): RenderElement {
  const { Box, Client, Text } = s.kit
  const { hours } = s.d
  const set = (patch: Partial<Data['hours']>): unknown =>
    show($, { menu: null }).then(() =>
      tweak($, d => {
        const next = { ...d.hours, ...patch }

        return next.workStart < next.shutdown ? { ...d, hours: next } : d
      }),
    )

  if (Client !== undefined && !s.v.isPlain) {
    return (
      <Client
        key="slider"
        module="./slider.tsx"
        width={width}
        height={5.6}
        props={{ from: hours.workStart, to: hours.shutdown, width }}
      />
    )
  }

  const pick = (key: 'workStart' | 'shutdown', label: string): RenderElement =>
    dropdown(
      $,
      s,
      `welcome-${key}`,
      label,
      labelled(s, label, <Text weight="bold">{hourLabel(hours[key])}</Text>),
      () => hourMenu(s, `welcome-${key}`, hours[key], minutes => set({ [key]: minutes })),
      false,
      'tall',
    )

  return (
    <Box gap={2}>
      {pick('workStart', 'Bắt đầu')}
      {pick('shutdown', 'Kết thúc')}
    </Box>
  )
}

function introStep(s: Scene): Child[] {
  const { Box, Text } = s.kit

  return [
    <Text size="title" weight="semibold" color={COLOR.ink}>
      Snow Rise xin chào!
    </Text>,
    <Text color={COLOR.soft}>
      Mình sẽ đồng hành cùng bạn lên kế hoạch và theo dõi công việc mỗi ngày.
    </Text>,
    <Box height={1} />,
    ...CARDS.map(card => (
      <Box
        alignItems="center"
        gap={1.6}
        width="100%"
        padding={0}
        paddingX={2}
        paddingY={1.2}
        borderStyle={CORNER}
        borderColor={COLOR.card}
        backgroundColor={COLOR.card}
      >
        {symbol(s, card.icon, COLOR.soft, 22)}
        <Text weight="medium" color={COLOR.ink}>
          {card.text}
        </Text>
      </Box>
    )),
  ]
}

function hoursStep($: $, s: Scene, width: number): Child[] {
  const { Box, Text } = s.kit
  const { dayStart } = s.d.reminders

  return [
    <Text size="title" weight="semibold" color={COLOR.ink}>
      Thời gian tập trung cho công việc?
    </Text>,
    <Box height={1} />,
    hoursPicker($, s, width),
    <Box height={1} />,
    <Box
      alignItems="center"
      justifyContent="space-between"
      width="100%"
      padding={0}
      paddingX={2}
      paddingY={1}
      borderStyle={CORNER}
      borderColor={COLOR.card}
      backgroundColor={COLOR.card}
    >
      <Text weight="semibold" color={COLOR.ink}>
        Thời gian lập kế hoạch mỗi ngày
      </Text>
      {dropdown(
        $,
        s,
        'welcome-plan',
        'Thời gian lập kế hoạch mỗi ngày',
        <Box alignItems="center" gap={1}>
          <Text weight="medium" color={COLOR.ink} tabular>
            {hourLabel(dayStart.at)}
          </Text>
          {symbol(s, 'open', COLOR.soft, 13)}
        </Box>,
        () =>
          hourMenu(s, 'welcome-plan', dayStart.at, at =>
            show($, { menu: null }).then(() =>
              tweak($, d => ({
                ...d,
                reminders: { ...d.reminders, dayStart: { ...d.reminders.dayStart, at, isOn: true } },
              })),
            ),
          ),
        true,
        'box',
      )}
    </Box>,
  ]
}

function calendarStep($: $, s: Scene): Child[] {
  const { Box, Text } = s.kit
  const { google } = s.d

  return [
    <Text size="title" weight="semibold" color={COLOR.ink}>
      Kết nối với lịch của bạn
    </Text>,
    <Text color={COLOR.soft}>Thấy lịch họp ngay cạnh việc của bạn.</Text>,
    <Box height={1} />,
    google.isOn && google.syncedAt !== null ? (
      <Box alignItems="center" gap={1}>
        {symbol(s, 'check', COLOR.green)}
        <Text color={COLOR.ink}>Đã kết nối Google Calendar</Text>
      </Box>
    ) : (
      <Box>
        {textButton(
          s,
          'welcome-google',
          s.v.isSyncing ? 'Đang kết nối…' : 'Kết nối Google Calendar',
          () => connectGoogle($),
          { name: 'calendar' },
        )}
      </Box>
    ),
    google.error !== undefined && <Text color={COLOR.red}>{google.error}</Text>,
  ]
}

export function welcomeFrame($: $, s: Scene, step: number): RenderElement {
  const { Box } = s.kit
  const width = Math.min(64, s.columns - 6)
  const content =
    step === 0 ? introStep(s) : step === 1 ? hoursStep($, s, width) : calendarStep($, s)
  const isLast = step === STEPS - 1

  return (
    <Box
      width="100%"
      minHeight={s.rows}
      justifyContent="center"
      backgroundColor={COLOR.main}
      paddingTop={Math.max(2, Math.floor((s.rows - 26) / 2))}
    >
      <Box flexDirection="column" width={width}>
        {stackUp(
          s,
          [
            stackUp(s, content, 0.9),
            <Box height={2} />,
            <Box alignItems="center" justifyContent="space-between" width="100%">
              <Box width={14}>
                {step > 0 &&
                  textButton(s, 'welcome-back', 'Quay lại', () =>
                    show($, { welcome: step - 1, menu: null }),
                  )}
              </Box>
              <Box gap={0.8}>
                {Array.from({ length: STEPS }, (_, i) => (
                  <Box
                    width={1.1}
                    height={0.42}
                    padding={0}
                    borderStyle={CIRCLE}
                    borderColor={i === step ? COLOR.accent : COLOR.strong}
                    backgroundColor={i === step ? COLOR.accent : COLOR.strong}
                  />
                ))}
              </Box>
              <Box width={14} justifyContent="flex-end">
                {textButton(
                  s,
                  'welcome-next',
                  step === 0 ? 'Bắt đầu nào' : isLast ? 'Vào Snow Rise' : 'Tiếp tục',
                  () => (isLast ? finish($) : show($, { welcome: step + 1, menu: null })),
                  { isPrimary: true },
                )}
              </Box>
            </Box>,
          ],
          0,
        )}
      </Box>
    </Box>
  )
}
