// Lời nhắn mod gửi cho Claude khi người dùng nhờ.

const RULES = [
  'Chỉ thêm điều họ nhắc, không thêm lại việc đã có, không xoá gì khi họ không bảo.',
  'Họ không nói thời lượng thì tự ước lượng (thường 30 hoặc 45 phút) và nói lại việc nào bạn đã ước lượng.',
]

export const planDayPrompt = (wish: string, date: string): string =>
  [
    `Người dùng vừa viết trong Snow Rise điều họ muốn làm ngày ${date}: «${wish}».`,
    'Hãy lập kế hoạch ngày đó bằng các tool của Snow Rise:',
    `1. Gọi today với date "${date}" để xem việc đang có, giờ làm việc và thời gian còn rảnh.`,
    `2. Với mỗi việc họ nhắc, gọi add_task kèm planMinutes và date "${date}".`,
    '3. Xếp thứ tự bằng update_task với position: việc quan trọng hoặc cần tập trung lên trước.',
    '4. Gọi today lần nữa rồi tóm tắt ngắn: mấy việc, tổng thời gian, mấy giờ xong, còn rảnh bao lâu hay bị quá giờ kết thúc.',
    ...RULES,
  ].join('\n')

export const planWeekPrompt = (wish: string, monday: string): string =>
  [
    `Người dùng vừa viết trong Snow Rise điều họ muốn đạt được trong tuần bắt đầu ${monday}: «${wish}».`,
    'Hãy lập kế hoạch tuần bằng các tool của Snow Rise:',
    `1. Gọi week với date "${monday}" để xem mục tiêu và việc từng ngày, và drift để xem Lưu trữ.`,
    '2. Mỗi điều lớn họ nhắc là một mục tiêu: gọi add_goal, trừ khi đã có.',
    '3. Chia mỗi mục tiêu thành vài việc cụ thể: gọi add_task kèm goalId, planMinutes và date trong tuần đó, không xếp vào ngày đã qua, và đừng để ngày nào quá giờ làm việc.',
    '4. Tóm tắt ngắn theo từng ngày.',
    ...RULES,
  ].join('\n')

export const CLOSE_DAY_PROMPT = [
  'Người dùng muốn tổng kết ngày trong Snow Rise.',
  '1. Gọi today và focus_log.',
  '2. Tóm tắt ngắn: việc đã xong, tổng Thực tế so với Kế hoạch, thời gian đã đi vào đâu.',
  '3. Với việc chưa xong, hỏi người dùng muốn dời sang ngày nào, cất vào Lưu trữ hay bỏ; không tự xoá. Không trách việc chưa xong.',
].join('\n')

export const reviewWeekPrompt = (monday: string): string =>
  [
    `Người dùng muốn nhìn lại tuần bắt đầu ${monday} trong Snow Rise.`,
    `1. Gọi week với date "${monday}".`,
    '2. Tóm tắt ngắn: việc và mục tiêu đã xong, Thực tế so với Kế hoạch, thời gian đi vào mục tiêu nào.',
    '3. Gợi ý một hai điều nên đổi cho tuần sau, dựa trên số liệu. Mục tiêu chỉ người dùng mới hoàn thành: không tự đánh dấu. Không trách việc chưa xong.',
  ].join('\n')

/** Nhờ Claude dọn Lưu trữ: hỏi Giữ hay Bỏ từng việc nằm lâu (FR-DRIFT-30). */
export const TIDY_PROMPT = [
  'Người dùng muốn dọn Lưu trữ trong Snow Rise.',
  '1. Gọi drift và xem mục toReview: những việc nằm lâu chưa được quyết.',
  '2. Hỏi người dùng Giữ hay Bỏ, mỗi lần vài việc, kèm tên việc và ngăn của nó.',
  '3. Việc họ chọn Giữ: gọi update_task với isKept true. Việc họ chọn Bỏ: gọi update_task với isDeleted true.',
  'Chưa trả lời thì chưa đổi gì. Không tự đoán hộ, không trách việc nằm lâu.',
].join('\n')

/** Lời nhắn của một lịch chạy do người dùng đặt trong Cài đặt. */
export const jobPrompt = (name: string, prompt: string): string =>
  `Lịch chạy «${name}» của người dùng trong Snow Rise tới giờ. Lời nhắn họ đã đặt:\n${prompt}`
