// Đồng hồ nhảy từng giây: mod chỉ vẽ lại mỗi phút, còn giây thì đếm ngay ở khung hình.

import type { ClientModule } from 'claude-code'

import { COLOR } from './colors'

type Props = {
  ms: number
  /** Đếm ngược tới 0, đếm lên, hay đứng yên. */
  mode: 'down' | 'up' | 'still'
  color?: string
}

/** `from` là lần dữ liệu gần nhất, `ticks` là số giây đã đếm kể từ đó. */
type State = { from: Props; ticks: number }

const two = (n: number): string => String(n).padStart(2, '0')

const Clock: ClientModule<Props, State> = (props, surface) => {
  const { Box, Text } = surface.elements
  latest.set(surface, props)

  if (surface.state === undefined) {
    surface.setState({ from: props, ticks: 0 })
    surface.every(1000, () => {
      const now = (latest.get(surface) as Props | undefined) ?? props

      if (now.mode !== 'still') {
        const { from, ticks } = surface.state ?? { from: now, ticks: 0 }
        surface.setState({ from: now, ticks: from === now ? ticks + 1 : 1 })
      }
    })
  }

  const ticks = surface.state?.from === props ? surface.state.ticks : 0
  const step = props.mode === 'down' ? -ticks : props.mode === 'up' ? ticks : 0
  const seconds = Math.max(0, Math.floor(props.ms / 1000) + step)
  const hours = Math.floor(seconds / 3600)

  return (
    <Box justifyContent="flex-end">
      <Text size="title" weight="bold" color={props.color ?? COLOR.ink} tabular>
        {`${hours === 0 ? '' : `${hours}:`}${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`}
      </Text>
    </Box>
  )
}

/** Dữ liệu mới nhất của mỗi đồng hồ, cho nhịp đã đăng ký từ lần vẽ đầu. */
const latest = new WeakMap<object, unknown>()

export default Clock
