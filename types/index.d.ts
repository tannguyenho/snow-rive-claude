/** Ngăn của Lưu trữ: ý định làm việc đó khi nào, không gắn với ngày. */
export type Bucket = 'draft' | 'soon' | 'month' | 'quarter' | 'year' | 'someday'

export type Priority = 'urgent' | 'high' | 'medium' | 'low'

/** Ai làm thay đổi: người dùng, Claude, hay chính mod (đầu ngày mới, timer). */
export type Actor = 'user' | 'agent' | 'system'

export type Due = {
  date: string
  /** Phút từ 00:00; không có là hạn cả ngày. */
  minutes?: number
}

export type Subtask = { id: string; title: string; isDone: boolean; planMinutes?: number }

/** Timebox đã đặt. Timebox tạm không lưu, mỗi lần vẽ tính lại (ADR-0018). */
export type Timebox = { from: number; to: number }

/** Một dòng nhật ký của việc. */
export type Entry = { at: number; by: Actor; what: string; from?: string; to?: string }

export type Task = {
  id: string
  title: string
  isDone: boolean
  createdAt: number
  doneAt?: number
  /** Kế hoạch, tính bằng phút; luôn có. */
  planMinutes: number
  channelId: string
  /** Không có là Trung bình. */
  priority?: Exclude<Priority, 'medium'>
  /** Ngày dự định, dạng YYYY-MM-DD. `null` là việc nằm trong Lưu trữ. */
  date: string | null
  /** Ngăn khi việc nằm trong Lưu trữ; không có là Nháp. */
  bucket?: Bucket
  /** Lúc vào ngăn đang nằm, và lần gần nhất người dùng chọn Giữ (drift.md mục 3.8). */
  filedAt?: number
  keptAt?: number
  goalId?: string
  due?: Due
  note?: string
  subtasks?: Subtask[]
  boxes?: Timebox[]
  /** Việc là một lần của việc lặp; `date` là ngày gốc. */
  series?: { id: string; date: string }
  history?: Entry[]
}

/** Mục tiêu: theo đuổi từ tuần bắt đầu trở đi. */
export type Goal = {
  id: string
  title: string
  /** Thứ Hai của tuần bắt đầu, dạng YYYY-MM-DD. */
  week: string
  isDone: boolean
  createdAt: number
  doneAt?: number
  channelId: string
  note?: string
  /** Đã từng có việc: mở lại thì về Đang thực hiện, không về Mới tạo. */
  hadTask?: boolean
}

/** `color` là vị trí trong bảng 12 màu cố định. */
export type Channel = { id: string; name: string; color: number }

export type Rule =
  | { kind: 'daily'; every: number }
  | { kind: 'workdays' }
  /** `days` theo `Date.getDay()`: 0 là Chủ Nhật. */
  | { kind: 'weekly'; days: number[]; every: number }
  | { kind: 'monthly'; day: number; every: number }
  /** `nth` từ 1 tới 4; 5 là lần cuối trong tháng. */
  | { kind: 'nth'; nth: number; weekday: number; every: number }
  | { kind: 'yearly'; month: number; day: number }

export type Series = {
  id: string
  rule: Rule
  /** Ngày gốc của lần đầu: mốc để đếm "mỗi N". */
  from: string
  /** "Vào lúc", phút từ 00:00. */
  at?: number
  template: Pick<
    Task,
    'title' | 'planMinutes' | 'channelId' | 'priority' | 'goalId' | 'note' | 'subtasks'
  >
  /** Ngày gốc bị bỏ. */
  skipped: string[]
  isStopped?: boolean
}

/** Một bản ghi thời gian đã đóng. Luôn nằm trọn trong một ngày (tách ở 00:00). */
export type FocusLog = {
  id: string
  taskId: string
  subtaskId?: string
  /** Tên việc lúc ghi, để log còn đọc được khi việc đã bị xoá. */
  title: string
  startedAt: number
  endedAt: number
}

/** Việc đang tập trung. `seenAt` là lần cuối mod còn chạy, để đóng bản ghi treo. */
export type Running = { taskId: string; subtaskId?: string; startedAt: number; seenAt: number }

