// Tìm kiếm: ô chữ, bộ lọc và kết quả. Dùng ở thanh bên phải và ở popup (Ctrl+F).

import type { RenderElement } from 'claude-code'

import type { SearchWhen, Task } from '../types'
import { COLOR } from './colors'
import { dayName, shortDay } from './dates'
import { isAsking, searchTasks } from './day'
import { type $, openPopup, show } from './io'
import { PRIORITIES, channelOf } from './model'
import {
  channelFilter,
  channelMark,
  chipLabel,
  dropdown,
  isNarrow,
  menuBox,
  menuItem,
  monthPicker,
  priorityMark,
  rule,
  symbol,
  taskCard,
  textButton,
  textField,
  type Child,
  type Scene,
} from './parts'

const WHENS: { id: SearchWhen; title: string }[] = [
  { id: 'any', title: 'Mọi ngày' },
  { id: 'today', title: 'Hôm nay' },
  { id: 'week', title: 'Tuần này' },
  { id: 'next-week', title: 'Tuần sau' },
  { id: 'past', title: 'Đã qua' },
  { id: 'none', title: 'Trong Lưu trữ' },
  { id: 'range', title: 'Khoảng ngày…' },
]

export function searchFields($: $, s: Scene, isInPopup: boolean): Child[] {
  const { Box, Text } = s.kit
  const { search } = s.v
  const set = (patch: Partial<typeof search>): unknown =>
    show($, v => ({ search: { ...v.search, ...patch } }))
  const found = searchTasks(s.d, search, s.today)
  const { from, to } = search
  const whenText =
    search.when === 'range' && from !== undefined
      ? to === undefined || to === from
        ? shortDay(from)
        : `${shortDay(from)} – ${shortDay(to)}`
      : (WHENS.find(w => w.id === search.when)?.title ?? '')
  // Bấm ngày đầu rồi ngày cuối; bấm lần nữa thì chọn lại từ đầu.
  const pickDay = (date: string): unknown =>
    from === undefined || to !== undefined || date < from
      ? show($, v => {
          const { to: _to, ...rest } = v.search

          return { search: { ...rest, when: 'range', from: date } }
        })
      : show($, v => ({ menu: null, month: null, search: { ...v.search, to: date } }))
  const flags = PRIORITIES.filter(p => search.priorities.includes(p.id))

  // Chỗ hẹp thì nút này xuống hàng riêng, để không nằm đè lên menu của ba nút lọc.
  const isTight = !isInPopup || isNarrow(s)
  const hide = textButton(
    s,
    'search-hide',
    'Ẩn việc đã xong',
    () => set({ hidesDone: !search.hidesDone }),
    { isOn: search.hidesDone },
  )

  return [
    <Box flexDirection="column" width="100%">
      <Box
        alignItems="center"
        gap={1}
        width="100%"
        {...(isInPopup ? {} : { paddingX: 1.4, paddingY: 0.5 })}
      >
      {!isInPopup && symbol(s, 'search', COLOR.soft, 16)}
      <Box flexGrow={1} flexShrink={1} minWidth={0}>
      {textField($, s, {
        key: 'search',
        autoFocus: true,
        placeholder: 'Tên việc',
        value: '',
        room: isInPopup ? 50 : 30,
        ground: isInPopup ? COLOR.card : COLOR.rail,
        onInput: text => void set({ text }),
        onSubmit: text => void set({ text }),
      })}
      </Box>
      </Box>
      {rule(s)}
    </Box>,
    <Box flexWrap="wrap" alignItems="center" gap={0.8} {...(isInPopup ? {} : { paddingX: 1.4 })}>
      {channelFilter($, s, 'search-filter', search.channels, channels => set({ channels }))}
      {dropdown(
        $,
        s,
        'search-when',
        'Lọc theo ngày',
        chipLabel(s, whenText, 'calendar', search.when === 'any' ? COLOR.soft : COLOR.accent),
        () =>
          menuBox(
            s,
            [
              ...WHENS.map(w =>
                menuItem(
                  s,
                  `search-when-${w.id}`,
                  w.title,
                  () =>
                    show($, v => {
                      const { from: _from, to: _to, ...rest } = v.search

                      return {
                        menu: w.id === 'range' ? 'search-when' : null,
                        search: { ...rest, when: w.id },
                      }
                    }),
                  { isOn: w.id === search.when },
                ),
              ),
              search.when === 'range' &&
                monthPicker($, s, 'search-day', to ?? from, date => pickDay(date)),
            ],
            search.when === 'range' ? 34 : 24,
            'Ngày:',
          ),
        !isInPopup,
        'chip',
      )}
      {dropdown(
        $,
        s,
        'search-priority',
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
                `search-priority-${p.id}`,
                p.title,
                () =>
                  set({
                    priorities: search.priorities.includes(p.id)
                      ? search.priorities.filter(id => id !== p.id)
                      : [...search.priorities, p.id],
                  }),
                {
                  mark: priorityMark(s, p),
                  isOn: search.priorities.includes(p.id),
                },
              ),
            ),
            22,
            'Lọc theo ưu tiên:',
          ),
        !isInPopup,
        'chip',
      )}
      {!isTight && hide}
    </Box>,
    isTight && <Box {...(isInPopup ? {} : { paddingX: 1.4 })}>{hide}</Box>,
    <Box flexDirection="column" gap={isInPopup ? 'xs' : 0}>
      {found.map(task =>
        isInPopup
          ? taskCard($, s, task, {
              at: 'find-',
              note: task.date === null ? 'Lưu trữ' : dayName(task.date, s.today),
              isPushed: true,
            })
          : foundRow($, s, task),
      )}
      {isAsking(search) && found.length === 0 && (
        <Box {...(isInPopup ? {} : { paddingX: 1.4 })}>
          <Text color={COLOR.soft}>Không có việc nào khớp.</Text>
        </Box>
      )}
    </Box>,
  ]
}

