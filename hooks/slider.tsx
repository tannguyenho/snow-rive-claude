// Thanh kéo hai đầu để chọn giờ làm việc; chạy ở khung hình nên theo kịp con trỏ.

import type { ClientModule } from 'claude-code'

import { CIRCLE, COLOR } from './colors'

export type SliderProps = { from: number; to: number; width: number }
type State = { from: number; to: number; held?: 'from' | 'to' }

const DAY = 24 * 60
const STEP = 15
/** Hai đầu cách nhau ít nhất một giờ. */
const GAP = 60

const pad = (n: number): string => String(n).padStart(2, '0')
const hour = (minutes: number): string => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`

const Slider: ClientModule<SliderProps, State> = (props, surface) => {
  const { Box, Text } = surface.elements
  const { width } = props
  const state = surface.state?.held === undefined ? props : surface.state
  const x = (minutes: number): number => 1 + (minutes / DAY) * (width - 2)
  const at = (column: number): number =>
    Math.min(DAY, Math.max(0, Math.round((((column - 1) / (width - 2)) * DAY) / STEP) * STEP))

  if (surface.state === undefined) {
    surface.setState({ from: props.from, to: props.to })
  }

  surface.onPointer(event => {
    const minutes = at(event.fine?.x ?? event.x + 0.5)
    const now = surface.state?.held === undefined ? props : surface.state
    const move = (held: 'from' | 'to'): State =>
      held === 'from'
        ? { held, from: Math.min(minutes, now.to - GAP), to: now.to }
        : { held, from: now.from, to: Math.max(minutes, now.from + GAP) }

    if (event.type === 'down') {
      const isLeft = Math.abs(minutes - now.from) <= Math.abs(minutes - now.to)
      surface.setState(move(isLeft ? 'from' : 'to'))
    } else if (event.type === 'move' && surface.state?.held !== undefined) {
      surface.setState(move(surface.state.held))
    } else if (event.type === 'up' && surface.state?.held !== undefined) {
      const { from, to } = move(surface.state.held)
      surface.setState({ from, to })
      surface.post({ from, to })
    }
  })

  const knob = (minutes: number) => (
    <Box
      position="absolute"
      left={x(minutes) - 1.3}
      top={3.05}
      width={2.6}
      height={1}
      padding={0}
      borderStyle={CIRCLE}
      borderColor={COLOR.accent}
      backgroundColor="#FFFFFF"
    />
  )

  return (
    <Box width={width} height={5.6} backgroundColor={COLOR.main}>
      <Box position="absolute" left={0} top={0} width={width} height={2} justifyContent="center">
        <Text size="title" weight="bold" color={COLOR.ink} tabular>
          {`${hour(state.from)} – ${hour(state.to)}`}
        </Text>
      </Box>
      <Box
        position="absolute"
        left={1}
        top={3.4}
        width={width - 2}
        height={0.3}
        backgroundColor={COLOR.track}
      />
      <Box
        position="absolute"
        left={x(state.from)}
        top={3.4}
        width={x(state.to) - x(state.from)}
        height={0.3}
        backgroundColor={COLOR.accent}
      />
      {knob(state.from)}
      {knob(state.to)}
      {[0, 6, 12, 18, 24].map(h24 => (
        <Box
          position="absolute"
          left={Math.min(width - 5, Math.max(0, x(h24 * 60) - 2.5))}
          top={4.6}
          width={5}
          height={0.9}
          justifyContent="center"
        >
          <Text size="caption" color={COLOR.faint} tabular>
            {hour(h24 * 60)}
          </Text>
        </Box>
      ))}
    </Box>
  )
}

export default Slider
