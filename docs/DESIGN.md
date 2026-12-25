# DESIGN: giao diện của mod Snow Rise

Cập nhật: 25/12/2026 (đi cùng mod bản 7)

File này ghi giao diện web của Sunsama đo được tới từng số, và cách mod vẽ lại nó. Sửa giao diện của mod thì làm theo file này; đo thêm được gì thì ghi vào đây trước, rồi mới sửa code.

Chỉ áp dụng cho mod. Hướng hình ảnh của app Windows nằm ở `design/` của repo [snow-rise](https://github.com/tannguyenho/snow-rise) và không đổi vì file này. Đường dẫn `context/` và `docs/product/` trong file này cũng là của repo đó.

## 1. Đo thế nào

- Nguồn: `app.sunsama.com`, giao diện tối, cửa sổ 1317 × 889 px, ngày 25/12/2026.
- Cách đo: đọc kích thước, màu, chữ, viền, bóng mà trình duyệt đã tính cho từng phần tử, rồi so lại bằng ảnh chụp. Mọi số trong cột "Sunsama" là số đọc được, đơn vị px. "14/500" là chữ cỡ 14, độ đậm 500.
- Chỉ mở ra xem: không tạo, sửa, xoá việc nào, không đổi cài đặt nào.
- Không lấy logo, tên, ảnh, câu chữ hay CSS của Sunsama. Chữ trong mod theo `context/GLOSSARY.md`.

Đã xem: Today, This week, Board, Calendar (tuần), Focus, Analytics, Backlog, bốn nghi thức, tìm kiếm và các tab của thanh phải, popup việc, ô thêm việc, mọi menu của popup việc, menu lọc, menu lịch, menu tài khoản, Settings. Phần chưa xem được nằm ở mục 9.

## 2. Vì sao nó nhìn yên

Tám điều rút ra từ số đo. Khi không biết vẽ một thứ mới ra sao thì theo tám điều này.

1. **Ba lớp nền, không hơn.** Khung ngoài gần đen, tấm chính nhạt hơn một chút, thẻ nhạt hơn chút nữa. Chiều sâu đến từ độ sáng của nền.
2. **Thẻ không có viền.** Viền của thẻ cùng màu với thẻ nên không thấy. Rê chuột vào mới hiện một vòng xám mảnh.
3. **Chữ chỉ có ba độ sáng.** Sáng cho thứ đang đọc, vừa cho thứ đi kèm, tối cho thứ chưa có giá trị.
4. **Màu là ngoại lệ.** Màu chỉ nằm ở dấu `#` của channel, cờ ưu tiên, khối trên lịch, và đúng một nút chính trên màn. Chữ thường không bao giờ mang màu của channel.
5. **Một cỡ nút.** Mọi nút trên thanh công cụ cao 24 px, cùng nền, cùng viền, cùng chữ 12/600.
6. **Nhãn nằm trên, giá trị nằm dưới.** Nhãn rất nhỏ, viết hoa; giá trị là thứ bấm được.
7. **Thao tác phụ hiện khi cần.** Icon trống (lịch, cờ, mục tiêu) mờ sẵn trên thẻ; menu và tooltip kèm phím tắt chỉ hiện khi rê hoặc bấm.
8. **Ô nhập không có nút bên cạnh.** Gõ rồi Enter. Ghi chú tự lưu.

## 3. Màu

Tên ở cột "Trong mod" là khoá của `COLOR` trong `hooks/colors.ts`. Không viết mã màu thẳng vào chỗ khác, trừ màu tính ra từ màu channel.

Màu chỉ viết bằng mã `#`. Cần trong suốt thì dùng `COLOR.none` (`#00000000`), không viết `transparent`: app không hiểu tên đó và vẽ viền bằng màu chữ, tức là một vòng trắng quanh phần tử.

### Nền

| Dùng cho | Sunsama | Trong mod |
|---|---|---|
| Khung ngoài, thanh trái | `#08090a` | `nav` |
| Tấm chính | `#131314` | `main` |
| Dải biểu tượng bên phải | `#141415` | `rail` |
| Thẻ, menu, popup, nút trên thanh công cụ | `#212123` | `card` |
| Dòng đang rê trong một thẻ | trắng 5% trên thẻ | `cardHover` `#2C2C2E` |
| Mục đang mở ở thanh trái | `#282828` | `selected` |
| Nút đang bật (Focus, Planned vs. actual) | `#303132` | `on` |
| Dòng đang rê trong menu | `#515153` | `menuHover`; ô đang chọn mà rê vào thì `menuLit` `#626264` |
| Thứ đang bật mà rê vào, vầng quanh vòng đánh dấu | | `lit` `#444446` |
| Nhãn thời lượng | `#3c3c3c` | `badge` |
| Rãnh của thanh tiến độ | `#1f1f1e` | `track` |
| Ô đang bật ở dải phải | xám 20% trên dải | `tile` `#363637` |
| Màn che sau popup | `rgba(78, 73, 90, .6)` | `shade` `#4E495A99`; khi rê `shadeHover` `#352F4391`, để bù lớp trắng 7,5% app phủ lên nút khối ở nền tối |

### Viền và vạch

| Dùng cho | Sunsama | Trong mod |
|---|---|---|
| Viền tấm chính, vạch dưới thanh công cụ, lưới giờ | `#1e1e1e` | `line` |
| Vạch trong thẻ và popup, gạch chân ô tìm | `#282828` | `rule` |
| Viền menu | `#303132` | `edge` |
| Viền nút trên thanh công cụ | `#323232` | `strong` |
| Vòng khi rê vào thẻ, viền tooltip | `#3c3c3c` | `ring` |
| Viền nút lớn (Next) | `#5a5a5a` | `outline` |

### Chữ và biểu tượng

| Dùng cho | Sunsama | Trong mod |
|---|---|---|
| Chữ chính: tên việc, tên ngày, mục trong menu | `#e6e6e6` | `ink` |
| Mục ở thanh trái | `#dcdcdc` | `navInk` |
| Chữ đi kèm: ngày tháng, channel, chữ trên nút, tiêu đề menu | `#a0a0a0` | `soft` |
| Chưa có giá trị, nhãn giờ, biểu tượng trong menu | `#7c7c7c` | `faint` |
| Nút không bấm được | `#505050` | `off` |

### Màu có nghĩa

| Nghĩa | Sunsama | Trong mod |
|---|---|---|
| Đang chọn, hôm nay trên lịch, link | `#2ca7ff` | `accent` |
| Nút chính của màn (Start, Get started), đã xong | `#4dcd7d` | `button`, `green` |
| Vạch giờ hiện tại, đậm 60% | `#f25a43` | `now` |
| Quá hạn, xoá | `#f06358` | `red` |
| Đường "This week" trên biểu đồ | `#7d4dcd` | `chart` |
| Mục tiêu đang mở, ưu tiên Cao | `#a382ff` | `purple` |
| Ưu tiên Gấp | `#eb8063` | trong `model.ts` |
| Ưu tiên Trung bình | cờ rỗng, màu chữ | cờ rỗng, `soft` |
| Ưu tiên Thấp | cờ đặc `#a0a0a0` | trong `model.ts` |
| Nhãn mẹo trong ô thêm việc | `#7069be`, chữ trắng | `tip` |

Công tắc bật là nền `#80c7ff`, viền `#4cb3ff`, nút tròn trắng 12 px; tắt là `#505050`.

### Channel và sáu ngăn Lưu trữ

Channel mặc định của Sunsama: `#ffb74d` (work), `#90a4ae` (personal), `#c8c8c8` (chưa gắn).

Ngăn Lưu trữ, từ gần tới xa: `#74b077`, `#aed580`, `#ffd451`, `#ffbd4d`, `#90a4ae`, `#7e7e7e`. Mod có thêm ngăn Nháp ở đầu và không có ngăn "Never": Nháp dùng `#c8c8c8`, năm ngăn sau dùng năm màu đầu.

### Khối trên lịch

Nền khối là màu channel pha 24% lên `#212123`, chữ là đúng màu channel (đo: nền `#574229`, chữ `#ffb74d`). Viền `#050505` để hai khối cạnh nhau tách ra.

| Loại khối trong mod | Nền | Chữ |
|---|---|---|
| Timebox đã đặt, sự kiện Google | pha 24% | màu channel hay màu lịch |
| Giờ dự kiến, chưa đặt | pha 12%, viền pha 30% | màu channel |
| Đã xong, ngày đã qua | pha 10% | `faint` |

### Tương phản

Đo theo WCAG trên nền thẻ `#212123`: `ink` 12,9; `soft` 6,1; `faint` 3,8. `faint` không đủ 4,5 nên chỉ dùng cho chữ phụ và chỗ trống, không dùng cho nội dung phải đọc. Chữ trắng trên nút xanh lá chỉ đạt 2,0: đây là chỗ mod giữ đúng Sunsama theo yêu cầu của người dùng, app Windows không theo.

## 4. Chữ

Sunsama dùng Avenir. Mod không đổi được phông: chữ là phông của app Claude, và chỉ có năm cỡ: `caption` 12, `footnote` 13, `body` 14, `heading` 15, `title` 22. `footnote` to hơn `caption`, nên cỡ nhỏ nhất là `caption` và mod không dùng `footnote`. Bảng dưới là cỡ gần nhất.

| Vai trò | Sunsama | `Text` trong mod |
|---|---|---|
| Tên việc ở Focus | 32/600 | `title`, `bold` |
| Tên trong popup việc | 24/500 | `title`, `medium` |
| Số lớn ở Analytics | 24/600 | `title`, `semibold` |
| Tên ngày, tên màn | 20/600 | `title`, `semibold` |
| Tên không gian, tên một khối lớn | 16/600 | `heading`, `semibold` |
| Tên việc trên thẻ, mục menu, mục thanh trái | 14/500 | `body`, `medium` |
| Ngày tháng dưới tên ngày | 14/500 | `body`, `medium`, `soft` |
| Chữ trên nút 24 px | 12/600 | `caption`, `semibold` |
| Channel, phím tắt trong menu, chú thích | 12/500 | `caption`, `medium` |
| Tiêu đề menu ("Move:") | 12/400 | `caption` |
| Giờ dự kiến cạnh thẻ | 11/500 | `caption`, `medium` |
| Nhãn nhóm viết hoa, nhãn thời lượng, nhãn giờ | 10/600, giãn 0,6 | `caption`, `semibold` |
| Nhãn trên một giá trị (CHANNEL, START) | 8/500, viết hoa, giãn 0,5 | `caption`, `faint` |

Số đổi theo thời gian và số xếp thành cột thì đặt `tabular`.

## 5. Khoảng cách, góc, bóng

### Đổi đơn vị

Mod đo bằng ô chữ. Quy đổi đang dùng, lấy từ hình mô phỏng:

| Trong mod | Bằng | Ví dụ |
|---|---|---|
| Bề ngang 1 (`width`, `left`, `paddingX`, `gap` hàng ngang) | 7,6 px | 240 px = 31,6 |
| Chiều cao 1 (`height`, `top`) | 20 px | 34 px = 1,7; 66 px = 3,3 |
| `paddingY`, `gap` hàng dọc 1 | 10 px | 4 px = 0,4 |

### Số hay dùng

| Chỗ | Sunsama |
|---|---|
| Tấm chính cách mép cửa sổ | 8 |
| Thanh trái | rộng 208; mục 176 × 28, cách nhau 2 |
| Thanh công cụ | cao 44, nút 24, cách nhau 10 |
| Thẻ | đệm 12, cách nhau 8 đến 10 |
| Dòng thêm việc | cao 34 |
| Mục trong menu | cao 28, đệm 4 và 15, biểu tượng cách chữ 8 |
| Thẻ số liệu | đệm 14 và 16 |
| Popup việc | hàng đầu đệm 20, chữ thụt 60 |

### Góc

| Bán kính | Dùng cho |
|---|---|
| 4 | thẻ, nút, menu, tooltip, nhãn thời lượng, khối trên lịch |
| 6 | khối số liệu ở cột phải |
| 8 | tấm chính, ô thêm việc |
| 10 | popup việc, ô đang bật ở dải phải |
| tròn | ngày hôm nay, ngày đang chọn, công tắc, ảnh người dùng |

Mod không chọn được bán kính tuỳ ý. Trên app desktop, góc bo đi theo `borderStyle`: `round` bo 12 px, tên khác bo 8 px, không có viền thì vuông. Vì vậy có hai hằng trong `colors.ts`:

- `CORNER` (8 px): thẻ, nút, menu, popup, tấm chính, khối trên lịch.
- `CIRCLE` (12 px): thứ cao tới 24 px cần thành hình tròn, như vòng đánh dấu, ngày hôm nay, công tắc, thanh tiến độ.

Phần tử không cần viền thấy được thì đặt màu viền trùng màu nền của nó. Đường lưới phải thẳng thì vẽ bằng một `Box` mảnh, không dùng viền. Nhãn thời lượng ngoài vùng kéo thả vẽ bằng `Svg` nên đúng góc 4.

### Bóng

| Chỗ | Sunsama | Mod |
|---|---|---|
| Thẻ | `1px 2px 4px`, đen 90% | Không vẽ được bóng. Tách thẻ bằng độ sáng nền và khoảng cách |
| Menu | `0 4px 8px`, đen 80% | Viền `edge` |
| Ô thêm việc | `0 10px 50px`, đen 99% | Màn che phía sau |
| Popup việc | `0 3px 10px`, đen 40% | Màn che phía sau |

## 6. Biểu tượng

Sunsama dùng Font Awesome: nét thường (regular) 14 px ở thanh trái và menu, 12 px trên nút và thẻ, nét mảnh (light) cho vòng đánh dấu và ô thêm việc, đặc (solid) cho cờ đã đặt và dấu cộng.

Mod dùng [Solar Icon Set](https://github.com/480-Design/Solar-Icon-Set) của 480 Design, người dùng chọn. Kiểu Linear cho mọi biểu tượng: khung 24 × 24, nét 1,5. Kiểu Bold chỉ cho cờ đã đặt ưu tiên và hình ▶ trên nút xanh lá. Cỡ hiện: 16 ở thanh trái và menu, 14 trên nút, 12 đến 13 trên thẻ.

| Ý | Tên trong Solar | | Ý | Tên trong Solar |
|---|---|---|---|---|
| Hôm nay | Home 2 | | Bộ lọc | Sort |
| Tuần này, mục tiêu | Target | | Ưu tiên | Flag |
| Bảng | Chart Square | | Kế hoạch, giờ | Clock Circle |
| Lịch, ngày | Calendar | | Hạn chót | Calendar Mark |
| Tập trung | Cup Hot | | Vị trí trong danh sách | Sort Vertical |
| Số liệu | Graph Up | | Subtask trong menu | Checklist Minimalistic |
| Lập kế hoạch ngày | Sun 2 | | Thao tác khác | Menu Dots |
| Tổng kết ngày | Moon | | Tìm kiếm | Magnifer |
| Lập kế hoạch tuần | Clipboard List | | Hiện lịch | Eye |
| Nhìn lại tuần | Notebook | | Hoàn tác | Undo Left Round |
| Lưu trữ | Archive | | PiP | PIP |
| Thùng rác, xoá | Trash Bin Minimalistic | | Mở rộng, thu lại | Maximize, Minimize |
| Cài đặt | Settings | | Nhờ Claude | Bolt |

- **Thêm một biểu tượng:** lấy từ bộ này, cùng kiểu Linear, bỏ vào bảng `OUTLINE` trong `hooks/icons.ts`. Không trộn bộ khác.
- **Bốn hình do mod vẽ:** dấu cộng, dấu tick, dấu ×, dấu `#`. Solar chỉ có ba hình đầu ở dạng nằm trong khung, và không có dấu `#`.
- **Vùng kéo thả cũng dùng bộ này** (thẻ ở Hôm nay, Bảng, Lưu trữ, thanh phải và cả Lịch). Không dùng ký tự thay biểu tượng: ký tự mảnh, lệch tâm và mỗi máy một kiểu. Ở đây biểu tượng không được nằm trong nút: vẽ nó ở dưới, đặt nút trong suốt lên trên (`cover`, `spotButton`, `iconButton`).
- **Giấy phép:** CC BY 4.0, tức là phải ghi tên tác giả, dẫn giấy phép và nói đã đổi gì. Repo gốc không có file LICENSE; giấy phép này theo trang danh mục Iconify. `hooks/icons.ts` và `quick/quick.ps1` đã ghi. Đưa mod ra ngoài thì giữ hai chỗ đó.
- **Đã đổi so với bản gốc:** gộp các nét, làm tròn toạ độ còn một chữ số lẻ, bo tròn mọi đầu nét, đổi màu.

## 7. Từng element

Mỗi mục: số đo của Sunsama, rồi cách mod vẽ. Tên hàm trong ngoặc là chỗ sửa.

### 7.1 Khung app (`appFrame`)

- Sunsama: thanh trái nằm thẳng trên khung `#08090a`. Tấm chính bắt đầu ở x = 208, cách ba mép còn lại 8 px, nền `#131314`, viền `#1e1e1e`, góc 8. Dải biểu tượng bên phải nằm trong tấm chính.
- Mod: y như vậy khi pane rộng. Pane dưới 80 cột thì tấm chính sát mép, không viền.

### 7.2 Thanh trái (`navigation`)

- Sunsama: tên không gian 16/600 `#a0a0a0`, nút thu gọn chỉ hiện khi rê. Mục 28 px, biểu tượng 14 px `#a0a0a0`, chữ `#dcdcdc`. Mục đang mở có nền `#282828`, chữ không đổi màu, không vạch màu. Nghi thức đã làm: chữ và biểu tượng `#7c7c7c`, dấu tick 10 px ở cuối. Nhãn nhóm 10/600 viết hoa, cách nhóm trên khoảng 25 px.
- Mod: như trên; nút thu gọn luôn hiện. Khi thu gọn: rộng 53, mỗi ô 40 × 34, biểu tượng phóng lên 20 px vì không còn chữ đi kèm; rê vào thì tooltip hiện bên phải.

### 7.3 Thanh công cụ (`toolbar`)

- Sunsama: cao 44, vạch `#1e1e1e` bên dưới, chỉ rộng bằng vùng chính; phần trên thanh phải là đầu của thanh phải (7.18). Trái: ‹ › (23 × 24), nút ngày có biểu tượng lịch, nút lọc. Phải: nút của riêng màn đó. Không có chữ trần nào bấm được: thứ gì bấm được đều có khung.
- Nút ngày nói đang xem lúc nào ("This week", "Dec 2026"). Bấm thì mở menu: về hôm nay, rồi lịch chọn ngày.
- Mod: như trên. Thứ tự: ‹ ›, nút ngày, lọc, lịch hiện ra | hoàn tác, kiểu xem, thêm việc, PiP, mở rộng. Ba nút cuối chỉ có biểu tượng. Chữ của nút ngày theo `docs/product/features/bang-va-lich.md` mục 3.8, riêng Tháng luôn ghi "Tháng 12, 2026" vì trong lưới không còn dòng tên tháng.

### 7.4 Nút

| Loại | Sunsama | Mod |
|---|---|---|
| Nút khung | cao 24, nền `#212123`, viền `#323232`, góc 4, đệm ngang 6, chữ 12/600 `#a0a0a0`, biểu tượng 12 cách chữ 4 | `textButton`, `chipButton` (chỉ biểu tượng), `dropdown` có `look` là `chip` |
| Đang bật | nền `#303132`, chữ `#e6e6e6` | `isOn` |
| Nút trần | biểu tượng 13 đến 14 px, rê vào thì nền tối hơn | `iconButton`: đóng, ba chấm, ‹ › trong lịch nhỏ; rê vào thì nền sáng hơn (7.29) |
| Nút chính nhỏ | 70 × 26, nền `#4dcd7d`, chữ trắng 10/600 viết hoa | `textButton` có `isPrimary`; chữ 12/600, không viết hoa |
| Nút bắt đầu trong popup | 70 × 26, không nền, viền `#282828`, chữ 10/600 viết hoa `#7c7c7c` | `startButton` |
| Nút lớn của nghi thức | cao 36, rộng hết cột trái, nền `#212123`, viền `#5a5a5a`, chữ 14/500 ở giữa | `bigButton` |
| Nút lớn chính | như trên, nền và viền `#4dcd7d` | `bigButton` có `isPrimary` |
| Nút link | 12/500 `#2ca7ff`, không khung | mục cuối menu |

Mỗi màn có nhiều nhất một nút xanh lá.

Chữ bấm được (tên việc, tên mục tiêu, "Thêm subtask", ghi chú) vẽ bằng `textPress`. Rê vào thì hiện nền ôm quanh chữ, nên chữ có đệm ngang 6 px mỗi bên, bù bằng lề âm để chữ vẫn thẳng hàng với thứ trên dưới nó.

### 7.5 Dòng thêm việc (`addButton`, `addRow`)

- Sunsama: cao 34, nền thẻ, dấu cộng 12 px `#7c7c7c`, chữ 14/500 đậm 65%. Bên phải là nhãn tổng thời lượng của ngày. Ngày đã qua: cả dòng mờ 50%.
- Mod: như trên. Ngày đã qua thì không bấm được.

### 7.6 Thẻ việc, dạng rộng (`cardBody`, `taskCard`)

Dùng ở Hôm nay và nơi cột rộng từ 46 cột.

- Sunsama: 490 × 66. Hàng một: vòng đánh dấu 16 px, tên 14/500, nhãn thời lượng. Hàng hai thụt thẳng tên: ba biểu tượng 12 px `#7c7c7c` (lịch, cờ, mục tiêu), channel ở cuối phải. Giờ dự kiến 11/500 `#7c7c7c` nằm ngoài thẻ, bên trái. Rê vào: vòng `#3c3c3c`, giờ sáng lên `#a0a0a0`, nhãn thời lượng đổi thành "▶ thực tế / kế hoạch".
- Mod: cùng hai hàng. Hàng hai hiện giá trị đã đặt (cờ kèm tên mức, hạn chót, subtask, mục tiêu); không vẽ biểu tượng trống, vì trong mod thuộc tính sửa ở popup. Khoảng hở trên và dưới nội dung bằng nhau, 11 px. Rê vào thì hiện vòng, và nhãn thời lượng thành nút "▶ 30p".
- Bấm chỗ nào trên thẻ cũng mở việc, trừ vòng đánh dấu và nút ▶. Đúng cả khi vùng kéo thả không chạy và mod vẽ thẻ thường.

### 7.7 Thẻ việc, dạng hẹp (`cardBody`)

Dùng ở Bảng và thanh phải.

- Sunsama: rộng 252, đệm 12. Hàng một: giờ dự kiến 10/600 `#a0a0a0` bên trái, nhãn thời lượng bên phải. Hàng hai: tên. Hàng ba: vòng đánh dấu, channel bên phải.
- Mod: như vậy, thêm một hàng thuộc tính giữa tên và hàng cuối khi việc có thuộc tính. Việc không có giờ thì tên lên hàng một.

### 7.8 Nhãn thời lượng (`timeChip`, `time`)

- Sunsama: cao 18, nền `#3c3c3c`, góc 4, đệm 2 và 4, chữ 10/600 `#a0a0a0`, dạng `0:10`.
- Mod: như vậy, dạng `30p`, `1g30`. Timer đang chạy: nền xanh lá pha 30%, chữ xanh lá.

### 7.9 Vòng đánh dấu (`checkCircle`)

- Sunsama: vòng nét mảnh `#7c7c7c`, dấu tick mờ bên trong; 16 px trên thẻ, 20 px ở popup và Focus.
- Mod: như vậy, vẽ bằng `Svg` ở mọi chỗ, vòng và tick cùng màu, tâm vòng thẳng với giữa dòng tên. Đã xong thì vòng tô `green`, tick trắng, tên gạch ngang và chuyển `faint`.

### 7.10 Channel

- Sunsama: dấu `#` 12 px màu channel, tên 12/500 `#a0a0a0`. Không bao giờ là một chấm tròn, trừ lịch bên ngoài.
- Mod: `#` cho channel ở mọi chỗ, kể cả menu và Cài đặt. Chấm tròn chỉ dùng cho lịch Google.

### 7.11 Menu (`menuBox`, `menuItem`)

- Sunsama: nền thẻ, viền `#303132`, góc 4, đệm trên dưới 5, mục chạy sát hai mép. Hàng đầu là câu nói menu làm gì, 12/400 `#a0a0a0`. Mục cao 28, đệm ngang 15; biểu tượng 14; phím tắt 12/500 `#a0a0a0` ở cuối. Rê vào: nền `#515153` hết bề ngang. Mục đang chọn có dấu tick 14 px màu chữ ở cuối. Vạch chia `#282828`. Mục quản lý ở cuối là link xanh. Rộng: ưu tiên 160, thao tác 220, channel và ngày 240, sự kiện 140.
- Mod: như trên, trừ phím tắt ở cuối mục: phím trong pane không chạy khi popup đang mở, nên không ghi ra. Mở ngay dưới nút, cách 4 px.
- Kế hoạch (`planMenu`) là danh sách dọc từ `5p` tới `8g`, mỗi hàng một mức, dấu tick ở mức đang chọn. Không xếp thành lưới ô.
- Mục xoá trong Sunsama không có màu đỏ. Mod theo: đỏ chỉ còn ở chữ báo lỗi và quá hạn.

### 7.12 Ô chọn ngày (`monthPicker`, `placeMenu`)

- Sunsama: rộng 240. Trên: "Move:" với bốn mục nhanh kèm phím tắt, vạch chia, rồi "Start date:" và lịch tháng. Tên tháng 14/600 ở giữa, ‹ › hai bên; tên thứ 10/500 viết hoa `#7c7c7c`; ngày 12/500 trong ô 24 × 24, hàng cách nhau 30; ngày của tháng khác `#7c7c7c`; ngày đang chọn là vòng tròn đặc `#2ca7ff`, chữ trắng 600.
- Mod: cùng thứ tự: "Chuyển tới:" với ba mục ngày, vạch, sáu ngăn Lưu trữ xếp hai cột, vạch, rồi lịch. Pane hẹp cũng xếp dọc như vậy.

### 7.13 Tooltip (`withTip`)

- Sunsama: nền `#212123`, viền `#3c3c3c`, góc 4, đệm 4 và 8, chữ 12/500 `#a0a0a0`; phím tắt nằm trong ô nhỏ `#282828` góc 4. Hiện dưới nút; ở thanh trái và dải phải thì hiện bên cạnh.
- Mod: có ở mọi nút chỉ có biểu tượng.

### 7.14 Popup việc (`taskPopup`)

- Sunsama: 670 rộng, cao gần hết cửa sổ, cách mép trên 36, góc 10. Hàng đầu: channel bên trái có nhãn nhỏ trên đầu; bên phải là ưu tiên, ngày (có nhãn), hạn, subtask, ba chấm, mở rộng, đóng; chữ 13/500, thứ đã đặt thì sáng, chưa đặt thì `#7c7c7c`; nút đang mở menu có nền tối `#141415`. Hàng tên: vòng 20 px, tên 24/500, nút bắt đầu, hai cột Actual và Planned có nhãn nhỏ. Ghi chú 14/500 thụt 60, cao ít nhất 100. Vạch `#282828`. Bình luận. Nhật ký 12/500 có chấm 6 px.
- Mod: như trên, trừ bình luận (mod không có người thứ hai) và nút mở rộng (pane đã có nút đó). Tên và ghi chú là chữ trơn, bấm vào thì gõ được ngay tại chỗ (mục 7.26), tự lưu, không có nút.

Bấm vào màn che thì đóng popup. Màn che là một nút phủ cả pane, và rê chuột vào thì không đổi sắc.

### 7.15 Ô thêm việc (`addTaskPopup`)

- Sunsama: 580 × 112, góc 8, bóng lớn, mở ngay tại chỗ bấm. Chữ gõ 18/500, đệm 20. Hàng dưới: mẹo bên trái (nhãn tím `#7069be` 10/600), bên phải là ngày (sáng), thời lượng, channel, mục tiêu, ưu tiên, vị trí (`#7c7c7c` khi chưa đặt), cách nhau khoảng 28.
- Mod: cùng hàng dưới, cùng thứ tự, dồn về bên phải. Không có mẹo và không có nút "Thêm tiếp": người dùng bỏ. Popup thêm mục tiêu cũng vậy. Ô gõ theo mục 7.26. Mở ở giữa pane vì có màn che.
- Cửa sổ thêm việc nhanh (`quick/quick.ps1`) cùng hình dáng. Menu của nó có hàng đầu là câu nói menu làm gì, mục đang chọn có dấu tick, thanh cuộn mảnh nền tối.

### 7.16 Lịch theo giờ (`grid`, `hoursHead`, `blockBox`, `nowLine`)

Đo lại ngày 25/12/2026, kiểu xem Tuần.

- Sunsama, khung: lưới chạy sát bốn mép, không có lề. Đầu cột cao 80, dưới cùng có vạch chạy suốt; vạch dọc giữa các ngày bắt đầu từ mép trên cùng. Cột giờ rộng 48, trong đầu cột là nút phóng: `+`, `1x`, `−`.
- Đầu một ngày: tên thứ 10/600 viết hoa ở 12 px từ trên và từ trái; ngày 20/500 ngay dưới; hôm nay là vòng tròn đặc `#2ca7ff` 30 px, chữ trắng 600. Ngày đã qua `#7c7c7c`. Sự kiện cả ngày nằm dưới số ngày, trong đầu cột.
- Lưới của Sunsama: một giờ 48 px ở 1x, 96 ở 2x, 144 ở 3x. Vạch `#1e1e1e` mỗi giờ. Nhãn giờ 10/600 `#7c7c7c`, giữa nhãn nằm đúng vạch.
- Hai đầu giờ làm việc: đường răng cưa cao 7, mỗi răng 10 px, đậm 60%. Hôm nay `#7c7c7c`, ngày tới `#3c3c3c`, ngày đã qua không có.
- Khối: 92% bề ngang cột, chữ 12/600 dòng 17, đệm ngang 5, tên tự xuống hàng cho tới hết khối. Việc chưa đặt giờ có thêm chấm `rgba(255,255,150,.25)` cách nhau 7 px. Vạch bây giờ dày 2, đậm 60%.
- Kiểu xem: One day, Three days, Weekdays, Week, Month.
- Kéo và co, xem từ video người dùng quay ngày 25/12/2026: kéo thân khối thì chỗ cũ mờ đi, khối ở chỗ mới hiện giờ mới ("15:50 - 16:35"); rê vào mép dưới thì con trỏ đổi, co thì khối hiện giờ mới ("16:25 - 18:25"). Khối dự kiến thả xuống thành khối đặc. Lưới lấp đầy thanh phải xuống tới 24:00.
- Mod: như trên. Trục giờ bắt đầu một giờ trước giờ làm, hay sớm hơn nếu có việc, vì pane cuộn cả trang chứ không cuộn riêng lưới; cũng vì thế đầu cột trôi theo khi cuộn. Khối đã đặt giờ có thêm dòng giờ nếu còn chỗ (FR-BL-26). Không tô tối ngoài giờ làm việc.
- Mod, chiều cao một giờ: ở 1x chia đều phần màn còn lại, nên vạch 24:00 nằm sát đáy; 2x và 3x nhân từ đó. Thấp nhất 28 px, thấp nữa thì khối 30 phút không còn chỗ cho tên, khi đó pane cuộn.
- Mod, kéo và co: rê 4 px là bắt đầu kéo, đi theo bậc 5 phút. Khối ở giờ mới nền pha 40%, viền màu channel, chữ `ink` 600, luôn có giờ mới; khối cũ mờ còn 6%. Vùng nắm để đổi độ dài nằm vắt qua đáy khối: tới 8 px bên trong (không quá 28% chiều cao, để phần còn lại vẫn là thân) và 6 px bên dưới, trừ chỗ có khối khác. Rê vào khối thì hiện vạch nắm 20 × 2 ở đáy; rê đúng vào vùng nắm thì vạch dài hết khối, dày 4, màu `ink` và vắt đúng trên đáy khối, vì mod không đổi được hình con trỏ. Khối "đã làm" (bản ghi thời gian) không kéo được. Vạch bây giờ nằm dưới các khối.

### 7.17 Lịch tháng (`cellBox`, `rowBox`)

Đo ngày 25/12/2026.

- Sunsama: sát bốn mép, không có dòng tên tháng. Hàng tên thứ cao 22, chữ 10/600 `#a0a0a0` ở giữa cột. Các tuần chia đều phần còn lại, vừa đúng một màn hình. Vạch `#1e1e1e` ở mép phải và mép dưới mỗi ô, vạch dọc chạy lên hết hàng tên thứ. Số ngày 12/600 ở giữa, cách mép trên 4; đã qua `#7c7c7c`, hôm nay và ngày tới `#a0a0a0`, hôm nay là vòng tròn đặc 22 px chữ trắng. Ô của tháng bên cạnh không khác gì. Chỉ hiện sự kiện, không hiện việc.
- Mod: như trên, thêm việc trong ô vì đặc tả muốn vậy (FR-BL-36): chữ trơn có dấu `#` màu channel; sự kiện có nền pha như khối trên lịch. Số ngày của tháng bên cạnh nhạt (FR-BL-35). Bấm số ngày thì mở kiểu xem Ngày.

### 7.18 Dải phải và thanh phải (`rail`, `sideHeader`, `panelHead`)

Đo lại ngày 25/12/2026.

- Sunsama, dải: rộng 48, nền `#141415`, vạch trái. Trên cùng, ngang hàng thanh công cụ, là nút » đóng cả thanh. Các biểu tượng 14 px `#a0a0a0` cách nhau 48. Đang mở: ô 32 × 32 góc 10 nền sáng, biểu tượng sáng; riêng mục tiêu thì tím.
- Sunsama, thanh: rộng 272, vạch trái chạy hết chiều cao. Có đầu riêng cao 44, vạch dưới liền với vạch của thanh công cụ. Thẻ cách mép 10; tên và thanh tiến độ cách mép 20.
- Sunsama, tách khỏi vùng chính: nền hai bên gần như trùng nhau (`#131314` và `#141415`), nên thứ phân tách là vạch trái `#1e1e1e` và bóng đổ sang trái, đen 80%, lệch −1, nhoè 10.

| Tab | Đầu thanh | Bên dưới |
|---|---|---|
| Việc | nút Filter | thứ 20/600, ngày 14/500, thanh tiến độ, dòng thêm việc có ô tổng giờ, thẻ hẹp |
| Mục tiêu | chữ "Objectives" 12/600 `#a0a0a0` | "Weekly objectives", khoảng ngày kèm ‹ ›, thanh tiến độ, dòng thêm mục tiêu |
| Backlog | nút chọn nhóm, nút mở màn Backlog | "Backlog", hai nút lọc 29 × 24 (`#`, ưu tiên), rồi từng ngăn: vòng tròn chữ cái 16, tên 13/600, dấu cộng; ngăn trống cao 78 |
| Search | chữ "Search" | ô tìm có kính lúp và vạch dưới, hàng nút lọc, kết quả là dòng cao 70 ngăn bằng vạch: tên, rồi channel và ngày |

- Mod: như trên, rộng 36 cột (274 px). Tab Việc cũng có ‹ › cạnh ngày (FR-BL-20). Trên màn Lịch, nút lọc nằm ở đầu tab Việc như Sunsama; tab khác đang mở thì nó về thanh công cụ. Tab Lịch (ở Hôm nay, Bảng, Lưu trữ) có nút Hiện lịch ở đầu thanh và lưới sát mép như 7.16.
- Mod, tách khỏi vùng chính: nền `rail`, vạch `line`, và `sideShade`, một dải chuyển từ trong suốt sang đen 70% rộng 16 px, đè lên mép phải vùng chính. Hơi đậm hơn bản gốc để nhìn ra ngay. Có ở mọi tab, ở đầu thanh, và ở cả thẻ thường.
- Nút » nhớ tab mở gần nhất: bấm « thì mở lại đúng tab đó.
- Không làm: tab Archive (việc dồn nhiều ngày) và tab tích hợp. Snow Rise không có hai thứ đó.

### 7.19 Mục tiêu

- Sunsama: ở Today là cột chữ trơn bên trái, bắt đầu ngang hàng với dòng thêm việc: nhãn 10/600 viết hoa, từng dòng có hồng tâm 12 px, cuối là dòng cộng. Không có thẻ. Ở This week là cột 623 px với dòng thêm 34 px.
- Mod: Hôm nay theo cột chữ trơn đó. Tuần này là thẻ có việc bên trong. Màu hồng tâm nói trạng thái: `purple` đang làm, `soft` mới, `green` xong.

### 7.20 Khối số liệu (`panel`, `tile`)

- Sunsama: nền thẻ, góc 4 đến 6, không viền. Khối ở This week: nhãn 10/600 viết hoa `#7c7c7c`, số 20/600, chữ kèm 14/500 `#a0a0a0`. Khối ở Analytics: nhãn 11/600 viết hoa `#a0a0a0`, số 24/600, chú thích 12/500. Khối lớn: tên 16/600, chú thích 12/500, đệm 20.
- Mod: như trên.

### 7.21 Ngăn Lưu trữ (`laneHead`)

- Sunsama, màn Backlog: mỗi ngăn là một khối rộng 757; đầu ngăn cao 40 gồm chữ cái trong vòng tròn 16 px, tên 14/600, dấu cộng cuối hàng; vạch; rồi dòng "Add task" cao 40, chữ `#7c7c7c`. Ngăn cách nhau 8. Ở thanh phải: chỉ có tên 13/600, không khối.
- Mod: đầu ngăn như trên, thêm mũi tên thu gọn. Không có dòng "Thêm việc" dưới từng ngăn: dấu cộng ở đầu ngăn làm việc đó.

### 7.22 Nghi thức (`ritual`)

- Sunsama: cột trái 264 px gồm tên 20/600, một câu 14/500 `#a0a0a0`, nội dung phụ, rồi nút lớn. Phần còn lại là danh sách hay cột ngày để làm việc luôn.
- Mod: cùng bố cục cho cả bốn nghi thức. Pane hẹp thì cột trái nằm trên.

### 7.23 Tập trung (`focusScreen`)

- Sunsama: cả tấm chính đổi sang nền thẻ `#212123`. Vòng 20 px, tên 32/600; phải là Actual, Planned (nhãn 8, số 24/500) và nút START xanh lá. Dưới tên: dòng thêm subtask 16/500, rồi ghi chú. Không khung, không thanh tiến độ.
- Mod: như trên. Nhãn "Thực tế" và "Kế hoạch" có dấu ⌄ và là chỗ bấm để sửa số ngay dưới nó. Khi đang chạy: số Thực tế chạy từng giây màu xanh lá, nút thành "Dừng" kiểu nút khung, thêm "Nghỉ 5 phút". Dưới ghi chú có "Tiếp theo": việc kế tiếp trong ngày.

### 7.24 Cài đặt (`settingsScreen`)

Đo lại ngày 25/12/2026.

- Sunsama, thanh trái: rộng 239. Đầu là "← Return to workspace" 16/600. Các nhóm có nhãn 13/500 `#a0a0a0`; mỗi mục cao 30, chữ 13/500, đệm trái 14; mục đang mở có nền xám và vạch 2 px ở mép trái.
- Sunsama, phần chính: một cột 640 px ở giữa, tên mục 24/500. Mỗi dòng: tên 14/600, câu mô tả 14/500 `#a0a0a0`, điều khiển ở cuối phải, đệm trên dưới 24, vạch `#282828` giữa các dòng. Hộp chọn cao 30, viền `#303132`, không nền, có dấu ⌄. Công tắc 38 × 18, bật `#80c7ff`, tắt `#505050`.
- Mod: thanh mục 24 cột ở bên trái, cách phần chính 6 cột; mỗi mục cao 30 px, có biểu tượng, mục đang mở có nền `selected`, không có vạch ở mép. Mỗi lần mở một mục; pane hẹp hơn 72 cột thì thanh mục thành một hàng nút tự xuống hàng ở trên. Không có câu mô tả: người dùng không muốn chữ giải thích.
- Nhóm và mục: **Kế hoạch** (Lịch làm việc, Việc mới, Lịch Google, Channel), **Tập trung** (Tập trung, Thông báo), **Hệ thống** (Phím tắt và cửa sổ, Claude, Dữ liệu).
- Dòng đang tắt: các ô của dòng mờ đi, vẫn hiện giá trị cũ, không bấm được (FR-TB-37). Bật lại là dùng tiếp giá trị đó.

### 7.25 Thông báo trong pane (`toastLayer`)

Chưa gặp cái nào của Sunsama khi đo. Mod dùng nền thẻ, viền `ring`, chữ 14/500, nút khung.

### 7.26 Ô nhập (`textField`)

- Sunsama: không có khung. Tên việc, ghi chú, ô thêm việc là chữ nằm thẳng trên nền popup `#212123`; focus thì chỉ có con trỏ, không viền, không quầng sáng. Chữ gợi ý `#7c7c7c`. Riêng ô tìm có một gạch chân `#282828`.
- Mod: giống vậy. Ô của app là một khối `#2c2c2e` (nền thẻ cộng 5% trắng), bo 8 px, viền 1 px sát mép trong khi rê, vòng xanh 1 px và quầng 6 px bên ngoài khi focus. Mod không đổi được các thứ đó, nên `textField` làm hai việc:
  - Đặt ô trong một `Box` cắt phần tràn (`overflow="hidden"`), ô lệch ra ngoài mỗi cạnh vài pixel. Viền và vòng nằm ở mép nên bị cắt hết, và chữ thẳng hàng với chữ trơn.
  - Lót dưới ô màu `under(nền)`, tối hơn nền đúng phần app phủ sáng, nên ghép lại ra đúng màu nền.
- Ô luôn là loại nhiều dòng (`rows` từ 2), kể cả khi chỉ để lộ một dòng: ô một dòng của app chỉ rộng 183 px, không giãn được. Enter vẫn là lưu.
- Ô cao dần theo chữ: tên tối đa 4 dòng, ghi chú từ 5 tới 14 dòng, quá nữa thì cuộn trong ô.
- Chữ đang gõ là 14 px, nên tên việc nhỏ lại khi sửa: app không cho đổi cỡ chữ trong ô.
- Màu lót tính cho app ở nền tối. App ở nền sáng thì ô phủ màu khác, chưa thử.
- Có gạch chân `rule`: ô tìm, tên lịch chạy. Ô nhờ Claude ở hai màn lập kế hoạch nằm trên một thẻ `card`.
- Không đặt `Input` trực tiếp ở đâu khác; có một test canh việc này.

### 7.27 Cửa sổ PiP (`pip/pip.ps1`)

Đo từ ảnh người dùng gửi ngày 25/12/2026. Hành vi theo `docs/product/features/tap-trung.md` mục 3.13.

- Sunsama: thẻ 222 × 52, viền `#3a3b3d`, góc khoảng 8. Hai dòng: tên 14/600; dưới là `0:01:44 / 0:30` cỡ 13, phần đã làm `#4dcd7d` khi đang chạy, `#a0a0a0` khi dừng, phần kế hoạch luôn xám. Cuối thẻ là một ô 36 px có vạch ngăn `#28292b`: ⏸ khi đang chạy, ▶ khi dừng. Vạch tiến độ cao 4 px sát mép dưới, cắt theo góc thẻ. Rê vào thì thêm ba ô đè lên chữ: cài đặt, ẩn, xong; ô đang rê có nền `#515153`, biểu tượng sáng. Tooltip nền tối, viền xám.
- Mod: như trên, biểu tượng Solar. Không có dòng trạng thái: màu chữ và hình nút đã nói. Bấm vào thân thẻ thì cửa sổ Claude lên trước ở màn Tập trung; kéo thì dời chỗ.
- Nút hình ⏸ có tên là "Dừng": Snow Rise không có trạng thái tạm dừng. Dừng xong thẻ vẫn giữ việc vừa chạy, có ▶.
- Khác đặc tả: chưa có "Nghỉ 5 phút" trong các ô khi rê vào, vì mẫu không có; nút đó ở màn Tập trung.

### 7.28 Số liệu (`statsScreen`)

Đo ngày 25/12/2026, trang Analytics.

- Sunsama, đầu trang: nội dung rộng nhất 1125, tên 20/600, câu phụ 14/500 `#a0a0a0`. Hàng điều khiển: nút 24 px, chữ 12/600, cách nhau 8. Nút khoảng ngày có biểu tượng lịch, mở bảng 240 px gồm This week, Last week, This month, Last month, This quarter rồi lịch tháng để chọn khoảng riêng; cạnh đó là ‹ › và Today. Hàng dưới là ba bộ lọc (channel, ưu tiên, loại việc) và Export CSV ở cuối phải.
- Sunsama, bốn thẻ số, cách nhau 12: Time tracked, Planned time, Daily average, Tasks completed.
- Sunsama, khối Daily breakdown: nút hai nấc "Tracked time | Planned vs. actual", menu tô màu theo, menu lớp phủ; biểu đồ cao 245, cột chồng theo màu, kế hoạch là vạch đứt; dưới là chú giải và bảng từng ngày mở ra được.
- Sunsama, lưới dưới, cách nhau 20: Time by channel (vòng tròn 147 px và bảng Channel, Planned, Actual, Share, hàng cao 42) và Time by objective (thanh tím 3 px dưới tên). Cuối trang là so kế hoạch với thực tế theo cỡ việc.
- Mod: cùng bố cục, bốn thẻ số rộng bằng nhau, pane hẹp hơn 72 cột thì hai thẻ một hàng. ‹ › và nút khoảng ngày nằm ở thanh công cụ như mọi màn khác; bộ lọc, "Cuối tuần" và "Xuất CSV" ở hàng dưới tên màn. Trên 45 ngày thì mỗi cột là một tuần. Cỡ việc vẽ bằng hai thanh ngang: Kế hoạch và Thực tế trung bình của việc đã xong có bấm giờ.
- Thêm khối "Theo việc": mod đã có từ trước và Sunsama không có.
- Bỏ menu lớp phủ: nó vẽ số lượng lên cùng biểu đồ giờ, tức hai trục khác nhau trên một hình.
- Màu: Thực tế `#d95926`, Kế hoạch `#3987e5`. Tô theo channel thì lấy màu channel. Vạch đứt Kế hoạch `#dcdcdc`.

### 7.29 Khi rê chuột

Thứ gì bấm được thì rê vào phải thấy nó đổi, và do mod vẽ. Lớp phủ của app không tính: nó chỉ là 7,5% trắng, và ở vùng kéo thả thì không có.

| Thứ | Khi rê |
|---|---|
| Nút khung, nút lớn, nút trần, chữ bấm được, nút mở menu | nền `on` |
| Nút đang bật, nút đang mở menu của thanh công cụ | nền `lit` |
| Nút xanh lá | nền `buttonHover` |
| Mục ở thanh trái, mục Cài đặt | nền `selected`; mục đang mở thì `on` |
| Biểu tượng ở dải phải | nền `tile`; tab đang mở thì `lit` |
| Mục menu, ô ngày, ô giờ | nền `menuHover`; ô đang chọn thì `menuLit` |
| Vòng đánh dấu, ▶, dấu × | một nền `lit` quanh hình, rộng hơn hình 4 px mỗi bên; của vòng thì tròn |
| Công tắc | cả rãnh sáng lên một bậc: `switchOnHover`, `switchOffHover` |
| Kết quả tìm ở thanh phải | nền `selected` |
| Dòng "Thêm việc", "Thêm mục tiêu" | nền `cardHover`, viền `ring`, chữ `ink`; dạng không khung thì nền `on`, chữ `ink` |
| Thẻ việc, thẻ mục tiêu | viền `ring`. Thẻ đang chạy hay đang chọn, viền đã có màu: nền `cardHover` |
| Nhãn thời lượng trên thẻ | đổi thành "▶ 30p", cả nhãn là nút; rê đúng vào nó thì nền `menuHover`, chữ `ink` |
| Khối trên lịch | viền màu channel, nền pha 32%, hiện vạch nắm; ở vùng nắm thì vạch dài và sáng hẳn (7.16) |
| Ô lịch Tháng | nền sáng nhẹ và dấu cộng ở góc; rê vào số ngày hay "+n" thì chỗ đó sáng lên |

- **Nền khi rê luôn sáng hơn lúc nghỉ, không bao giờ tối hơn.** App phủ trắng lên mọi nút, nên nền tối đi thì bị bù lại: `rail` `#141415` cộng lớp phủ ra `#262627`, gần đúng bằng nền thẻ. Bản 0.8.0 trở về trước dùng `rail`, nên các nút mở menu trong popup và Cài đặt trông như không có hover.
- **Vùng kéo thả tự theo con trỏ.** App bỏ qua `hover` của mọi phần tử trong `Client`, và không báo vị trí khi con trỏ nằm trên một nút thật. Vì vậy có một tấm trong suốt phủ lên trên cùng, con trỏ tra vào danh sách vùng bấm (`zones`) và `hitTest`; nút thật nằm dưới, để phím Tab và trình đọc màn hình dùng.
- Không đổi gì khi rê: chỗ trống trên lưới giờ, và màn che sau popup.

## 8. Chỗ mod làm khác, và vì sao

| Chỗ | Mod | Vì sao |
|---|---|---|
| Biểu tượng | Solar Icon Set | Người dùng chọn bộ mã nguồn mở; Font Awesome bản Sunsama dùng là bản trả tiền |
| Phông chữ, bán kính góc, bóng, cỡ chữ trong ô nhập (14 px) | Theo app Claude | Nền tảng mod không cho đổi |
| Ô thêm việc | Ở giữa, có màn che | Mod không biết vị trí nút vừa bấm trên màn |
| Biểu tượng trống trên thẻ | Không vẽ | Bớt nút; sửa ở popup |
| Bình luận, mời người khác, giảm giá, khung chat trợ lý | Không có | Mod một người dùng; Claude ở ngay khung chat bên cạnh |
| Nút PiP, mở rộng | Có | Sunsama là cửa sổ riêng, mod là một pane |
| Thùng rác | Có ở thanh trái | Theo tài liệu tính năng của Snow Rise |
| Mẹo và "Thêm tiếp" ở ô thêm việc | Bỏ | Người dùng không cần |
| Việc trong ô lịch Tháng | Có; đầy quá thì chỉ còn chữ, không dấu `#` | Đặc tả muốn vậy (FR-BL-36); cây giao diện có giới hạn 100.000 ký tự |
| Đầu cột ngày khi cuộn Lịch | Trôi theo | Pane cuộn cả trang, mod không cuộn riêng một khối được |
| ‹ › ở tab Việc và tab Lịch của thanh phải | Có | FR-BL-20 |
| Câu mô tả trong Cài đặt | Bỏ | Người dùng không muốn chữ giải thích |
| Từ dùng | Lưu trữ, Tổng kết ngày, Kế hoạch... | Theo `context/GLOSSARY.md` |

## 9. Chưa đo

Không thấy được nếu không tạo hay đổi dữ liệu trong tài khoản: việc đã xong, việc quá hạn, việc có subtask, timer đang chạy, mục tiêu có thật, kéo thả, thông báo. Không mở: giao diện sáng; lịch một ngày, ba ngày (mod suy ra từ lịch tuần, chỉ khác số cột). Tổng kết ngày của Sunsama chỉ thấy màn chào, vì bấm tiếp là bắt đầu tạo nội dung.

Những phần này mod tự suy ra từ tám điều ở mục 2.

## 10. Trước khi nói là giống

- Chụp hình mô phỏng của mod ở 190 cột và 58 cột, đặt cạnh ảnh Sunsama cùng màn.
- Không còn viền thấy được quanh thẻ khi không rê, và không có vòng trắng nào.
- Rê vào mọi thứ bấm được đều thấy nó đổi. Có test cho luật này; hình mô phỏng phải bỏ `hover` trong `Client` như app.
- Không có chữ trần nào bấm được trên thanh công cụ.
- Nhìn thu nhỏ vẫn thấy thanh phải tách khỏi vùng chính.
- Không có nút nào đứng cạnh ô nhập, và không ô nhập nào có khung, viền hay vòng xanh khi focus.
- Mỗi màn có nhiều nhất một nút xanh lá.
- `grep` mã màu ngoài `colors.ts`, `model.ts`, `pictures.ts`, `icons.ts`, `google.ts` chỉ còn trắng và màu của sáu ngăn (`boards.ts`).
- Đổi màu ở `colors.ts` thì đổi cả `pip/pip.ps1` và `quick/quick.ps1`: hai cửa sổ này chép tay cùng các màu đó.
