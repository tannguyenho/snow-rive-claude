// Cửa sổ Windows riêng của mod: một script PowerShell nói chuyện qua stdin và stdout,
// mỗi dòng một thông điệp. Pane chỉ nằm trong cửa sổ Claude, nên thứ phải nổi trên mọi
// ứng dụng (PiP) hay nghe phím toàn máy (thêm việc) chạy ở đây.

import type { Child, EngineInterface } from 'claude-code'

type $ = EngineInterface

export type Win = {
  /** Đường dẫn script, tính từ thư mục mod. */
  script: string
  child?: Child
  isOpening: boolean
  /** Thứ gửi lần cuối, để không gửi lại y hệt. */
  last?: string
}

export const makeWin = (script: string): Win => ({ script, isOpening: false })

async function listen($: $, win: Win, token: Child, onLine: (line: string) => Promise<unknown>) {
  let rest = ''

  try {
    for (;;) {
      const piece = await $.process.read({ token })

      if ('exit' in piece) {
        break
      }

      if (piece.stream === 'stdout' && 'text' in piece) {
        const lines = (rest + piece.text).split('\n')
        rest = lines.pop() ?? ''

        for (const line of lines) {
          await onLine(line.trim())
        }
      }
    }
  } catch {
    // Token đã đóng.
  }

  if (win.child === token) {
    delete win.child
  }
}

/** Mở cửa sổ; `false` khi máy không mở được (không phải Windows). */
export async function openWin(
  $: $,
  win: Win,
  onLine: (line: string) => Promise<unknown>,
): Promise<boolean> {
  if (win.child !== undefined || win.isOpening) {
    return true
  }

  win.isOpening = true
  delete win.last

  try {
    const { token } = await $.process.open({
      argv: [
        'powershell.exe',
        '-NoProfile',
        '-ExecutionPolicy',
        'RemoteSigned',
        '-WindowStyle',
        'Hidden',
        '-File',
        `${$.plugin.root}/${win.script}`,
      ],
    })
    win.child = token
    void listen($, win, token, onLine)
  } catch {
    return false
  } finally {
    win.isOpening = false
  }

  return true
}

/** Gửi một thông điệp; cửa sổ đang đóng thì thôi. */
export async function sendWin($: $, win: Win, message: unknown, isRepeatable = true) {
  const token = win.child
  const text = JSON.stringify(message)

  if (token === undefined || (!isRepeatable && win.last === text)) {
    return
  }

  win.last = text

  try {
    await $.process.send({ token, text: `${text}\n` })
  } catch {
    // Cửa sổ vừa đóng: vòng đọc của nó tự dọn.
  }
}

export async function closeWin($: $, win: Win) {
  const token = win.child
  delete win.child

  if (token !== undefined) {
    try {
      await $.process.close({ token })
    } catch {
      // Đã tự đóng.
    }
  }
}

/** Báo cửa sổ tự dọn (gỡ biểu tượng khay) rồi mới đóng hẳn. */
export async function retireWin($: $, win: Win, message: unknown) {
  const token = win.child

  if (token === undefined) {
    return
  }

  await sendWin($, win, message)
  delete win.child
  $.clock.after(500, () => void endChild($, token))
}

async function endChild($: $, token: Child) {
  try {
    await $.process.close({ token })
  } catch {
    // Đã tự đóng.
  }
}
