// Các popup nhỏ: sự kiện Google, tìm kiếm, bảng phím tắt, thay đổi của Claude, lịch chạy.

import type { RenderElement } from 'claude-code'

import type { Job, Popup } from '../types'
import { changesOf } from './changes'
import { COLOR } from './colors'
import {
  DAY,
  MINUTE,
  clockTime,
  dateKey,
  dayLabel,
  hourLabel,
  shortWeekdayName,
  weekday,
} from './dates'
import { MAX_JOBS } from './day'
import { googleDayUrl } from './google'
import { type $, closePopup, patchPopup, tweak, typed, undoLast, undoPiece } from './io'
import {
  cardBox,
  chipLabel,
  closeButton,
  dropdown,
  hourMenu,
  rule,
  stackUp,
  symbol,
  textButton,
  textField,
  type Child,
  type Scene,
} from './parts'
import { searchFields } from './search'

/** Hàng tên của một popup nhỏ, nút đóng ở cuối. */
function headRow($: $, s: Scene, title: string): RenderElement {
  const { Box, Text } = s.kit

  return (
    <Box alignItems="center" justifyContent="space-between" width="100%" paddingBottom={1}>
      <Box flexShrink={1} minWidth={0}>
        <Text size="title" weight="medium" color={COLOR.ink}>
          {title}
        </Text>
      </Box>
      {closeButton($, s)}
    </Box>
  )
}

// ---- Sự kiện Google --------------------------------------------------------

function eventDialog($: $, s: Scene, id: string, width: number): RenderElement | null {
  const { Box, Link, Text } = s.kit
  const event = s.d.google.events.find(e => e.id === id)

  if (event === undefined) {
    return null
  }

  const calendar = s.d.google.calendars.find(c => c.id === event.calendarId)
  const first = dateKey(event.from)
  // Sự kiện cả ngày kết thúc ở 00:00 của ngày sau ngày cuối.
  const last = dateKey(event.isAllDay === true ? event.to - 1 : event.to)
  const day = (key: string): string => `${weekday(key)}, ${dayLabel(key)}`
  const when =
    event.isAllDay === true
      ? first === last || event.to - event.from <= DAY * MINUTE
        ? `${day(first)} · cả ngày`
        : `${day(first)} – ${day(last)}`
      : first === last
        ? `${day(first)} · ${clockTime(event.from)}–${clockTime(event.to)}`
        : `${day(first)} ${clockTime(event.from)} – ${day(last)} ${clockTime(event.to)}`
  const fact = (icon: 'clock' | 'calendar' | 'pin', child: RenderElement): RenderElement => (
    <Box alignItems="flex-start" gap={1.2} width="100%">
      <Box flexShrink={0}>{symbol(s, icon, COLOR.soft)}</Box>
      <Box flexShrink={1} minWidth={0}>
        {child}
      </Box>
    </Box>
  )

  return cardBox(s, width, [
    stackUp(
      s,
      [
        headRow($, s, event.title),
        fact('clock', <Text color={COLOR.ink}>{when}</Text>),
        fact(
          'calendar',
          <Text color={calendar?.color ?? COLOR.ink}>{calendar?.name ?? 'Google Calendar'}</Text>,
        ),
        event.place !== undefined &&
          fact(
            'pin',
            /^https:\/\/\S+$/.test(event.place) ? (
              <Link href={event.place}>{event.place}</Link>
            ) : (
              <Text color={COLOR.ink}>{event.place}</Text>
            ),
          ),
        <Box paddingTop={1} gap={2}>
          {event.meet !== undefined && <Link href={event.meet}>Vào cuộc họp</Link>}
          <Link href={event.link ?? googleDayUrl(event.from)}>Mở trong Google Calendar</Link>
        </Box>,
      ],
      0.9,
    ),
  ])
}

// ---- Bảng phím tắt ---------------------------------------------------------