/** Đang nghỉ 5 phút, và dòng sẽ chạy tiếp. */
export type Rest = { taskId: string; subtaskId?: string; until: number }

/** Giờ làm việc, tính bằng phút từ 00:00. Timebox tạm chỉ được xếp trong khoảng này. */
export type Hours = { workStart: number; shutdown: number }

/** Thứ thuộc về kế hoạch, tức thứ một lần Hoàn tác đưa trở lại. */
export type Plan = {
  tasks: Task[]
  goals: Goal[]
  logs: FocusLog[]
  running: Running | null
  rest: Rest | null
  nextId: number
  channels: Channel[]
  series: Series[]
  trash: { task: Task; at: number }[]
}

/**
 * Trạng thái trước một thay đổi hoàn tác được: một thao tác của người dùng, hoặc
 * mọi lần Claude ghi trong một lượt (`count` lần).
 */
export type Undo = {
  before: Plan
  by: Actor
  label: string
  count: number
  /** `nextId` ngay sau thay đổi: bản ghi tạo sau mốc này được giữ khi hoàn tác. */
  nextId: number
  /** Thay đổi này sửa bản ghi thời gian, nên hoàn tác cũng đưa bản ghi về. */
  isTime?: boolean
}

/** Lần gần nhất làm xong mỗi nghi thức: ngày, hoặc Thứ Hai của tuần. */
export type Rituals = {
  planDay?: string
  closeDay?: string
  planWeek?: string
  reviewWeek?: string
}

/** Lời nhắc mỗi ngày hay mỗi tuần một lần. */
export type RitualKind = 'dayStart' | 'dayEnd' | 'weekEnd'

export type ReminderKind = RitualKind | 'task' | 'event'

export type Reminders = {
  /** Phút từ 00:00. */
  dayStart: { isOn: boolean; at: number }
  /** Số phút trước giờ kết thúc ngày. */
  dayEnd: { isOn: boolean; before: number }
  weekEnd: { isOn: boolean; weekday: number; at: number }
  /** Số phút trước giờ bắt đầu của timebox. */
  task: { isOn: boolean; before: number }
  /** Số phút trước giờ bắt đầu của sự kiện Google. */
  event: { isOn: boolean; before: number }
}

/** `color` là mã màu vẽ sự kiện; connector không cho biết màu trên Google. */
export type GoogleCalendar = {
  id: string
  name: string
  color: string
  /** Có kéo sự kiện của lịch này về không. */
  isOn: boolean
  /** Ẩn khỏi lịch, nhưng giờ bận của nó vẫn tính. */
  isHidden?: true
}

export type GoogleEvent = {
  id: string
  calendarId: string
  title: string
  /** Sự kiện cả ngày: từ 00:00 ngày đầu tới 00:00 sau ngày cuối. */
  from: number
  to: number
  isAllDay?: true
  /** Không chiếm giờ: đặt là Rảnh, hay chỉ là nơi làm việc. */
  isFree?: true
  place?: string
  /** Trang của sự kiện bên Google, và phòng họp trực tuyến. */
  link?: string
  meet?: string
}

/** Một timebox đã đưa lên lịch Snow Rise của Google. */
export type Pushed = { taskId: string; eventId: string; title: string; from: number; to: number }

export type Google = {
  isOn: boolean
  calendars: GoogleCalendar[]
  events: GoogleEvent[]
  syncedAt: number | null
  error?: string
  /** Đưa timebox lên lịch tên "Snow Rise"; người dùng tự bật. */
  isPushing: boolean
  pushed: Pushed[]
}

/** Lời nhắn tự gửi cho Claude theo giờ. */
export type Job = {
  id: string
  name: string
  prompt: string
  /** Phút từ 00:00. */
  at: number
  /** Theo `Date.getDay()`. */
  days: number[]
  isOn: boolean
  /** Ngày chạy gần nhất: mỗi ngày một lần. */
  lastRun?: string
}

/** Điều người dùng muốn Claude nhớ khi lập kế hoạch. */
export type Memory = { id: string; text: string }