/** Thanh phải rộng 36 cột, trừ vạch; đặt sẵn để tên dài tự cắt. */
const FOUND_WIDTH = 35.8

/** Một kết quả ở thanh phải: hàng cao 70 px, ngăn nhau bằng vạch. */
function foundRow($: $, s: Scene, task: Task): RenderElement {
  const { Box, Button, Text } = s.kit
  const channel = channelOf(s.d, task.channelId)

  return (
    <Box key={`find-card-${task.id}`} flexDirection="column" width="100%">
      <Button
        key={`find-open-${task.id}`}
        label={`Chi tiết: ${task.title}`}
        plain
        onPress={() => void openPopup($, { kind: 'task', id: task.id })}
      >
        <Box
          key={`find-open-${task.id}-box`}
          hover={{ backgroundColor: COLOR.selected }}
          flexDirection="column"
          justifyContent="center"
          gap={0.6}
          width={FOUND_WIDTH}
          height={3.4}
          paddingX={1.4}
          overflow="hidden"
        >
          <Text
            weight="medium"
            color={task.isDone ? COLOR.faint : COLOR.ink}
            strikethrough={task.isDone}
            wrap="end"
          >
            {task.title}
          </Text>
          <Box alignItems="center" justifyContent="space-between" gap="sm" width="100%">
            <Box alignItems="center" gap={0.5} flexShrink={1} minWidth={0}>
              {channelMark(s, channel.color, 13)}
              <Text size="caption" weight="medium" color={COLOR.soft} wrap="end">
                {channel.name}
              </Text>
            </Box>
            <Box flexShrink={0}>
              <Text size="caption" weight="medium" color={COLOR.soft}>
                {task.date === null ? 'Lưu trữ' : dayName(task.date, s.today)}
              </Text>
            </Box>
          </Box>
        </Box>
      </Button>
      {rule(s)}
    </Box>
  )
}
