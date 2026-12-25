// Popup nổi trong pane: thêm việc, chi tiết việc, mục tiêu, bản ghi thời gian.

import type { RenderElement } from 'claude-code'

import type { AddTask, Data, Goal, Popup, Rule, Subtask, Task } from '../types'
import { COLOR, CORNER } from './colors'
import {
  DAY,
  MINUTE,
  addDays,
  clockTime,
  dateKey,
  dayName,
  duration,
  hourLabel,
  length,
  mondayOf,
  nextDayStart,
  nextMonthMonday,
  parseHour,
  shortDay,
  shortWeekday,
  shortWeekdayName,
  timeOn,
  toMinutes,
  weekDays,
  weekdayName,
} from './dates'
import { boxLabel, boxOn, goalOn, goalTasks, goalTotals } from './day'
import {
  type $,
  change,
  closePopup,
  leavePopup,
  closeField,
  draft,
  dropDraft,
  editField,
  fieldOf,
  flush,
  focusOn,
  load,
  patchPopup,
  pushPopup,
  say,
  show,
  tweak,
  typed,
} from './io'
import {
  MAX_SUBTASKS,
  actualMs,
  addGoal,
  addLog,
  addSubtask,
  addTask,
  autoGoalChannel,
  autoPick,
  bucketTitle,
  channelOf,
  cleanTitle,
  closeRun,
  dueText,
  duplicateTask,
  editLog,
  goalWeek,
  isLogSpan,
  linkGoal,
  manualEnd,
  moveSubtask,
  parseTitle,
  patchGoal,
  patchSubtask,
  planGoal,
  priorityOf,
  putTask,
  removeBox,
  removeGoal,
  removeLog,
  removeSubtask,
  restoreTask,
  setChannel,
  setDone,
  setDue,
  setNote,
  setPlan,
  setPriority,
  setSubtaskDone,
  setTitle,
  trashDaysLeft,
  trashTask,
} from './model'
import {
  addButton,
  bar,
  cardBox,
  channelMenu,
  chipFace,
  closeButton,
  dropdown,
  goalCheck,
  goalColor,
  goalMenu,
  goalPlace,
  hourMenu,
  iconButton,
  isNarrow,
  labelled,
  menuBox,
  menuItem,
  menuRule,
  monthPicker,
  overline,
  picture,
  placeLabel,
  placeMenu,
  planMenu,
  priorityFace,
  priorityMenu,
  rule,
  stackUp,
  startTask,
  symbol,
  taskCard,
  textButton,
  textField,
  textPress,
  type Child,
  type Scene,
} from './parts'
import { dialog } from './dialogs'
import { checkCircle } from './pictures'
import { defaultRule, nthName, ruleLabel, seriesOf, setRepeat, stopRepeat, updateRepeat } from './repeat'

const NARROW = 46
const WIDE = 88
/** Popup chỉ có vài dòng: sự kiện, bảng phím tắt, lịch chạy. */
const BRIEF = 62
/** Từ bề rộng này thì nút ở đầu popup có chữ, hẹp hơn thì chỉ còn biểu tượng. */
const HAS_WORDS_AT = 72
/** Chỗ của vòng tròn trước tên: mọi thứ bên dưới thẳng hàng với tên. */
const INDENT = 4.6
/** Phần nằm thẳng hàng với tên việc. */
const indented = (s: Scene, children: Child[], gap = 0.8): RenderElement => {
  const { Box } = s.kit

  return (
    <Box flexDirection="column" gap={gap} width="100%" paddingLeft={INDENT}>
      {children}
    </Box>
  )
}

/** Giá trị trơn trong một nút: "Hôm nay", "0:30". */
const value = (s: Scene, text: string, color: string = COLOR.ink): RenderElement => {
  const { Text } = s.kit

  return (
    <Text weight="medium" color={color} tabular wrap="end">
      {text}
    </Text>
  )
}

// ---- Thêm việc -------------------------------------------------------------

async function saveTask($: $, s: Scene, popup: AddTask): Promise<void> {
  const { title, planMinutes } = parseTitle(typed.text)

  if (title === '') {
    return
  }

  const plan = popup.planMinutes ?? planMinutes
  typed.text = ''
  await change($, (d, now) =>
    addTask(
      d,
      now,
      {
        title,
        ...(plan === undefined ? {} : { planMinutes: plan }),
        ...(popup.channelId === undefined ? {} : { channelId: popup.channelId }),
        ...(popup.goalId === undefined ? {} : { goalId: popup.goalId }),
        ...(popup.priority === undefined ? {} : { priority: popup.priority }),
        ...(popup.isTop === undefined ? {} : { isTop: popup.isTop }),
      },
      popup.place,
      popup.at,
    ),
  )

  await closePopup($)
}

function addTaskPopup($: $, s: Scene, popup: AddTask, width: number): RenderElement {
  const { Box } = s.kit
  const auto = popup.auto ?? autoPick(s.d, parseTitle(popup.text ?? '').title)
  const patch = (change: Partial<AddTask>): unknown =>
    patchPopup($, p => (p.kind === 'add-task' ? { ...p, ...change } : p))
  const channel = channelOf(s.d, popup.channelId ?? auto.channelId)
  const plan = popup.planMinutes ?? auto.planMinutes
  const isTop = popup.isTop ?? s.d.defaults.isTop
  const goal = s.d.goals.find(g => g.id === popup.goalId)
  const priority = priorityOf({ priority: popup.priority } as Task)
  const place =
    'date' in popup.place
      ? placeLabel({ date: popup.place.date } as Task, s.today)
      : bucketTitle(popup.place.bucket)

  return cardBox(s, width, [
    textField($, s, {
      key: 'add-title',
      autoFocus: true,
      placeholder: 'Tên việc...',
      value: popup.text ?? '',
      room: width - 6,
      onInput: value => {
        typed.text = value
        const next = autoPick(s.d, parseTitle(value).title)

        if (next.channelId !== auto.channelId || next.planMinutes !== auto.planMinutes) {
          void patchPopup($, p => (p.kind === 'add-task' ? { ...p, auto: next } : p), true)
        }
      },
      onSubmit: value => {
        typed.text = value
        void saveTask($, s, popup)
      },
    }),
    <Box
      alignItems="center"
      justifyContent="flex-end"
      flexWrap="wrap"
      gap={0.6}
      paddingTop={1.4}
    >
      <Box alignItems="center" flexWrap="wrap">
        {dropdown(
          $,
          s,
          'add-date',
          'Ngày',
          chipFace(
            s,
            'calendar',
            popup.at === undefined ? place : `${place} ${hourLabel(popup.at)}`,
            COLOR.ink,
          ),
          () =>
            placeMenu($, s, 'add-date', popup.place, picked =>
              // Đổi ngày thì giữ giờ đã bấm trên lịch; vào Lưu trữ thì không còn giờ.
              patchPopup($, p => {
                if (p.kind !== 'add-task') {
                  return p
                }

                const { at, ...rest } = p

                return 'date' in picked && at !== undefined
                  ? { ...rest, place: picked, at }
                  : { ...rest, place: picked }
              }),
            ),
        )}
        {dropdown(
          $,
          s,
          'add-plan',
          'Kế hoạch',
          chipFace(s, 'clock', length(plan), popup.planMinutes === undefined ? COLOR.soft : COLOR.ink),
          () => planMenu(s, 'add-plan', plan, planMinutes => patch({ planMinutes })),
          width < 70,
        )}
        {dropdown(
          $,
          s,
          'add-channel',
          'Channel',
          chipFace(
            s,
            'hash',
            channel.name,
            channel.color,
            popup.channelId === undefined ? COLOR.soft : COLOR.ink,
          ),
          () =>
            channelMenu($, s, 'add-channel', popup.channelId ?? auto.channelId, channelId =>
              patch({ channelId }),
            ),
          true,
        )}
        {dropdown(
          $,
          s,
          'add-goal',
          'Mục tiêu',
          chipFace(s, 'target', goal?.title ?? '', goal === undefined ? COLOR.faint : goalColor(goal)),
          () =>
            goalMenu(s, 'add-goal', popup.goalId, id =>
              patchPopup($, p => {
                if (p.kind !== 'add-task') {
                  return p
                }

                const { goalId: _goalId, ...rest } = p

                return id === null ? rest : { ...rest, goalId: id }
              }),
            ),
          true,
        )}
        {dropdown(
          $,
          s,
          'add-priority',
          'Ưu tiên',
          priorityFace(s, priority, priority.id !== 'medium'),
          () => priorityMenu(s, 'add-priority', priority.id, picked => patch({ priority: picked })),
          true,
        )}
        {dropdown(
          $,
          s,
          'add-order',
          'Vị trí',
          chipFace(
            s,
            'sort',
            isTop ? 'Đầu' : '',
            isTop ? COLOR.ink : COLOR.faint,
          ),
          () =>
            menuBox(
              s,
              [
                menuItem(s, 'add-order-top', 'Đầu danh sách', () => patch({ isTop: true }), {
                  isOn: isTop,
                }),
                menuItem(s, 'add-order-end', 'Cuối danh sách', () => patch({ isTop: false }), {
                  isOn: !isTop,
                }),
              ],
              22,
            ),
          true,
        )}
      </Box>
    </Box>,
  ])
}