export type Data = Plan & {
  hours: Hours
  /** Giờ riêng của một thứ, khoá là `Date.getDay()`. */
  dayHours: Record<string, Hours>
  /** Lịch làm việc, theo `Date.getDay()`. */
  workdays: number[]
  reminders: Reminders
  hasBell: boolean
  /** Phím tắt toàn máy mở cửa sổ thêm việc, dạng "ctrl+alt+n". */
  quickAdd: { isOn: boolean; keys: string; place: 'today' | 'drift' }
  /** Phím tắt toàn máy bật và dừng timer. */
  timerKey: { isOn: boolean; keys: string }
  /** Biểu tượng ở khay hệ thống. */
  hasTray: boolean
  /** Vào Claude Code thì tự mở pane. */
  opensPane: boolean
  /** Việc mới khi người dùng không nói gì. */
  defaults: { planMinutes: number; isTop: boolean }
  focus: {
    /** Bấm ▶ thì sang màn Tập trung. */
    opensScreen: boolean
    restMinutes: number
    /** Timer chạy thì tự hiện cửa sổ PiP. */
    showsPip: boolean
  }
  /** Tự sao lưu; `last` là ngày của bản gần nhất. */
  backup: { isOn: boolean; last: string | null }
  google: Google
  jobs: Job[]
  isJobsOn: boolean
  memory: Memory[]
  /** Đã qua phần giới thiệu lần đầu. */
  isWelcomed: boolean
  /** Lần nhắc gần nhất của ba lời nhắc ngày, tuần: mỗi ngày hay tuần một lần. */
  reminded: Partial<Record<RitualKind, string>>
  /** Lời nhắc tới giờ lúc timer đang chạy, chờ timer dừng. */
  waiting: RitualKind[]
  /** Ngày gần nhất đã chạy các bước đầu ngày mới. */
  lastDay: string | null
  undo: Undo | null
  rituals: Rituals
}

export type Screen =
  | 'today'
  | 'week'
  | 'board'
  | 'calendar'
  | 'focus'
  | 'stats'
  | 'plan-day'
  | 'close-day'
  | 'plan-week'
  | 'review-week'
  | 'drift'
  | 'trash'
  | 'settings'

export type SideTab = 'today' | 'calendar' | 'goals' | 'drift' | 'search'

export type CalendarSpan = 'day' | 'three' | 'workweek' | 'week' | 'month'

/** Mức phóng của lưới giờ: một giờ cao gấp mấy lần. */
export type Zoom = 1 | 2 | 3

export type Place = { date: string } | { bucket: Bucket }

/** Thứ người dùng đã tự chọn trong popup Thêm việc; chưa chọn thì app tự chọn. */
export type AddTask = {
  kind: 'add-task'
  place: Place
  /** Phút từ 00:00 của timebox, khi thêm từ một giờ trên lịch. */
  at?: number
  planMinutes?: number
  channelId?: string
  goalId?: string
  priority?: Priority
  /** Vào đầu danh sách thay vì cuối. */
  isTop?: boolean
  /** Channel và Kế hoạch app chọn theo tiêu đề đang gõ. */
  auto?: { channelId: string; planMinutes: number }
  /** Tiêu đề gõ dở từ lần mở trước. */
  text?: string
}

export type Popup =
  | AddTask
  | { kind: 'task'; id: string }
  | { kind: 'logs'; id: string }
  | { kind: 'add-goal'; week: string; channelId?: string; text?: string }
  | { kind: 'goal'; id: string }
  | { kind: 'event'; id: string }
  /** Tìm kiếm, khi mở bằng Ctrl+F hay pane không đủ chỗ cho thanh bên phải. */
  | { kind: 'search' }
  /** Bảng phím tắt. */
  | { kind: 'keys' }
  /** Từng thứ Claude vừa đổi, mỗi dòng một nút hoàn tác. */
  | { kind: 'changes' }
  /** `job` là bản đang soạn; chưa lưu thì chưa có trong dữ liệu. */
  | { kind: 'job'; job: Job }

export type SearchWhen = 'any' | 'today' | 'week' | 'next-week' | 'past' | 'none' | 'range'