const KEYS: { title: string; rows: [string, string][] }[] = [
  {
    title: 'Việc đang chọn',
    rows: [
      ['↑ ↓ ← →', 'Chọn việc'],
      ['Alt + ↑ ↓', 'Đổi chỗ với việc kế bên'],
      ['Enter', 'Mở chi tiết'],
      ['Space', 'Xong, bỏ xong'],
      ['F', 'Bắt đầu, dừng'],
      ['T', 'Dời vào hôm nay'],
      ['D', 'Cất vào Lưu trữ; việc lặp thì bỏ lần này'],
      ['1 2 3 4', 'Gấp, Cao, Trung bình, Thấp'],
      ['Ctrl + D', 'Nhân bản'],
      ['Delete', 'Vào thùng rác; đang chọn timebox thì gỡ timebox'],
    ],
  },
  {
    title: 'Chung',
    rows: [
      ['N', 'Thêm việc'],
      ['Ctrl + Z', 'Hoàn tác'],
      ['Ctrl + F', 'Tìm kiếm'],
      ['Ctrl + 1 … 5', 'Hôm nay, Bảng, Lịch, Tập trung, Lưu trữ'],
      ['?', 'Bảng phím tắt'],
    ],
  },
]

function keysDialog($: $, s: Scene, width: number): RenderElement {
  const { Box, Text } = s.kit

  return cardBox(s, width, [
    headRow($, s, 'Bảng phím tắt'),
    ...KEYS.flatMap(group => [
      <Box paddingTop={1} paddingBottom={0.4}>
        <Text size="caption" weight="semibold" color={COLOR.faint}>
          {group.title.toUpperCase()}
        </Text>
      </Box>,
      ...group.rows.map(([key, text]) => (
        <Box alignItems="center" gap={1.4} width="100%" paddingY={0.25}>
          <Box width={14} flexShrink={0}>
            <Text weight="semibold" color={COLOR.ink} tabular>
              {key}
            </Text>
          </Box>
          <Box flexShrink={1} minWidth={0}>
            <Text color={COLOR.soft}>{text}</Text>
          </Box>
        </Box>
      )),
    ]),
    <Box paddingTop={1.4}>
      <Text size="caption" color={COLOR.faint}>
        Phím chạy sau khi bấm vào danh sách hay lịch, và không chạy khi đang gõ chữ.
      </Text>
    </Box>,
  ])
}

// ---- Thay đổi của Claude ---------------------------------------------------

function changesDialog($: $, s: Scene, width: number): RenderElement | null {
  const { Box, Text } = s.kit
  const changes = changesOf(s.d, s.now)

  if (s.d.undo?.by !== 'agent') {
    return null
  }

  return cardBox(s, width, [
    headRow($, s, 'Claude đã thay đổi'),
    changes.length === 0 && <Text color={COLOR.soft}>Không còn thay đổi nào.</Text>,
    ...changes.slice(0, 60).map(change => (
      <Box alignItems="center" justifyContent="space-between" gap={1.4} width="100%" paddingY={0.4}>
        <Box flexDirection="column" flexShrink={1} minWidth={0}>
          <Text weight="medium" color={COLOR.ink} wrap="end">
            {change.title}
          </Text>
          <Text size="caption" color={COLOR.soft}>
            {change.text}
          </Text>
        </Box>
        <Box flexShrink={0}>
          {textButton(s, `undo-${change.key}`, 'Hoàn tác', () => undoPiece($, change.key))}
        </Box>
      </Box>
    )),
    changes.length > 1 && (
      <Box paddingTop={1.4}>
        {textButton(
          s,
          'undo-all',
          'Hoàn tác tất cả',
          () => closePopup($).then(() => undoLast($)),
          { name: 'undo' },
        )}
      </Box>
    ),
  ])
}

// ---- Lịch chạy -------------------------------------------------------------

const WEEK = [1, 2, 3, 4, 5, 6, 0]

/** "Mỗi ngày", "T2–T6", hay "T2, T4". */
export const daysTitle = (days: number[]): string => {
  const picked = WEEK.filter(day => days.includes(day))

  return picked.length === 7
    ? 'Mỗi ngày'
    : picked.length > 2 && picked.every((day, i) => i === 0 || WEEK.indexOf(day) === WEEK.indexOf(picked[0] ?? 1) + i)
      ? `${shortWeekdayName(picked[0] ?? 1)}–${shortWeekdayName(picked.at(-1) ?? 1)}`
      : picked.map(shortWeekdayName).join(', ')
}