// ---- Thêm mục tiêu ---------------------------------------------------------

type AddGoal = Extract<Popup, { kind: 'add-goal' }>

async function saveGoal($: $, popup: AddGoal, title: string): Promise<void> {
  if (cleanTitle(title) === '') {
    return
  }

  typed.text = ''
  await change($, (d, now) => addGoal(d, now, title, popup.week, popup.channelId))
  await closePopup($)
}

const weekChoices = (today: string): { title: string; week: string }[] => [
  { title: 'Tuần này', week: mondayOf(today) },
  { title: 'Tuần sau', week: addDays(mondayOf(today), 7) },
  { title: 'Tháng sau', week: nextMonthMonday(today) },
]

const weekTitle = (week: string, today: string): string =>
  weekChoices(today).find(w => w.week === week)?.title ?? `Tuần ${shortDay(week)}`

const weekMenu = (
  s: Scene,
  key: string,
  current: string,
  onPick: (week: string) => unknown,
): RenderElement =>
  menuBox(
    s,
    weekChoices(s.today).map(w =>
      menuItem(s, `${key}-${w.week}-${w.title}`, w.title, () => onPick(w.week), {
        isOn: w.week === current,
        detail: shortDay(w.week),
      }),
    ),
    26,
    'Bắt đầu từ:',
  )

function addGoalPopup($: $, s: Scene, popup: AddGoal, width: number): RenderElement {
  const { Box } = s.kit
  const channelId = popup.channelId ?? autoGoalChannel(s.d, '')
  const channel = channelOf(s.d, channelId)

  return cardBox(s, width, [
    textField($, s, {
      key: 'add-title',
      autoFocus: true,
      placeholder: 'Bạn muốn đạt được gì?',
      value: popup.text ?? '',
      room: width - 6,
      onInput: value => {
        typed.text = value
      },
      onSubmit: value => void saveGoal($, popup, value),
    }),
    <Box alignItems="center" justifyContent="flex-end" flexWrap="wrap" paddingTop={1.4}>
      <Box alignItems="center">
        {dropdown(
          $,
          s,
          'add-week',
          'Bắt đầu',
          chipFace(s, 'calendar', weekTitle(popup.week, s.today), COLOR.ink),
          () =>
            weekMenu(s, 'add-week', popup.week, week =>
              patchPopup($, p => (p.kind === 'add-goal' ? { ...p, week } : p)),
            ),
          true,
        )}
        {dropdown(
          $,
          s,
          'add-channel',
          'Channel',
          chipFace(s, 'hash', channel.name, channel.color, COLOR.ink),
          () =>
            channelMenu($, s, 'add-channel', channelId, picked =>
              patchPopup($, p => (p.kind === 'add-goal' ? { ...p, channelId: picked } : p)),
            ),
          true,
        )}
      </Box>
    </Box>,
  ])
}

// ---- Chi tiết việc ---------------------------------------------------------

/** Bỏ việc: câu báo và popup đóng theo. */
export async function dropTask($: $, task: Task, isSkip: boolean): Promise<void> {
  await flush()
  await closePopup($)
  await change($, (d, now) => trashTask(d, now, task.id), {
    say: isSkip ? 'Đã bỏ lần này' : 'Đã chuyển vào thùng rác',
  })
}

/** Hàng trên của Chi tiết việc: channel bên trái, thuộc tính bên phải. */
function taskHeader($: $, s: Scene, task: Task, width: number): RenderElement {
  const { Box, Button } = s.kit
  const { d, today } = s
  const hasWords = width >= HAS_WORDS_AT
  const pick = (fn: (d: Data, now: number) => Data, note?: string): unknown =>
    show($, { menu: null, month: null }).then(() =>
      change($, fn, note === undefined ? {} : { say: note }),
    )
  const channel = channelOf(d, task.channelId)
  const priority = priorityOf(task)
  const box = task.date === null ? undefined : boxOn(task, task.date)
  const when = `${placeLabel(task, today)}${box === undefined || !hasWords ? '' : ` ${clockTime(box.from)}`}`

  return (
    <Box alignItems="flex-end" justifyContent="space-between" width="100%">
      {dropdown(
        $,
        s,
        'task-channel',
        'Channel',
        labelled(s, 'Channel', chipFace(s, 'hash', channel.name, channel.color)),
        () =>
          channelMenu($, s, 'task-channel', task.channelId, id =>
            pick(before => setChannel(before, task.id, id)),
          ),
        false,
        'tall',
      )}
      <Box alignItems="flex-end" gap={hasWords ? 0.8 : 0} flexShrink={0}>
        {dropdown(
          $,
          s,
          'task-priority',
          'Ưu tiên',
          priorityFace(s, priority, hasWords),
          () =>
            priorityMenu(s, 'task-priority', priority.id, picked =>
              pick(before => setPriority(before, task.id, picked)),
            ),
        )}
        {task.isDone ? (
          <Box paddingX={1} paddingY={0.4}>
            {labelled(s, 'Ngày', value(s, when))}
          </Box>
        ) : (
          dropdown(
            $,
            s,
            'task-date',
            'Ngày',
            labelled(s, task.date === null ? 'Lưu trữ' : 'Ngày', value(s, task.date === null ? bucketTitle(task.bucket) : when)),
            () =>
              placeMenu(
                $,
                s,
                'task-date',
                task.date === null ? { bucket: task.bucket ?? 'draft' } : { date: task.date },
                place =>
                  pick(
                    (before, now) => putTask(before, now, task.id, place),
                    'date' in place
                      ? `Đã chuyển sang ${placeLabel({ date: place.date } as Task, today)}`
                      : `Đã chuyển vào Lưu trữ · ${bucketTitle(place.bucket)}`,
                  ),
                task.series === undefined,
              ),
            true,
            'tall',
          )
        )}
        {dropdown(
          $,
          s,
          'task-due',
          'Hạn chót',
          chipFace(
            s,
            'due',
            !hasWords ? '' : task.due === undefined ? 'Hạn chót' : `Hạn ${dueText(task.due)}`,
            task.due === undefined ? COLOR.faint : COLOR.soft,
            task.due === undefined ? COLOR.faint : COLOR.ink,
          ),
          () => dueMenu($, s, task),
          true,
        )}
        <Button
          key="sub-add"
          label="Thêm subtask"
          plain
          onPress={() => void show($, { menu: 'sub-new', month: null }).then(() => focusOn($, subtaskKey(task)))}
        >
          <Box
            key="sub-add-box"
            height={1.5}
            padding={0}
            paddingX={0.9}
            alignItems="center"
            hover={{ backgroundColor: COLOR.rail }}
          >
            {chipFace(s, 'plus', hasWords ? 'Subtask' : '', COLOR.faint, COLOR.faint)}
          </Box>
        </Button>
        {taskMore($, s, task, pick)}
        <Box paddingBottom={0.2}>{closeButton($, s)}</Box>
      </Box>
    </Box>
  )
}