export type Search = {
  text: string
  when: SearchWhen
  /** Khoảng ngày khi `when` là `range`; chưa chọn ngày cuối thì là một ngày. */
  from?: string
  to?: string
  channels: string[]
  priorities: Priority[]
  hidesDone: boolean
}

/** Phím tắt toàn máy: đang nghe, bị ứng dụng khác chiếm, hay không mở được. */
/** Các mục của màn Cài đặt. */
export type SettingsSection =
  | 'hours'
  | 'new'
  | 'google'
  | 'channels'
  | 'focus'
  | 'reminders'
  | 'keys'
  | 'claude'
  | 'data'

export type HotkeyState = 'off' | 'on' | 'taken' | 'failed'

/** Pane đang hiện gì. Chỉ sống trong phiên. */
/** Màn Số liệu đang hiện gì. */
export type StatsView = {
  /** Cỡ của khoảng; `range` là khoảng tự chọn từ `from` tới `to`. */
  unit: 'week' | 'month' | 'quarter' | 'range'
  from: string | null
  /** `null` khi mới bấm ngày đầu. */
  to: string | null
  hasWeekend: boolean
  channels: string[]
  priorities: Priority[]
  kind: 'all' | 'repeat' | 'once'
  mode: 'actual' | 'both'
  color: 'channel' | 'priority' | 'kind'
  hasTable: boolean
}

export type View = {
  screen: Screen
  /** Ngày đang xem; `null` là hôm nay, và tự sang ngày mới. */
  day: string | null
  /** `null` là thanh phải đang đóng. */
  side: SideTab | null
  /** Ngày của tab Hôm nay và tab Lịch ở thanh phải; `null` là hôm nay. */
  sideDay: string | null
  /** `null` là tự theo độ rộng của pane. */
  isNavOpen: boolean | null
  /** Chồng popup: cái cuối đang mở. */
  popups: Popup[]
  /** Dropdown đang mở, theo key của nút mở nó. */
  menu: string | null
  /** Tháng ô chọn ngày đang hiện, là một ngày trong tháng đó. */
  month: string | null
  /** Ô nhập đã cao thêm vì chữ dài ra, và số dòng của nó. */
  field: { key: string; lines: number } | null
  span: CalendarSpan
  zoom: Zoom
  /** Bộ lọc channel của Hôm nay, Bảng, Lịch. */
  channels: string[]
  driftChannels: string[]
  driftPriorities: Priority[]
  closedBuckets: Bucket[]
  search: Search
  stats: StatsView
  /** Menu Hiện lịch: ẩn timebox của Snow Rise, ẩn việc đã hoàn thành. */
  hidden: ('snow' | 'done')[]
  /** Việc đang hiện ở màn Tập trung khi không có timer. */
  focusId: string | null
  /** Quy tắc lặp đang soạn trong Chi tiết việc. */
  repeat: { taskId: string; rule: Rule; at?: number } | null
  /** Vùng kéo thả gặp lỗi: vẽ danh sách thường. */
  isPlain: boolean
  /** Lần dựng thứ mấy của vùng kéo thả; tăng thì app dựng vùng mới. */
  mount: number
  hotkey: HotkeyState
  timerHotkey: HotkeyState
  /** Mục đang mở ở màn Cài đặt. */
  section: SettingsSection
  /** Tệp nhập lại được, tìm lúc mở menu; `null` là chưa tìm. */
  backups: { name: string; path: string }[] | null
  /** Đang hỏi Google. */
  isSyncing: boolean
  /** Bước của phần giới thiệu mở lại từ Cài đặt; `null` là không mở. */
  welcome: number | null
}

/** Thông báo 6 giây ở góc dưới pane. */
export type Toast = {
  text: string
  detail?: string
  canUndo?: boolean
  startId?: string
  /** Bấm vào dòng báo thì mở thứ này. */
  target?: string
  round: number
}

/** Cửa sổ PiP: có đang mở không, và chỗ người dùng kéo nó tới lần cuối. */
export type Pip = { isOpen: boolean; x?: number; y?: number }

declare module 'claude-code' {
  interface PluginState {
    'snow-rise': { data: Shaped<Data>; view: Shaped<View>; toast: Shaped<Toast | null> }
  }
}