const cleanJob = (job: Job): Job => ({
  ...job,
  name: (typed.text === '' ? job.name : typed.text).trim().slice(0, 80),
  prompt: (typed.more === '' ? job.prompt : typed.more).trim().slice(0, 2000),
})

async function saveJob($: $, draft: Job): Promise<void> {
  const job = cleanJob(draft)

  if (job.name === '' || job.prompt === '' || job.days.length === 0) {
    return
  }

  await tweak($, d =>
    job.id === ''
      ? d.jobs.length >= MAX_JOBS
        ? d
        : { ...d, nextId: d.nextId + 1, jobs: [...d.jobs, { ...job, id: String(d.nextId) }] }
      : { ...d, jobs: d.jobs.map(x => (x.id === job.id ? { ...x, ...job } : x)) },
  )
  await closePopup($)
}

function jobDialog($: $, s: Scene, job: Job, width: number): RenderElement {
  const { Box } = s.kit
  const patch = (next: Partial<Job>): unknown =>
    patchPopup($, popup =>
      popup.kind === 'job' ? { kind: 'job', job: { ...popup.job, ...next } } : popup,
    )

  return cardBox(s, width, [
    stackUp(
      s,
      [
        headRow($, s, job.id === '' ? 'Thêm lịch chạy' : 'Lịch chạy'),
        <Box flexDirection="column" width="100%">
          {textField($, s, {
            key: 'job-name',
            autoFocus: true,
            placeholder: 'Tên, ví dụ: Tóm tắt buổi sáng',
            value: job.name,
            room: width - 6,
            onInput: text => {
              typed.text = text
            },
            onSubmit: text => {
              typed.text = text
            },
          })}
          {rule(s)}
        </Box>,
        textField($, s, {
          key: 'job-prompt',
          lines: 4,
          placeholder: 'Lời nhắn gửi Claude khi tới giờ',
          value: job.prompt,
          room: width - 6,
          onInput: text => {
            typed.more = text
          },
          onSubmit: text => {
            typed.more = text
          },
        }),
        <Box alignItems="center" flexWrap="wrap" gap={0.6}>
          {dropdown(
            $,
            s,
            'job-at',
            'Giờ chạy',
            chipLabel(s, hourLabel(job.at), 'clock', COLOR.ink),
            () => hourMenu(s, 'job-at', job.at, at => patch({ at })),
            false,
            'chip',
          )}
          {WEEK.map(day =>
            textButton(
              s,
              `job-day-${day}`,
              shortWeekdayName(day),
              () =>
                patch({
                  days: job.days.includes(day)
                    ? job.days.filter(other => other !== day)
                    : [...job.days, day],
                }),
              { isOn: job.days.includes(day) },
            ),
          )}
        </Box>,
        <Box justifyContent="space-between" width="100%" paddingTop={0.6}>
          {textButton(s, 'job-save', 'Lưu', () => saveJob($, job), { isPrimary: true })}
          {job.id !== '' &&
            textButton(s, 'job-delete', 'Xoá', async () => {
              await tweak($, d => ({ ...d, jobs: d.jobs.filter(x => x.id !== job.id) }))
              await closePopup($)
            })}
        </Box>,
      ],
      1,
    ),
  ])
}

type Small = Exclude<Popup, { kind: 'add-task' | 'add-goal' | 'task' | 'logs' | 'goal' }>

/** Popup nhỏ theo loại; thứ nó nói tới không còn thì trả `null`. */
export function dialog($: $, s: Scene, popup: Small, width: number): RenderElement | null {
  switch (popup.kind) {
    case 'event':
      return eventDialog($, s, popup.id, width)
    case 'search':
      return cardBox(s, width, [
        stackUp(s, [headRow($, s, 'Tìm kiếm'), ...searchFields($, s, true)] as Child[], 0.8),
      ])
    case 'keys':
      return keysDialog($, s, width)
    case 'changes':
      return changesDialog($, s, width)
    case 'job':
      return jobDialog($, s, popup.job, width)
  }
}