type Pick = (fn: (d: Data, now: number) => Data, note?: string) => unknown

/** Menu ⋯: mục tiêu, lặp lại, và các thao tác ít dùng. */
function taskMore($: $, s: Scene, task: Task, pick: Pick): RenderElement {
  const { today } = s
  const series = seriesOf(s.d, task)
  const isRepeating = task.series !== undefined && series?.isStopped !== true

  return dropdown(
    $,
    s,
    'task-more',
    'Thêm thao tác',
    symbol(s, 'more'),
    () =>
      menuBox(
        s,
        [
          menuItem(
            s,
            'task-goal-pick',
            task.goalId === undefined ? 'Đặt mục tiêu…' : 'Đổi mục tiêu…',
            () => show($, { menu: 'task-goal' }),
            { mark: symbol(s, 'target', COLOR.faint) },
          ),
          !task.isDone &&
            menuItem(
              s,
              'task-repeat',
              isRepeating ? 'Đổi quy tắc lặp…' : 'Lặp lại…',
              () =>
                show($, {
                  menu: null,
                  repeat: {
                    taskId: task.id,
                    rule: series?.rule ?? defaultRule('weekly', task.date ?? today),
                    ...(series?.at === undefined ? {} : { at: series.at }),
                  },
                }),
              { mark: symbol(s, 'repeat', COLOR.faint) },
            ),
          isRepeating &&
            menuItem(
              s,
              'task-series-update',
              'Cập nhật mọi lần chưa xong theo việc này',
              () =>
                pick(
                  (before, now) => updateRepeat(before, now, task.id),
                  'Đã cập nhật các lần chưa xong',
                ),
              { mark: symbol(s, 'refresh', COLOR.faint) },
            ),
          isRepeating &&
            menuItem(
              s,
              'task-series-stop',
              'Dừng lặp',
              () =>
                pick(
                  (before, now) => stopRepeat(before, now, task.series?.id ?? ''),
                  'Đã dừng lặp',
                ),
              { mark: symbol(s, 'close', COLOR.faint) },
            ),
          menuItem(
            s,
            'task-duplicate',
            'Nhân bản',
            () => pick((before, now) => duplicateTask(before, now, task.id), 'Đã nhân bản'),
            { mark: symbol(s, 'copy', COLOR.faint) },
          ),
          menuItem(
            s,
            'task-logs',
            'Sửa bản ghi thời gian…',
            () => pushPopup($, { kind: 'logs', id: task.id }),
            { mark: symbol(s, 'clock', COLOR.faint) },
          ),
          menuRule(s),
          isRepeating
            ? menuItem(s, 'task-skip', 'Bỏ lần này', () => dropTask($, task, true), {
                mark: symbol(s, 'trash', COLOR.faint),
              })
            : menuItem(s, 'task-trash', 'Chuyển vào thùng rác', () => dropTask($, task, false), {
                mark: symbol(s, 'trash', COLOR.faint),
              }),
        ],
        isRepeating ? 48 : 34,
      ),
    true,
  )
}

function dueMenu($: $, s: Scene, task: Task): RenderElement {
  const { Box, Text } = s.kit
  const { due } = task
  const isTall = isNarrow(s)
  const set = (next: Task['due'] | null, isMenuKept = false): unknown =>
    change($, d => setDue(d, task.id, next ?? null)).then(() =>
      isMenuKept ? undefined : show($, { menu: null, month: null }),
    )

  return menuBox(
    s,
    [
      <Box flexDirection={isTall ? 'column' : 'row'} width="100%">
        <Box width={isTall ? '100%' : 34} flexShrink={0}>
          {monthPicker($, s, 'due', due?.date, date =>
            set({ ...(due?.minutes === undefined ? {} : { minutes: due.minutes }), date }, true),
          )}
        </Box>
        {due !== undefined && (
          <Box flexDirection="column" flexGrow={1}>
            {[undefined, 9 * 60, 12 * 60, 15 * 60, 17 * 60, 18 * 60, 21 * 60].map(minutes =>
              menuItem(
                s,
                `due-at-${minutes ?? 'none'}`,
                minutes === undefined ? 'Cả ngày' : hourLabel(minutes),
                () => set({ date: due.date, ...(minutes === undefined ? {} : { minutes }) }),
                { isOn: due.minutes === minutes },
              ),
            )}
            {menuItem(s, 'due-clear', 'Bỏ hạn chót', () => set(null), { isLink: true })}
          </Box>
        )}
      </Box>,
      due !== undefined && task.date !== null && due.date < task.date && (
        <Box paddingX={1.9} paddingTop={0.4}>
          <Text size="caption" weight="medium" color={COLOR.red}>
            Hạn chót trước ngày dự định
          </Text>
        </Box>
      ),
    ],
    due === undefined || isTall ? 34 : 56,
    'Hạn chót:',
  )
}

/** Tên là chữ trơn; bấm vào mới thành ô nhập, tự lưu. Để trống thì giữ tên cũ. */
function titleField(
  $: $,
  s: Scene,
  id: string,
  title: string,
  isDone: boolean,
  save: (d: Data, text: string) => Data,
  isSmall = false,
): RenderElement {
  const { Text } = s.kit

  if (s.v.menu !== `edit-${id}`) {
    return textPress(
      s,
      `${id}-show`,
      `Đổi tên: ${title}`,
      () => editField($, id),
      <Text
        weight="medium"
        {...(isSmall ? {} : { size: 'title' as const })}
        color={isDone ? COLOR.faint : COLOR.ink}
        strikethrough={isDone}
      >
        {title}
      </Text>,
    )
  }

  const field = fieldOf(id, title)
  const write = (text: string): Promise<unknown> => change($, d => save(d, text))

  const room = Math.max(16, Math.min(WIDE, s.columns - 4) - (isSmall ? 28 : 44))

  return textField($, s, {
    key: field.key,
    autoFocus: true,
    value: field.value,
    room,
    onInput: text => draft($, id, text, cleanTitle, write),
    onSubmit: text => {
      if (cleanTitle(text) === '') {
        dropDraft(id)
      } else {
        draft($, id, text, cleanTitle, write)
      }

      void closeField($, id)
    },
  })
}

