// Nối Snow Rise vào Claude Code: phiên, lệnh, tool cho Claude, và pane.

import type { Register } from 'claude-code'

import { runTool } from './agent'
import { runBoard } from './boards'
import { COLOR } from './colors'
import { MINUTE, clockTime, dateKey, length } from './dates'
import { backUp } from './files'
import { SYNC_EVERY, syncIfDue } from './google'
import {
  beginTurn,
  change,
  openPane,
  openPopup,
  PANE,
  readData,
  readToast,
  readView,
  repair,
  restoreLayout,
  restorePip,
  revive,
  show,
  showQuick,
  syncQuick,
  tick,
  togglePip,
  tweak,
} from './io'
import { addTask, closeRun, closeStale, parseTitle, resumeRest } from './model'
import { timeText, type Kit, type Scene } from './parts'
import { newTask } from './popups'
import { CLOSE_DAY_PROMPT, planDayPrompt } from './prompts'
import { appFrame, glanceFrame } from './screens'
import { TOOLS, type Input } from './tools'
import { setHoursFrom } from './welcome'

/** Phiên trước tắt giữa chừng: quá lâu không thấy nhịp thì đóng bản ghi. */
const STALE_AFTER = 3 * MINUTE

const COMMANDS = [
  {
    name: 'viec',
    description: 'Snow Rise: mở kế hoạch Hôm nay, hoặc thêm việc: /viec Viết báo cáo 30p',
  },
  { name: 'them', description: 'Snow Rise: mở bảng thêm việc' },
  {
    name: 'kehoach',
    description:
      'Snow Rise: nhờ Claude lập kế hoạch ngày: /kehoach viết báo cáo tuần, trả lời tin nhắn',
  },
  { name: 'tongket', description: 'Snow Rise: nhờ Claude tổng kết ngày từ log tập trung' },
  { name: 'pip', description: 'Snow Rise: mở hoặc đóng cửa sổ PiP luôn nổi trên mọi ứng dụng' },
]

export const register: Register = on => {
  on('prompt.submit', ($, e, next) => {
    beginTurn()

    return next(e)
  })

  on('session.start', async ($, e, next) => {
    await repair($, (d, now) =>
      d.running !== null && now - d.running.seenAt > STALE_AFTER ? closeStale(d) : d,
    )
    const { opensPane } = await tick($)
    await restoreLayout($)
    $.clock.every(MINUTE, () => void tick($).then(() => backUp($)))
    $.clock.every(SYNC_EVERY, () => void syncIfDue($))
    // Lúc mới mở phiên, connector thường chưa nối xong.
    $.clock.after(20_000, () => void syncIfDue($))

    for (const command of COMMANDS) {
      await $.command.register(command)
    }

    for (const tool of TOOLS) {
      await $.tool.register({ ...tool, isDeferred: false })
    }

    // Vùng kéo thả từng lỗi ở bản trước thì bản mới được thử lại.
    await show($, { isPlain: false, isSyncing: false })
    if (opensPane) {
      void openPane($)
    }

    await restorePip($)
    void syncQuick($)

    return next(e)
  })

  // ---- Lệnh ----

  on('command.run', { command: 'viec' }, async ($, e) => {
    const parsed = parseTitle(e.args)

    if (parsed.title === '') {
      await openPane($)

      return { text: 'Đã mở Snow Rise.' }
    }

    await change($, (d, now) => addTask(d, now, parsed, { date: dateKey(now) }))

    return {
      text:
        parsed.planMinutes === undefined
          ? `Đã thêm việc: ${parsed.title}`
          : `Đã thêm việc: ${parsed.title} (${length(parsed.planMinutes)})`,
    }
  })

  on('command.run', { command: 'them' }, async $ => {
    if (!(await showQuick($))) {
      await openPane($)
      await openPopup($, newTask({ date: dateKey(await $.clock.now()) }))
    }

    return { text: 'Đã mở bảng thêm việc.' }
  })

  on('command.run', { command: 'kehoach' }, async ($, e) => {
    const wish = e.args.trim()

    if (wish === '') {
      return {
        text: 'Viết điều bạn muốn làm sau lệnh, ví dụ: /kehoach viết báo cáo tuần, trả lời tin nhắn',
      }
    }

    void $.prompt.submit({ text: planDayPrompt(wish, dateKey(await $.clock.now())) })

    return { text: 'Claude đang lập kế hoạch.' }
  })

  on('command.run', { command: 'tongket' }, async $ => {
    void $.prompt.submit({ text: CLOSE_DAY_PROMPT })

    return { text: 'Claude đang tổng kết ngày.' }
  })

  on('command.run', { command: 'pip' }, async $ => ({ text: await togglePip($) }))

  // ---- Tool cho Claude ----

  on('tool.run', { tool: /^mcp__snow-rise__/ }, async ($, e) =>
    runTool($, e.tool.replace('mcp__snow-rise__', ''), e as unknown as Input),
  ).catch(() => ({ deny: 'Snow Rise: tool gặp lỗi, chưa ghi được gì.' }))

  // ---- Giao diện ----

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const kit = $.ui.resolve(e) as Kit
    const v = await readView($)
    const now = await $.clock.now()
    const today = dateKey(now)
    const scene: Scene = {
      kit: {
        ...kit,
        Svg: e.surface === 'terminal' ? undefined : kit.Svg,
        Client: e.surface === 'desktop' ? kit.Client : undefined,
      },
      d: await readData($),
      v,
      toast: await readToast($),
      now,
      today,
      day: v.day ?? today,
      columns: e.props.bodyColumns,
      rows: e.props.scroll.bodyRows,
      offset: e.props.scroll.offset,
      isFull: e.props.placement === 'full',
    }

    return e.props.placement === 'widget' ? glanceFrame(scene) : appFrame($, scene)
  })

  // Kéo thả và bấm trong vùng của board.tsx.
  on('ui.message', { requestId: PANE }, async ($, e) => {
    if (e.element.startsWith('board')) {
      await runBoard($, e.data)
    } else if (e.element === 'slider') {
      await setHoursFrom($, e.data)
    }

    return {}
  })

  on('ui.fault', { requestId: PANE }, async ($, e, next) => {
    await revive($)

    return next(e)
  })

  // Hàng việc đang làm, phía trên ô nhập.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const d = await readData($)
    const run = d.running ?? d.rest
    const task = d.tasks.find(t => t.id === run?.taskId)

    if (e.props.hasSurvey || task === undefined) {
      return next(e)
    }

    const { Box, Button, Text } = $.ui.resolve(e)
    const now = await $.clock.now()

    return d.running === null ? (
      <Box gap="sm">
        <Text color={COLOR.soft}>●</Text>
        <Text>{`Nghỉ tới ${clockTime(d.rest?.until ?? now)}`}</Text>
        <Button
          key="resume"
          label="Tiếp tục"
          plain
          onPress={() => tweak($, (before, at) => resumeRest(before, at))}
        />
      </Box>
    ) : (
      <Box gap="sm">
        <Text color={COLOR.green}>●</Text>
        <Text>{task.title}</Text>
        <Text dimColor>{timeText(d, task, now)}</Text>
        <Button
          key="stop"
          label="Dừng"
          plain
          onPress={() => tweak($, (before, at) => closeRun(before, at))}
        />
      </Box>
    )
  })
}
