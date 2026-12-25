/**
 * Bảng màu của pane, theo mods/DESIGN.md mục 3: nền tối riêng, không theo sáng tối của app.
 */
export const COLOR = {
  /**
   * Trong suốt. Không viết 'transparent': app chỉ hiểu mã # và rgb(), gặp tên lạ thì viền
   * lấy màu chữ, tức là trắng.
   */
  none: '#00000000',
  // Nền
  nav: '#08090A',
  main: '#131314',
  rail: '#141415',
  card: '#212123',
  cardHover: '#2C2C2E',
  selected: '#282828',
  /** Nút đang bật, nút đang mở menu. */
  on: '#303132',
  /** Thứ đang bật mà rê vào, và vầng sáng quanh vòng đánh dấu. */
  lit: '#444446',
  menuHover: '#515153',
  /** Mục đang chọn trong menu mà rê vào. */
  menuLit: '#626264',
  badge: '#3C3C3C',
  track: '#1F1F1E',
  tile: '#363637',
  shade: '#4E495A99',
  /** Màu của `shade` khi rê: app phủ trắng 7,5% lên nút khối khi rê, màu này tối đi đúng bấy nhiêu. */
  shadeHover: '#352F4391',
  // Viền và vạch
  line: '#1E1E1E',
  rule: '#282828',
  edge: '#303132',
  strong: '#323232',
  ring: '#3C3C3C',
  outline: '#5A5A5A',
  // Chữ
  ink: '#E6E6E6',
  navInk: '#DCDCDC',
  soft: '#A0A0A0',
  faint: '#7C7C7C',
  off: '#505050',
  // Màu có nghĩa
  accent: '#2CA7FF',
  accentHover: '#63BDFF',
  button: '#4DCD7D',
  buttonHover: '#6FDC98',
  green: '#4DCD7D',
  now: '#F25A43',
  red: '#F06358',
  chart: '#7D4DCD',
  /** Mục tiêu đang thực hiện (muc-tieu.md 3.2). */
  purple: '#A382FF',
  tip: '#7069BE',
  switchOn: '#80C7FF',
  switchEdge: '#4CB3FF',
  switchOnHover: '#A8D9FF',
  switchOffHover: '#6B6B6C',
} as const

/**
 * Kiểu viền, cũng là cách duy nhất để có góc bo trên app desktop: 'round' bo 12 px, tên khác
 * bo 8 px, không viền thì vuông. CIRCLE cho thứ cao tới 24 px cần thành hình tròn.
 */
export const CORNER = 'single'
export const CIRCLE = 'round'

const channel = (hex: string, at: number): number => parseInt(hex.slice(at, at + 2), 16)

/** Trộn `share` phần của `top` lên `base`. */
export const mix = (top: string, base: string, share: number): string =>
  `#${[1, 3, 5]
    .map(at =>
      Math.round(channel(top, at) * share + channel(base, at) * (1 - share))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`

/** Nền của một khối trên lịch: màu channel pha lên nền thẻ. */
export const tint = (color: string, share = 0.24): string => mix(color, COLOR.card, share)

/**
 * Màu lót dưới ô nhập, để ghép với 5% trắng app phủ lên ô thì ra đúng `ground`. App tính
 * 13 + nền × 242 / 255; đo từ ảnh chụp app.
 */
export const under = (ground: string): string =>
  `#${[1, 3, 5]
    .map(at =>
      Math.max(0, Math.round(((channel(ground, at) - 13) * 255) / 242))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