/** Ghi chú cũng vậy: đọc là chữ trơn, bấm vào thì sửa. */
function noteField(
  $: $,
  s: Scene,
  id: string,
  note: string,
  save: (d: Data, text: string) => Data,
): RenderElement {
  const { Text } = s.kit

  if (s.v.menu !== `edit-${id}`) {
    return textPress(
      s,
      `${id}-show`,
      'Sửa ghi chú',
      () => editField($, id),
      note.trim() === ''
        ? [
            <Text weight="medium" color={COLOR.faint}>
              Ghi chú...
            </Text>,
          ]
        : note
            .split('\n')
            .map(line => <Text color={COLOR.ink}>{line === '' ? ' ' : line}</Text>),
      { minHeight: note === '' ? 1 : 3, isWide: true },
    )
  }

  const field = fieldOf(id, note)
  const write = (text: string): Promise<unknown> => change($, d => save(d, text))
  // Ghi chú trống vẫn là ghi chú hợp lệ, nên nháp trống phải được ghi.
  const keep = (text: string): string => (text.trim() === '' ? ' ' : text)

  // Không có nút: Enter là xong, Shift+Enter xuống dòng, bấm ra ngoài thì chữ đã tự lưu.
  const room = Math.max(20, Math.min(WIDE, s.columns - 4) - 14)

  return textField($, s, {
    key: field.key,
    autoFocus: true,
    value: field.value,
    lines: 5,
    room,
    placeholder: 'Ghi chú...',
    onInput: text => draft($, id, text, keep, write),
    onSubmit: text => {
      draft($, id, text, keep, write)
      void closeField($, id)
    },
  })
}

function subtaskRow($: $, s: Scene, task: Task, subtask: Subtask, index: number): RenderElement {
  const { Box, Button, Text } = s.kit
  const { d, now } = s
  const id = `sub-${subtask.id}`
  const actual = toMinutes(actualMs(d, task.id, now, subtask.id))
  const isRunning = d.running?.subtaskId === subtask.id
  const plan = subtask.planMinutes
  const time = [actual > 0 || isRunning ? length(actual) : '', plan === undefined ? '' : length(plan)]
    .filter(Boolean)
    .join(' / ')
  const count = task.subtasks?.length ?? 0
  const edit = (fn: (d: Data, now: number) => Data): unknown =>
    show($, { menu: null }).then(() => change($, fn))

  return (
    <Box key={`${id}-row`} alignItems="center" justifyContent="space-between" gap={1} width="100%">
      <Box alignItems="center" gap={1} flexGrow={1} flexShrink={1} minWidth={0}>
        <Button
          key={`${id}-check`}
          label={`${subtask.isDone ? 'Bỏ xong' : 'Xong'}: ${subtask.title}`}
          plain
          onPress={() =>
            void change($, (before, at) =>
              setSubtaskDone(before, at, task.id, subtask.id, !subtask.isDone),
            )
          }
        >
          {picture(s, checkCircle(subtask.isDone), 'Subtask', subtask.isDone ? '✓' : '○')}
        </Button>
        {titleField(
          $,
          s,
          id,
          subtask.title,
          subtask.isDone,
          (before, text) =>
            cleanTitle(text) === ''
              ? before
              : patchSubtask(before, task.id, subtask.id, x => ({ ...x, title: cleanTitle(text) })),
          true,
        )}
      </Box>
      <Box alignItems="center" flexShrink={0} gap={0.4}>
        {time !== '' && (
          <Text size="caption" color={COLOR.soft} tabular>
            {time}
          </Text>
        )}
        {!task.isDone && !subtask.isDone && task.date !== null && !isRunning && (
          <Button
            key={`${id}-start`}
            label={`Bắt đầu: ${subtask.title}`}
            plain
            onPress={() => void startTask($, task.id, subtask.id)}
          >
            {symbol(s, 'play', COLOR.faint, 13)}
          </Button>
        )}
        {dropdown(
          $,
          s,
          `${id}-more`,
          `Thao tác: ${subtask.title}`,
          symbol(s, 'more', COLOR.faint, 16),
          () =>
            menuBox(
              s,
              [
                <Box flexWrap="wrap" width="100%">
                  {[0, 5, 15, 30, 45, 60, 90, 120].map(minutes => (
                    <Box key={`${id}-plan-${minutes}-at`} width="25%">
                      {menuItem(
                        s,
                        `${id}-plan-${minutes}`,
                        minutes === 0 ? 'Bỏ' : length(minutes),
                        () =>
                          edit(before =>
                            patchSubtask(before, task.id, subtask.id, x => {
                              const { planMinutes: _plan, ...rest } = x

                              return minutes === 0 ? rest : { ...rest, planMinutes: minutes }
                            }),
                          ),
                      )}
                    </Box>
                  ))}
                </Box>,
                menuRule(s),
                index > 0 &&
                  menuItem(
                    s,
                    `${id}-up`,
                    'Lên trên',
                    () => edit(before => moveSubtask(before, task.id, subtask.id, -1)),
                    { mark: symbol(s, 'up', COLOR.faint) },
                  ),
                index < count - 1 &&
                  menuItem(
                    s,
                    `${id}-down`,
                    'Xuống dưới',
                    () => edit(before => moveSubtask(before, task.id, subtask.id, 1)),
                    { mark: symbol(s, 'down', COLOR.faint) },
                  ),
                menuItem(
                  s,
                  `${id}-delete`,
                  'Xoá subtask',
                  () => edit((before, at) => removeSubtask(before, at, task.id, subtask.id)),
                  { mark: symbol(s, 'trash', COLOR.faint) },
                ),
              ],
              36,
              'Kế hoạch:',
            ),
          true,
        )}
      </Box>
    </Box>
  )
}

/** Key của ô thêm subtask: đổi sau mỗi lần thêm, để ô trống lại. */
export const subtaskKey = (task: Task): string => `sub-new-${task.subtasks?.length ?? 0}`

/**
 * Subtask của việc. Ô thêm chỉ hiện khi bấm + Subtask: Enter thì thêm tiếp, Enter khi
 * trống thì đóng.
 */
export function subtaskList($: $, s: Scene, task: Task): RenderElement | null {
  const { Box } = s.kit
  const list = task.subtasks ?? []
  const isAdding = s.v.menu === 'sub-new' && list.length < MAX_SUBTASKS

  return list.length === 0 && !isAdding ? null : (
    <Box flexDirection="column" gap={0.6} width="100%">
      {stackUp(
        s,
        list.map((subtask, i) => subtaskRow($, s, task, subtask, i)),
        0.4,
      )}
      {isAdding && (
        <Box alignItems="center" gap={1} width="100%">
          {picture(s, checkCircle(false), 'Subtask mới', '○')}
          {textField($, s, {
            key: subtaskKey(task),
            autoFocus: true,
            placeholder: 'Tên subtask',
            value: '',
            room: Math.max(20, Math.min(WIDE, s.columns - 4) - 18),
            onSubmit: text =>
              void (cleanTitle(text) === ''
                ? show($, { menu: null })
                : change($, d => addSubtask(d, task.id, text)).then(d => {
                    const next = d.tasks.find(t => t.id === task.id)

                    return next === undefined ? undefined : focusOn($, subtaskKey(next))
                  })),
          })}
        </Box>
      )}
    </Box>
  )
}

export function taskNote($: $, s: Scene, task: Task): RenderElement {
  return noteField($, s, `note-${task.id}`, task.note ?? '', (d, text) => setNote(d, task.id, text))
}

// ---- Quy tắc lặp ----

const RULE_KINDS: { kind: Rule['kind']; title: string }[] = [
  { kind: 'daily', title: 'Ngày' },
  { kind: 'workdays', title: 'Ngày làm việc' },
  { kind: 'weekly', title: 'Tuần' },
  { kind: 'monthly', title: 'Ngày trong tháng' },
  { kind: 'nth', title: 'Thứ trong tháng' },
  { kind: 'yearly', title: 'Năm' },
]

function repeatForm($: $, s: Scene, task: Task): RenderElement | null {
  const { Box, Text } = s.kit
  const { repeat } = s.v

  if (repeat === null || repeat.taskId !== task.id) {
    return null
  }

  const { rule } = repeat
  const date = task.date ?? s.today
  const set = (next: Rule): unknown => show($, { repeat: { ...repeat, rule: next } })
  const every = 'every' in rule ? rule.every : undefined

  return (
    <Box
      flexDirection="column"
      gap={1}
      padding={0}
      paddingX={1.4}
      paddingY={1.2}
      width="100%"
      borderStyle={CORNER}
      borderColor={COLOR.rail}
      backgroundColor={COLOR.rail}
    >
      <Text weight="semibold" color={COLOR.ink}>
        {ruleLabel(rule, repeat.at)}
      </Text>
      <Box flexWrap="wrap" gap={0.6}>
        {RULE_KINDS.map(k =>
          textButton(s, `rule-${k.kind}`, k.title, () => set(defaultRule(k.kind, date)), {
            isOn: rule.kind === k.kind,
          }),
        )}
      </Box>
      {every !== undefined && 'every' in rule && (
        <Box alignItems="center" gap={0.6}>
          <Text color={COLOR.soft}>Mỗi</Text>
          {iconButton(s, 'rule-less', 'Thưa bớt', 'left', () =>
            set({ ...rule, every: Math.max(1, every - 1) }),
          )}
          <Text color={COLOR.ink} tabular>
            {String(every)}
          </Text>
          {iconButton(s, 'rule-more', 'Thưa hơn', 'right', () =>
            set({ ...rule, every: Math.min(12, every + 1) }),
          )}
        </Box>
      )}
      {rule.kind === 'weekly' && (
        <Box flexWrap="wrap" gap={0.6}>
          {[1, 2, 3, 4, 5, 6, 0].map(day =>
            textButton(
              s,
              `rule-day-${day}`,
              shortWeekdayName(day),
              () => {
                const days = rule.days.includes(day)
                  ? rule.days.filter(other => other !== day)
                  : [...rule.days, day]

                // Luôn còn ít nhất một thứ.
                return days.length === 0 ? undefined : set({ ...rule, days })
              },
              { isOn: rule.days.includes(day) },
            ),
          )}
        </Box>
      )}
      {rule.kind === 'nth' && (
        <Box flexWrap="wrap" gap={0.6}>
          {[1, 2, 3, 4, 5].map(nth =>
            textButton(s, `rule-nth-${nth}`, nthName(nth), () => set({ ...rule, nth }), {
              isOn: rule.nth === nth,
            }),
          )}
        </Box>
      )}
      {rule.kind === 'nth' && (
        <Box flexWrap="wrap" gap={0.6}>
          {[1, 2, 3, 4, 5, 6, 0].map(day =>
            textButton(
              s,
              `rule-weekday-${day}`,
              weekdayName(day),
              () => set({ ...rule, weekday: day }),
              { isOn: rule.weekday === day },
            ),
          )}
        </Box>
      )}
      {rule.kind === 'monthly' && (
        <Box alignItems="center" gap={0.6}>
          <Text color={COLOR.soft}>Ngày</Text>
          {iconButton(s, 'rule-date-less', 'Ngày trước', 'left', () =>
            set({ ...rule, day: Math.max(1, rule.day - 1) }),
          )}
          <Text color={COLOR.ink} tabular>
            {String(rule.day)}
          </Text>
          {iconButton(s, 'rule-date-more', 'Ngày sau', 'right', () =>
            set({ ...rule, day: Math.min(31, rule.day + 1) }),
          )}
        </Box>
      )}
      <Box alignItems="center" justifyContent="space-between">
        {dropdown(
          $,
          s,
          'rule-at',
          'Vào lúc',
          chipFace(
            s,
            'clock',
            repeat.at === undefined ? 'Vào lúc' : `Vào lúc ${hourLabel(repeat.at)}`,
            repeat.at === undefined ? COLOR.soft : COLOR.ink,
          ),
          () =>
            hourMenu(s, 'rule-at', repeat.at, minutes =>
              show($, {
                menu: null,
                // Bấm lại giờ đang chọn thì bỏ giờ.
                repeat:
                  minutes === repeat.at
                    ? { taskId: repeat.taskId, rule }
                    : { ...repeat, at: minutes },
              }),
            ),
        )}
        <Box gap={0.6}>
          {textButton(s, 'rule-cancel', 'Huỷ', () => show($, { repeat: null }))}
          {textButton(
            s,
            'rule-save',
            'Lưu',
            async () => {
              await show($, { repeat: null, menu: null })
              await change($, (d, now) => setRepeat(d, now, task.id, rule, repeat.at), {
                say: 'Đã đặt lặp lại',
              })
            },
            { isPrimary: true },
          )}
        </Box>
      </Box>
    </Box>
  )
}

// ---- Nhật ký ----

const entryText = (what: string, from?: string, to?: string): string =>
  from === undefined && to === undefined ? what : `${what}: ${from ?? ''} → ${to ?? ''}`

const ACTORS = { user: 'Bạn', agent: 'Claude', system: 'Snow Rise' } as const

/** "vừa xong", "5 phút trước", "3 giờ trước", rồi tới ngày. */
const agoText = (at: number, now: number): string => {
  const minutes = Math.floor((now - at) / MINUTE)

  return minutes < 1
    ? 'vừa xong'
    : minutes < 60
      ? `${minutes} phút trước`
      : minutes < DAY
        ? `${Math.floor(minutes / 60)} giờ trước`
        : `${shortDay(dateKey(at))} ${clockTime(at)}`
}

const HISTORY_SHOWN = 4

/** Các thay đổi của việc, mới nhất ở trên; dài thì bấm để xem hết. */
function historyList($: $, s: Scene, task: Task): RenderElement {
  const { Box, Text } = s.kit
  const all = [...(task.history ?? [])].reverse()
  const isLong = s.v.menu === 'task-history'
  const shown = all.slice(0, isLong ? 40 : HISTORY_SHOWN)

  return (
    <Box flexDirection="column" gap={0.9} width="100%">
      {shown.map(entry => (
        <Box alignItems="center" width="100%">
          <Box width={INDENT} flexShrink={0} paddingLeft={0.9}>
            <Text size="caption" color={COLOR.ring}>
              ●
            </Text>
          </Box>
          <Text size="caption" weight="medium" color={COLOR.soft} wrap="end">
            {`${ACTORS[entry.by]} ${
              entry.what === 'Tạo việc'
                ? 'đã tạo việc này'
                : `· ${entryText(entry.what, entry.from, entry.to)}`
            } · ${agoText(entry.at, s.now)}`}
          </Text>
        </Box>
      ))}
      {all.length > HISTORY_SHOWN && (
        <Box paddingLeft={INDENT}>
          {textPress(
            s,
            'task-history',
            isLong ? 'Thu gọn' : `Xem ${all.length - HISTORY_SHOWN} thay đổi cũ hơn`,
            () => show($, { menu: isLong ? null : 'task-history' }),
            <Text size="caption" color={COLOR.faint}>
              {isLong ? 'Thu gọn' : `Xem ${all.length - HISTORY_SHOWN} thay đổi cũ hơn`}
            </Text>,
          )}
        </Box>
      )}
    </Box>
  )
}

function trashedTask($: $, s: Scene, task: Task, at: number, width: number): RenderElement {
  const { Box, Text } = s.kit

  return cardBox(s, width, [
    <Box justifyContent="space-between" alignItems="center">
      <Text color={COLOR.soft}>
        {`Trong thùng rác · còn ${trashDaysLeft(at, s.now)} ngày`}
      </Text>
      <Box gap={0.6} alignItems="center">
        {textButton(
          s,
          'task-restore',
          'Khôi phục',
          async () => {
            await closePopup($)
            await change($, d => restoreTask(d, task.id))
          },
          { isPrimary: true },
        )}
        {closeButton($, s)}
      </Box>
    </Box>,
    <Box paddingY={1}>
      <Text size="title" weight="medium" color={COLOR.ink}>
        {task.title}
      </Text>
    </Box>,
    task.note !== undefined && <Text color={COLOR.soft}>{task.note}</Text>,
    historyList($, s, task),
  ])
}

function taskPopup($: $, s: Scene, id: string, width: number): RenderElement | null {
  const { Box, Button } = s.kit
  const { d, now } = s
  const task = d.tasks.find(t => t.id === id)

  if (task === undefined) {
    const item = d.trash.find(t => t.task.id === id)

    return item === undefined ? null : trashedTask($, s, item.task, item.at, width)
  }

  const isRunning = d.running?.taskId === task.id
  const actual = toMinutes(actualMs(d, task.id, now))
  const list = subtaskList($, s, task)
  const hasWords = width >= HAS_WORDS_AT

  return cardBox(
    s,
    width,
    [
      stackUp(
        s,
        [
          <Box paddingBottom={width < HAS_WORDS_AT ? 1.6 : 3} width="100%">
            {taskHeader($, s, task, width)}
          </Box>,
          <Box alignItems="center" gap={1.2} width="100%">
            <Box width={INDENT - 1.2} flexShrink={0}>
              <Button
                key={`task-check-${task.id}`}
                label={`${task.isDone ? 'Bỏ xong' : 'Xong'}: ${task.title}`}
                plain
                onPress={() =>
                  void flush().then(() =>
                    change($, (before, at) => setDone(before, at, task.id, !task.isDone)),
                  )
                }
              >
                {picture(s, checkCircle(task.isDone, 22), 'Đánh dấu xong', task.isDone ? '✓' : '○')}
              </Button>
            </Box>
            <Box flexGrow={1} flexShrink={1} minWidth={0}>
              {titleField($, s, `title-${task.id}`, task.title, task.isDone, (before, text) =>
                setTitle(before, task.id, text),
              )}
            </Box>
            {!task.isDone && task.date !== null && startButton($, s, task, isRunning, hasWords)}
            {task.date !== null && (
              <Box paddingX={0.8} flexShrink={0}>
                {labelled(
                  s,
                  'Thực tế',
                  value(
                    s,
                    actual === 0 && !isRunning ? '--:--' : duration(actual),
                    isRunning ? COLOR.green : actual === 0 ? COLOR.faint : COLOR.ink,
                  ),
                  true,
                )}
              </Box>
            )}
            {dropdown(
              $,
              s,
              'task-plan',
              'Kế hoạch',
              labelled(s, 'Kế hoạch', value(s, duration(task.planMinutes)), true),
              () =>
                planMenu(s, 'task-plan', task.planMinutes, minutes =>
                  show($, { menu: null }).then(() =>
                    change($, (before, at) => setPlan(before, at, task.id, minutes)),
                  ),
                ),
              true,
              'tall',
            )}
          </Box>,
          taskTags($, s, task, hasWords),
          repeatForm($, s, task),
          list !== null && <Box paddingTop={1}>{indented(s, [list])}</Box>,
          <Box paddingTop={1} paddingBottom={5} width="100%">
            {indented(s, [taskNote($, s, task)])}
          </Box>,
          rule(s),
          <Box paddingTop={1.6} width="100%">
            {historyList($, s, task)}
          </Box>,
        ],
        0,
      ),
    ],
    Math.max(18, Math.min(34, s.rows - 6)),
  )
}

/** Nút viền mảnh, không tô màu: Bắt đầu, hay Dừng khi việc đang chạy. */
function startButton(
  $: $,
  s: Scene,
  task: Task,
  isRunning: boolean,
  hasWords: boolean,
): RenderElement {
  const { Box, Button, Text } = s.kit
  const key = isRunning ? 'task-stop' : 'task-start'
  const label = isRunning ? 'Dừng' : 'Bắt đầu'
  const color = isRunning ? COLOR.green : COLOR.soft

  return (
    <Button
      key={key}
      label={label}
      plain
      onPress={() =>
        void (isRunning ? tweak($, (d, now) => closeRun(d, now)) : startTask($, task.id))
      }
    >
      <Box
        key={`${key}-box`}
        alignItems="center"
        gap={0.7}
        height={1.3}
        padding={0}
        paddingX={1.1}
        borderStyle={CORNER}
        borderColor={isRunning ? COLOR.green : COLOR.strong}
        hover={{ backgroundColor: COLOR.on }}
      >
        {symbol(s, isRunning ? 'pause' : 'play', color, 13)}
        {hasWords && (
          <Text size="caption" weight="semibold" color={color}>
            {label}
          </Text>
        )}
      </Box>
    </Button>
  )
}

/** Mục tiêu, quy tắc lặp và timebox của việc: chữ nhỏ dưới tên, có mới hiện. */
function taskTags($: $, s: Scene, task: Task, hasWords: boolean): RenderElement | null {
  const { Box, Button, Text } = s.kit
  const goal = s.d.goals.find(g => g.id === task.goalId)
  const series = seriesOf(s.d, task)
  const boxes = task.boxes ?? []
  const isPicking = s.v.menu === 'task-goal'
  // Popup hẹp thì đầu popup không đủ chỗ ghi hạn chót.
  const due = hasWords ? undefined : task.due
  const small = (text: string, color: string = COLOR.soft): RenderElement => (
    <Text size="caption" weight="medium" color={color} tabular wrap="end">
      {text}
    </Text>
  )

  if (
    goal === undefined &&
    series === undefined &&
    due === undefined &&
    boxes.length === 0 &&
    !isPicking
  ) {
    return null
  }

  return (
    <Box flexDirection="column" paddingLeft={INDENT} paddingTop={0.6} width="100%">
      <Box flexWrap="wrap" alignItems="center" gap={1.6}>
        {goal !== undefined &&
          textPress(
            s,
            'task-goal-open',
            `Mở mục tiêu: ${goal.title}`,
            () => pushPopup($, { kind: 'goal', id: goal.id }),
            [symbol(s, 'target', goalColor(goal), 14), small(goal.title)],
            { isRow: true, gap: 0.6 },
          )}
        {series !== undefined && (
          <Box alignItems="center" gap={0.6}>
            {symbol(s, 'repeat', COLOR.soft, 14)}
            {small(series.isStopped === true ? 'Đã dừng lặp' : ruleLabel(series.rule, series.at))}
          </Box>
        )}
        {due !== undefined && small(`Hạn ${dueText(due)}`)}
        {boxes.map((box, i) => (
          <Box alignItems="center">
            {symbol(s, 'calendar', COLOR.soft, 14)}
            <Box paddingLeft={0.6}>
              {small(`${dayName(dateKey(box.from), s.today)} ${boxLabel(box)}`)}
            </Box>
            <Button
              key={`task-box-${i}`}
              label={`Bỏ timebox ${boxLabel(box)}`}
              plain
              onPress={() => void change($, before => removeBox(before, task.id, i))}
            >
              <Box paddingX={0.6}>{symbol(s, 'close', COLOR.faint, 12)}</Box>
            </Button>
          </Box>
        ))}
      </Box>
      {isPicking && (
        <Box position="absolute" top={0.4} left={INDENT}>
          {goalMenu(s, 'task-goal', task.goalId, picked =>
            show($, { menu: null }).then(() =>
              change($, before => linkGoal(before, task.id, picked)),
            ),
          )}
        </Box>
      )}
    </Box>
  )
}

// ---- Chi tiết mục tiêu -----------------------------------------------------

function goalPopup($: $, s: Scene, goal: Goal, width: number): RenderElement {
  const { Box, Text } = s.kit
  const { d, today } = s
  const channel = channelOf(d, goal.channelId)
  const pick = (patch: Partial<Goal>): unknown =>
    show($, { menu: null }).then(() => change($, before => patchGoal(before, goal.id, patch)))
  const tasks = goalTasks(d, goal.id, today)
  const totals = goalTotals(d, goal.id, s.now)
  const days = weekDays(mondayOf(today)).map(key => ({ key, minutes: goalOn(d, goal.id, key, s.now) }))
  const most = Math.max(1, ...days.map(day => day.minutes))

  const week = tasks.length > 0 || days.some(day => day.minutes > 0)

  return cardBox(
    s,
    width,
    [
      stackUp(
        s,
        [
          <Box
            alignItems="flex-end"
            justifyContent="space-between"
            width="100%"
            paddingBottom={width < HAS_WORDS_AT ? 1.6 : 3}
          >
            {dropdown(
              $,
              s,
              'goal-channel',
              'Channel',
              labelled(s, 'Channel', chipFace(s, 'hash', channel.name, channel.color)),
              () =>
                channelMenu($, s, 'goal-channel', goal.channelId, channelId => pick({ channelId })),
              false,
              'tall',
            )}
            <Box alignItems="flex-end" gap={0.8} flexShrink={0}>
              {dropdown(
                $,
                s,
                'goal-week',
                'Bắt đầu',
                labelled(s, 'Bắt đầu', value(s, weekTitle(goal.week, today))),
                () => weekMenu(s, 'goal-week', goal.week, picked => pick({ week: picked })),
                true,
                'tall',
              )}
              {!goal.isDone &&
                dropdown(
                  $,
                  s,
                  'goal-plan',
                  'Lên kế hoạch',
                  chipFace(s, 'plan', width < HAS_WORDS_AT ? '' : 'Lên kế hoạch'),
                  () =>
                    menuBox(
                      s,
                      [
                        monthPicker(
                          $,
                          s,
                          'goal-plan',
                          undefined,
                          date =>
                            show($, { menu: null, month: null }).then(() =>
                              change($, (before, now) => planGoal(before, now, goal.id, date), {
                                say: `Đã thêm việc lên kế hoạch vào ${shortDay(date)}`,
                              }),
                            ),
                          today,
                        ),
                      ],
                      34,
                      'Thêm một việc vào ngày:',
                    ),
                  true,
                )}
              {dropdown(
                $,
                s,
                'goal-more',
                'Thêm thao tác',
                symbol(s, 'more'),
                () =>
                  menuBox(
                    s,
                    [
                      menuItem(
                        s,
                        'goal-delete',
                        'Xoá mục tiêu',
                        async () => {
                          await closePopup($)
                          await change($, before => removeGoal(before, goal.id), {
                            say: `Đã xoá mục tiêu: ${goal.title}`,
                          })
                        },
                        { mark: symbol(s, 'trash', COLOR.faint) },
                      ),
                    ],
                    29,
                  ),
                true,
              )}
              <Box paddingBottom={0.2}>{closeButton($, s)}</Box>
            </Box>
          </Box>,
          <Box alignItems="center" gap={1.2} width="100%">
            <Box width={INDENT - 1.2} flexShrink={0}>
              {goalCheck($, s, goal, 'popup-', 22)}
            </Box>
            <Box flexGrow={1} flexShrink={1} minWidth={0}>
              {titleField($, s, `goal-title-${goal.id}`, goal.title, goal.isDone, (before, text) =>
                cleanTitle(text) === ''
                  ? before
                  : patchGoal(before, goal.id, { title: cleanTitle(text) }),
              )}
            </Box>
            <Box paddingX={0.8} flexShrink={0}>
              {labelled(
                s,
                'Thực tế',
                value(
                  s,
                  totals.actualMinutes === 0 ? '--:--' : duration(totals.actualMinutes),
                  totals.actualMinutes === 0 ? COLOR.faint : COLOR.ink,
                ),
                true,
              )}
            </Box>
            <Box paddingX={0.8} flexShrink={0}>
              {labelled(
                s,
                'Kế hoạch',
                value(
                  s,
                  totals.planMinutes === 0 ? '--:--' : duration(totals.planMinutes),
                  totals.planMinutes === 0 ? COLOR.faint : COLOR.ink,
                ),
                true,
              )}
            </Box>
          </Box>,
          <Box paddingTop={1} paddingBottom={2} width="100%">
            {indented(s, [
              noteField($, s, `goal-note-${goal.id}`, goal.note ?? '', (before, text) =>
                patchGoal(before, goal.id, { note: text.trim() === '' ? '' : text }),
              ),
            ])}
          </Box>,
          rule(s),
          <Box flexDirection="column" gap={0.6} width="100%" paddingTop={1.6} paddingBottom={1.6}>
            {tasks.slice(0, 40).map(task =>
              taskCard($, s, task, {
                at: 'gp-',
                hidesGoal: true,
                isPushed: true,
                note: placeLabel(task, today),
              }),
            )}
            {!goal.isDone &&
              addButton($, s, 'goal-popup-add', 'Thêm việc', goalPlace(goal), true)}
          </Box>,
          week && rule(s),
          week && (
            <Box justifyContent="space-between" gap={1} width="100%" paddingTop={1.6}>
              {days.map(day => (
                <Box flexDirection="column" flexGrow={1} gap={0.4}>
                  {bar(s, day.minutes, most, COLOR.chart, COLOR.on)}
                  <Text size="caption" color={day.key === today ? COLOR.ink : COLOR.soft}>
                    {shortWeekday(day.key)}
                  </Text>
                  <Text size="caption" color={COLOR.soft} tabular>
                    {day.minutes === 0 ? '–' : duration(day.minutes)}
                  </Text>
                </Box>
              ))}
            </Box>
          ),
        ],
        0,
      ),
    ],
    Math.max(18, Math.min(30, s.rows - 6)),
  )
}

// ---- Bản ghi thời gian -----------------------------------------------------

/** "09:00 – 09:45" thành hai mốc phút; "24:00" là nửa đêm. */
const parseSpan = (text: string): [number, number] | undefined => {
  const [first, second] = text.split(/\s*[–—-]\s*/)
  const from = parseHour(first)
  const to = second?.trim() === '24:00' ? DAY : parseHour(second)

  return from === undefined || to === undefined || to <= from ? undefined : [from, to]
}

function logsPopup($: $, s: Scene, id: string, width: number): RenderElement | null {
  const { Box, Text } = s.kit
  const { d, now } = s
  const task = d.tasks.find(t => t.id === id)

  if (task === undefined) {
    return null
  }

  const mine = d.logs.filter(l => l.taskId === id).sort((a, b) => b.startedAt - a.startedAt)
  const groups = [
    { title: task.title, logs: mine.filter(l => l.subtaskId === undefined) },
    ...(task.subtasks ?? []).map(sub => ({
      title: sub.title,
      logs: mine.filter(l => l.subtaskId === sub.id),
    })),
  ].filter(group => group.logs.length > 0)
  const save = async (logId: string, day: string, text: string): Promise<void> => {
    const span = parseSpan(text)
    const from = span === undefined ? 0 : timeOn(day, span[0])
    const to = span === undefined ? 0 : timeOn(day, span[1])
    const at = await $.clock.now()

    if (!isLogSpan(from, to, at)) {
      await say($, { text: 'Giờ chưa đúng', detail: 'Dạng 09:00 – 09:45, không quá bây giờ' })

      return
    }

    await show($, { menu: null })
    await change($, (before, time) => editLog(before, time, logId, from, to), { isTime: true })
  }

  return cardBox(s, width, [
    <Box alignItems="center" justifyContent="space-between" paddingBottom={1}>
      <Text size="title" weight="medium" color={COLOR.ink}>
        Bản ghi thời gian
      </Text>
      {closeButton($, s)}
    </Box>,
    ...groups.map(group => (
      <Box flexDirection="column" gap={0.4} paddingBottom={1}>
        {overline(s, group.title)}
        {group.logs.slice(0, 40).map(log => {
          const day = dateKey(log.startedAt)
          const end = log.endedAt === nextDayStart(log.startedAt) ? '24:00' : clockTime(log.endedAt)
          const span = `${clockTime(log.startedAt)} – ${end}`
          const key = `log-${log.id}`

          return (
            <Box key={`${key}-row`} alignItems="center" justifyContent="space-between" gap={1}>
              <Box alignItems="center" gap={1} flexGrow={1}>
                <Text color={COLOR.soft} tabular>
                  {`${shortWeekday(day)} ${shortDay(day)}`}
                </Text>
                {s.v.menu === key ? (
                  textField($, s, {
                    key: `${key}-input`,
                    autoFocus: true,
                    value: span,
                    width: 20,
                    onSubmit: value => void save(log.id, day, value),
                  })
                ) : (
                  textPress(
                    s,
                    key,
                    `Sửa ${span}`,
                    () => show($, { menu: key }).then(() => focusOn($, `${key}-input`)),
                    <Text color={COLOR.ink} tabular>
                      {span}
                    </Text>,
                  )
                )}
              </Box>
              <Text color={COLOR.soft} tabular>
                {length(toMinutes(log.endedAt - log.startedAt))}
              </Text>
              {iconButton(s, `${key}-delete`, `Xoá ${span}`, 'close', () =>
                change($, before => removeLog(before, log.id), {
                  isTime: true,
                  say: 'Đã xoá bản ghi',
                }),
              )}
            </Box>
          )
        })}
      </Box>
    )),
    <Box>
      {textButton(
        s,
        'log-add',
        'Thêm khoảng thời gian',
        async () => {
          const at = await $.clock.now()
          const current = (await load($)).tasks.find(t => t.id === id)

          if (current !== undefined) {
            const end = manualEnd(current, at)
            await change($, (before, time) => addLog(before, time, id, end - 30 * MINUTE, end), {
              isTime: true,
            })
          }
        },
        { name: 'plus' },
      )}
    </Box>,
    mine.length === 0 && now > 0 && (
      <Text color={COLOR.soft}>Việc này chưa có bản ghi nào.</Text>
    ),
  ])
}

// ---- Khung popup -----------------------------------------------------------

/** Mở popup thêm mục tiêu cho tuần của `day`. */
export const newGoal = (day: string, today: string): Popup => ({
  kind: 'add-goal',
  week: goalWeek(day, today),
})

export const newTask = (place: AddTask['place'], more: Partial<AddTask> = {}): AddTask => ({
  kind: 'add-task',
  place,
  ...more,
})

/** Màn tối phủ cả pane, bấm vào thì đóng; popup nổi lên trên. */
export function popupLayer($: $, s: Scene): Child[] {
  const { Box, Button } = s.kit
  const popup = s.v.popups.at(-1)

  if (popup === undefined) {
    return []
  }

  const isSmall = popup.kind === 'add-task' || popup.kind === 'add-goal'
  const isBrief = popup.kind === 'event' || popup.kind === 'keys' || popup.kind === 'job'
  const width = Math.max(
    NARROW,
    Math.min(isSmall ? 96 : isBrief ? BRIEF : WIDE, s.columns - 4),
  )
  const card = (): RenderElement | null => {
    switch (popup.kind) {
      case 'add-task':
        return addTaskPopup($, s, popup, width)
      case 'add-goal':
        return addGoalPopup($, s, popup, width)
      case 'task':
        return taskPopup($, s, popup.id, width)
      case 'logs':
        return logsPopup($, s, popup.id, width)
      case 'goal': {
        const goal = s.d.goals.find(g => g.id === popup.id)

        return goal === undefined ? null : goalPopup($, s, goal, width)
      }
      default:
        return dialog($, s, popup, width)
    }
  }
  const drawn = card()

  // Việc hay mục tiêu vừa bị xoá ở nơi khác thì không còn gì để hiện.
  if (drawn === null) {
    return []
  }

  return [
    <Box
      key="shade-layer"
      position="absolute"
      top={0}
      left={0}
      width="100%"
      height="100%"
      alignItems="stretch"
    >
      <Button key="shade" label="Đóng" plain onPress={() => void leavePopup($, popup)}>
        <Box
          key="shade-box"
          width={s.columns}
          height={s.offset + s.rows}
          backgroundColor={COLOR.shade}
          hover={{ backgroundColor: COLOR.shadeHover }}
        />
      </Button>
    </Box>,
    <Box
      key="popup-layer"
      position="absolute"
      top={s.offset + (isSmall && !isNarrow(s) ? Math.max(2, Math.floor(s.rows * 0.2)) : 2)}
      left={Math.max(0, Math.floor((s.columns - width) / 2))}
      width={width}
    >
      {drawn}
    </Box>,
  ]
}
