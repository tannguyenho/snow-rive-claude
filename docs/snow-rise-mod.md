# Mod Snow Rise: những gì đã dùng được

Cập nhật: 25/12/2026 (bản 7: vẽ lại toàn bộ giao diện theo `DESIGN.md`, biểu tượng Solar Icon Set, bỏ nút cạnh ô nhập; 0.7.1: hết vòng trắng quanh các mục; 0.7.2: bấm ra ngoài thì đóng popup; 0.7.3: ô nhập không khung, trùng nền; 0.7.4: vẽ lại màn Lịch, thanh phải và PiP theo Sunsama, bấm cả thẻ là mở việc, vùng kéo thả tự chạy lại khi bị gỡ; 0.7.5: nút có biểu tượng trong vùng kéo thả hết bị thay bằng chữ; 0.8.0: kéo và đổi độ dài khối giờ dễ hơn, lưới giờ lấp đầy màn, làm lại màn Số liệu, màn Cài đặt chia chín mục; 0.8.1: rê chuột vào thứ gì bấm được cũng thấy nó đổi, kể cả trong vùng kéo thả; vùng nắm để đổi độ dài khối giờ rộng gấp đôi và thấy được) · Trạng thái: thử nghiệm

Mod `snow-rise` là bản thử nghiệm của Snow Rise chạy bên trong Claude Code, làm để thử phần lõi (kế hoạch ngày và tuần, mục tiêu, log tập trung, agent lập kế hoạch) trước khi dựng app Tauri. Nó không thay bản 1.0 và không đổi quyết định nào trong `docs/adr/` của repo [snow-rise](https://github.com/tannguyenho/snow-rise). Trong file này, mọi đường dẫn `docs/product/`, `docs/adr/` và `context/` là của repo đó. File này ghi lại phần nào của hệ thống mod đã dùng và chạy được, phần nào chưa kiểm, và các giới hạn đã gặp.

## 1. Mod là gì

Mod là một plugin của Claude Code có code (hooks module) chạy bên trong Claude Code. Nó vẽ giao diện cạnh khung chat, giữ dữ liệu, chạy timer và đăng ký tool cho Claude gọi. API của mod không cho mở cửa sổ riêng, nghe phím tắt toàn máy hay đặt biểu tượng ở khay; những thứ đó do hai tiến trình Windows nhỏ mà mod chạy thêm. Mod chỉ sống khi một phiên Claude Code đang mở.

Mã nguồn nằm ở gốc repo này:

```
snow-rive-claude/
├── .claude-plugin/plugin.json   tên, phiên bản (0.8.1), mô tả; marketplace.json để cài từ GitHub
├── hooks/register.tsx           nối hook: phiên, lệnh, tool, pane, hàng trên ô nhập
├── hooks/io.ts                  đọc ghi dữ liệu, hoàn tác, thông báo, hai cửa sổ ngoài
├── hooks/win.ts                 mở, gửi, đọc một tiến trình Windows
├── hooks/dates.ts, model.ts, day.ts, repeat.ts
│                                phép tính thuần: ngày giờ; việc, mục tiêu, bản ghi; xếp giờ
│                                và số liệu trong ngày; việc lặp
├── hooks/lanes.ts, zones.ts, boards.ts, board.tsx
│                                vùng kéo thả: chỗ của thẻ và khối, chỗ của từng nút, xử lý
│                                lần thả, phần vẽ
├── hooks/screens.tsx            thanh trái, mọi màn, thanh phải
├── hooks/popups.tsx             popup Thêm việc, Chi tiết việc, mục tiêu, bản ghi thời gian
├── hooks/dialogs.tsx            popup nhỏ: sự kiện Google, phím tắt, thay đổi của Claude, lịch chạy
├── hooks/search.tsx, settings.tsx, welcome.tsx, slider.tsx
│                                tìm kiếm, màn Cài đặt, phần giới thiệu, thanh kéo chọn giờ
├── hooks/numbers.ts, charts.ts, stats.tsx
│                                màn Số liệu: phép tính, hình biểu đồ, phần vẽ
├── hooks/files.ts               tệp trên máy: CSV, xuất và nhập dữ liệu, tự sao lưu
├── hooks/google.ts              đồng bộ lịch Google
├── hooks/changes.ts             so và hoàn tác từng thay đổi của Claude
├── hooks/parts.tsx, pictures.ts, icons.ts, colors.ts, clock.tsx
│                                mảnh dùng chung, hình SVG, biểu tượng Solar, bảng màu,
│                                đồng hồ từng giây
├── hooks/tools.ts, agent.ts, prompts.ts
│                                tool cho Claude, và lời nhắn gửi Claude
├── quick/quick.ps1              cửa sổ thêm việc nhanh, hai phím tắt toàn máy, khay, báo khoá màn hình
├── pip/pip.ps1                  cửa sổ PiP
├── sounds/bell.wav              tiếng chuông
├── types/index.d.ts             kiểu dữ liệu
└── tests/                       122 test
```

Cách cài và cách chạy từ thư mục: [README](../README.md).

## 2. Theo tài liệu tính năng tới đâu

Mod làm theo `docs/product/features/`. Mã NT là checklist nghiệm thu trong từng file. "Có" nghĩa là đã viết và có test hoặc đã nhìn hình mô phỏng, chưa phải đã nghiệm thu theo từng test case trong `docs/product/tests/`.

| Nhóm | Có | Chưa có, hoặc làm khác |
|---|---|---|
| Việc | Popup thêm việc, Chi tiết việc tự lưu, priority, Kế hoạch, hạn chót, subtask, ghi chú, nhập tay Thực tế, sáu kiểu lặp, nhân bản, thùng rác 30 ngày, hoàn tác 20 bước, nhật ký, channel, tìm kiếm không phân biệt dấu có lọc channel, priority, khoảng ngày; phím tắt và bảng phím tắt | Thêm bằng phím tắt toàn máy thì mặc định vào Hôm nay, không vào Drift (NT-VIEC-02); đổi được trong Cài đặt |
| Drift | Sáu ngăn, kéo và đổi ngăn, lọc channel và priority, trôi vào Nháp sau bốn ngày làm việc; nút "Nhờ Claude dọn" ở màn Lưu trữ hiện khi có việc nằm lâu | Claude hỏi Giữ hay Bỏ trong khung chat, không có popup riêng (NT-DRIFT-08) |
| Mục tiêu | Tạo, hoàn thành và mở lại, card theo tuần, popup chi tiết kèm thời gian từng ngày, gắn việc bằng kéo, tạo việc lên kế hoạch, xoá không mất việc | |
| Hôm nay | Danh sách có việc hiện ké, tiến độ, đổi ngày, lọc channel, sang ngày mới lúc 00:00, kéo với thanh phải, sắp bằng phím, phím N; hai thanh, kiểu xem và `Hiện lịch` nhớ qua phiên | |
| Bảng và Lịch | Bảng nhiều cột, kéo giữa cột, năm kiểu xem Lịch (Ngày, 3 ngày, 5 ngày, Tuần, Tháng), nút ngày mở ra để chọn ngày hay về hôm nay, phóng lưới giờ 1x tới 3x, kéo việc vào giờ, đổi giờ, đổi độ dài, gỡ timebox, giờ gợi ý, giờ làm riêng từng thứ; Tháng kéo thả được, `+n`, thêm việc từ ô; menu `Hiện lịch` | Cuộn liên tục, hiện lật bằng ‹ › (NT-BL-02) |
| Lịch Google | Kết nối qua connector Google Calendar của Claude, chọn lịch, tự cập nhật mỗi năm phút, giờ họp là giờ bận, popup sự kiện có link; tự chọn bật thì đưa timebox lên lịch tên `Snow Rise` và theo thay đổi bên đó | Không có màn đăng nhập riêng (NT-GC-01); lịch `Snow Rise` phải tự tạo bên Google vì connector không tạo lịch được, nên cũng không tự hồi phục (09); không chỉ ra riêng timebox nào chưa lên (06) |
| Tập trung | Màn Tập trung, timer cho việc và subtask, chuông khi hết giờ dự kiến, nghỉ 5, 10 hay 15 phút, sửa Thực tế theo mức hoặc theo bản ghi, PiP; khoá màn hình hay máy ngủ thì timer dừng ở lúc đó | Phím trong màn Tập trung (NT-TT-14): các phím chỉ chạy ở danh sách và lịch |
| Agent | Claude trong khung chat đọc và ghi qua 19 tool; xem từng thay đổi, hoàn tác từng cái hay cả lượt; ghi nhớ; lịch chạy | Tab Agent riêng: khung chat của Claude Code thay chỗ này. Danh sách thay đổi chỉ giữ cho lần ghi gần nhất. Lịch chạy chỉ nổ khi Claude Code đang mở, và không có trang kết quả riêng (NT-AG-13) |
| Thông báo | Nhắc đầu ngày, cuối ngày, cuối tuần (chọn được thứ), việc tới giờ, sự kiện Google; mỗi loại một công tắc, tắt thì ô giữ giá trị; chờ khi timer đang chạy; bấm thông báo thì mở đúng việc, sự kiện hay màn | Bắt đầu timer ngay từ thông báo Windows (NT-TB-05): nút Bắt đầu chỉ có ở dòng báo trong pane. Không có dòng Agent (FR-TB-32, 36): Claude Code tự báo khi xong lượt |
| Windows | Biểu tượng ở khay (mở Snow Rise, thêm việc nhanh), phím toàn máy thêm việc và phím toàn máy bật dừng timer, đổi phím, báo phím bị chiếm hay trùng nhau, cửa sổ nổi nhớ chỗ | Đổi phím bằng nút và danh sách, không nhấn thẳng tổ hợp (FR-WIN-26): pane không nghe được phím đó. Phím timer tắt sẵn và mặc định Ctrl + Alt + P, không phải Ctrl + Alt + Space (FR-WIN-32). Chưa có: tự khởi động cùng Windows (NT-WIN-01, 07), chạy nền khi đóng Claude Code (02), khung cửa sổ (04) |
| Onboarding | Ba màn Giới thiệu, Chọn giờ làm việc, Kết nối lịch; người đã có việc thì không gặp; mở lại từ Cài đặt | Màn chờ có mẹo dùng app (NT-OB-01), màn kiểm tra agent (06), file ngôn ngữ (09) |

Bốn thứ không có trong tài liệu tính năng, lấy từ Sunsama: chip chọn đầu hay cuối danh sách, kiểu xem 3 ngày, nút phóng lưới giờ, và màn Số liệu.

### Màn Số liệu

Chọn tuần này, tuần trước, tháng này, tháng trước, quý này hay một khoảng tự chọn (dài nhất 366 ngày); lọc theo channel, priority, loại việc, có tính cuối tuần hay không. Có bốn thẻ số, biểu đồ từng ngày (Thực tế, hoặc Kế hoạch cạnh Thực tế; tô theo channel hay một màu) kèm bảng số, chia theo channel, theo mục tiêu, theo việc, và so Kế hoạch với Thực tế theo cỡ việc. "Xuất CSV" ghi một tệp vào Downloads. Việc xong mà không bấm giờ thì tính Kế hoạch là Thực tế (ADR-0004), nên không có công tắc cho việc này.

### Chín mục của màn Cài đặt

| Mục | Đổi được gì | Mặc định |
|---|---|---|
| Lịch làm việc | Giờ bắt đầu, giờ kết thúc, ngày làm việc, giờ riêng từng thứ | 09:00 tới 17:00, cả bảy ngày |
| Việc mới | Kế hoạch mặc định; thêm vào cuối hay đầu danh sách. Việc Claude thêm luôn vào cuối, để giữ đúng thứ tự | 30p, cuối |
| Lịch Google | Kết nối, chọn lịch, đưa timebox lên lịch `Snow Rise` | Chưa kết nối |
| Channel | Thêm, đổi tên, màu, thứ tự, xoá | Công việc, Cá nhân |
| Tập trung | Bấm ▶ có mở màn Tập trung không, giờ nghỉ, tự hiện PiP khi timer chạy, tiếng chuông | Có, 5 phút, không, có |
| Thông báo | Năm dòng nhắc | Bật cả năm |
| Phím tắt và cửa sổ | Phím thêm việc nhanh và nơi thêm vào, phím bật dừng timer, tự mở pane khi vào Claude Code, khay, bảng phím tắt, mở lại phần giới thiệu | Phím timer tắt, còn lại bật |
| Claude | Lịch chạy, ghi nhớ | |
| Dữ liệu | Xuất, nhập, tự sao lưu mỗi ngày | Tự sao lưu tắt |

- **Xuất** ghi `snow-rise-du-lieu-<ngày>.json` vào Downloads, không kèm gì của Google. Trùng tên thì thêm số, không đè tệp cũ.
- **Nhập** liệt kê các tệp như vậy trong Downloads và trong thư mục tự sao lưu. Nó thay toàn bộ việc, mục tiêu, bản ghi và cài đặt; giữ nguyên kết nối Google, phím tắt và cửa sổ của máy. Dữ liệu đang có được cất vào `Documents/Snow Rise` trước, và Hoàn tác được. Tệp sai dạng thì không đổi gì. Lịch chạy trong tệp vào ở trạng thái tắt, vì nó gửi lời nhắn cho Claude.
- **Tự sao lưu** ghi vào `Documents/Snow Rise`, giữ bảy bản gần nhất, chỉ xoá đúng tệp do nó đặt tên.
- Sunsama có mà mod không làm: giao diện sáng, chọn màn mở đầu, tài khoản, thanh toán, thành viên.

Giao diện theo Sunsama: số đo của bản gốc và cách mod vẽ lại từng element nằm ở [DESIGN.md](DESIGN.md). Tên, logo và câu chữ của Sunsama thì không lấy; thuật ngữ theo `context/GLOSSARY.md`. Biểu tượng là [Solar Icon Set](https://github.com/480-Design/Solar-Icon-Set) của 480 Design, giấy phép CC BY 4.0, có sửa.

## 3. Hai chỗ thêm việc

| | Popup trong pane | Cửa sổ thêm việc nhanh |
|---|---|---|
| Mở bằng | Nút "Thêm việc" ở góc phải trên mọi màn, dòng "+ Thêm việc" đầu mỗi cột | Phím tắt toàn máy, mặc định Ctrl + Alt + N; lệnh `/them`; nút "Mở thử" trong Cài đặt |
| Nằm ở đâu | Trong pane, che mờ màn phía sau | Nổi trên mọi ứng dụng, kể cả khi Claude Code bị che |
| Chip | Ngày, Kế hoạch, channel, mục tiêu, priority, đầu hay cuối | Như bên |
| Bàn phím | Enter để thêm | Enter để thêm, Ctrl + Enter để thêm tiếp, Esc để bỏ |
| Bấm ra ngoài | Đóng, tên đang gõ còn ở lần mở sau; các chip thì về mặc định | Ẩn, chữ còn nguyên |

Gõ `30p`, `1h`, `1h30` ở cuối tên việc thì thành Kế hoạch. Không chọn channel thì mod chọn theo việc trùng tên hoặc việc thêm gần nhất.

Đổi hay tắt phím, chọn nơi thêm vào (Hôm nay hay Lưu trữ) ở thanh trái › Cài đặt › Phím tắt và cửa sổ. Phím bị ứng dụng khác chiếm thì mục đó báo, và mod thử lại mỗi 5 giây.

Phím trong pane chạy sau khi bấm vào danh sách hay lịch, và không chạy khi đang gõ chữ. Bảng đầy đủ mở bằng phím `?` hoặc nút "Bảng phím tắt" ở mục đó. Trong ô một dòng, Enter là lưu; chưa Enter mà đóng popup thì chữ vẫn được lưu.

## 4. Tính năng và cách đã kiểm

| Tính năng | Đã kiểm bằng |
|---|---|
| Kéo thả: giữa cột, trong cột, sang Lưu trữ, sang mục tiêu, vào giờ trên Lịch, đổi độ dài timebox, giữa các ô Tháng, Hoàn tác | Test bằng sự kiện chuột giả lập; nhìn hình mô phỏng. Chưa kéo bằng chuột thật trong app |
| Khối giờ trên Lịch, làm lại ở 0.8.0: nắm mép để đổi độ dài, thấy giờ mới trong lúc kéo, khối ngắn vẫn kéo được; lưới giờ cao vừa màn | Test bằng sự kiện chuột giả lập (4 test riêng); nhìn hình mô phỏng lịch tuần, 3 ngày, tab Lịch của thanh phải và pane hẹp. Chưa kéo bằng chuột thật trong app |
| Đổi độ dài khối giờ, làm lại ở 0.8.1: vùng nắm vắt qua đáy khối, có vạch sáng khi rê vào; đúng với cả giờ đã đặt và giờ dự kiến | Test bằng sự kiện chuột giả lập (2 test); nhìn hình mô phỏng. Người dùng dời được khối bằng chuột thật ở 0.8.0 nhưng không đổi được độ dài; bản 0.8.1 chưa kéo bằng chuột thật |
| Trạng thái khi rê chuột, làm lại ở 0.8.1 (`DESIGN.md` 7.29) | Test quét mọi nút ở mọi màn, menu, popup và mục Cài đặt, pane rộng và hẹp (11 test); test con trỏ giả lập trong vùng kéo thả (7 test); nhìn hình mô phỏng có hover: Hôm nay, Bảng, Lưu trữ, Tháng, Tuần này, Cài đặt, popup việc, menu chọn ngày. Chưa rê bằng chuột thật trong app |
| Màn Số liệu làm lại ở 0.8.0 | Test phép tính, bộ lọc, CSV và tool `stats` (8 test); nhìn hình mô phỏng tuần, tháng, quý, pane hẹp, lúc trống. Chưa nhìn trong app |
| Màn Cài đặt chín mục, làm lại ở 0.8.0 | Test từng cài đặt có tác dụng thật (10 test); nhìn hình mô phỏng cả chín mục, và mục Thông báo ở pane hẹp. Chưa nhìn trong app |
| Phím toàn máy bật dừng timer | Chạy thật script ở 0.8.0: đăng ký hai phím, đổi chỗ hai phím, trùng thì báo, tắt rồi bật lại; lần bấm thử bằng cách gửi thông điệp Windows cho riêng tiến trình đó. Phần mod bật dừng kiểm bằng test. Chưa bấm phím thật |
| Xuất, nhập, tự sao lưu, lưu CSV | Test với ổ đĩa giả, gồm tệp hỏng và tệp sai dạng. Chưa ghi tệp thật nào |
| Phím trong pane | Test bằng phím giả lập. Chưa gõ thật trong app |
| Popup Thêm việc, Chi tiết việc, các popup nhỏ | Test; nhìn hình mô phỏng ở pane rộng và hẹp |
| Màn Lịch vẽ lại ở 0.7.4: năm kiểu xem, nút ngày, phóng lưới giờ, Tháng vừa một màn | Test, kể cả kéo thả khi đã phóng và tháng có 155 việc; nhìn hình mô phỏng, đặt cạnh số đo trong `DESIGN.md`. Chưa nhìn trong app |
| Thanh phải vẽ lại ở 0.7.4: nền, vạch, bóng đổ, đầu riêng từng tab, nút đóng mở | Test; nhìn hình mô phỏng cả bốn tab, và ở thẻ thường. Chưa nhìn trong app |
| Nút trong vùng kéo thả: vòng đánh dấu, ▶, ‹ ›, phóng lưới giờ, Thêm việc, thu gọn ngăn | Người dùng thấy lỗi trong app ở 0.7.4 (nút hiện thành chữ). Dựng lại được đúng lỗi trên hình mô phỏng, sửa ở 0.7.5; test đi qua năm màn và bốn tab; đo vùng bấm nằm đúng trên hình. Chưa nhìn lại trong app |
| Bấm chỗ nào trên thẻ cũng mở việc | Test ở vùng kéo thả và ở thẻ thường. Chưa bấm trong app |
| Vùng kéo thả tự chạy lại sau khi app gỡ nó | Chạy một bản sao cố tình cho hỏng: thử lại sau 1, 10, 60 giây rồi thôi, đổi màn thì thử lại, hết hỏng thì kéo được. Bộ test không dựng được lỗi này |
| Ô nhập không khung, trùng nền, không viền khi focus, tự cao theo chữ | Test; đo từng điểm ảnh và gõ phím thật trên hình mô phỏng dùng CSS ô nhập của app. Chưa nhìn trong app từ bản 0.7.3 |
| Bấm ra ngoài popup thì đóng: cả chuỗi popup, riêng Thêm việc nằm chồng thì chỉ đóng nó (theo ADR-0005) | Test; đo vùng bấm và màu khi rê trên hình mô phỏng dùng CSS nút của app. Chưa bấm trong app từ bản 0.7.2 |
| Giao diện vẽ lại ở bản 7 | Nhìn hình mô phỏng của mọi màn ở pane rộng, mười màn ở pane hẹp, và các popup; đặt cạnh số đo trong `DESIGN.md`. Chưa nhìn trong app |
| Lịch Google, chiều đọc | Test với connector giả. Đã gọi connector thật để đọc danh sách lịch và ba sự kiện, dạng dữ liệu khớp. Chưa bấm Kết nối trong app |
| Lịch Google, chiều ghi (đưa timebox lên) | Chỉ test với connector giả. Chưa ghi lần nào lên Google thật |
| Cửa sổ thêm việc nhanh, phím tắt toàn máy | Chạy thật script ở bản 5: phím được đăng ký, bấm phím thật thì bảng hiện, Enter gửi việc về, phím bị chiếm thì báo rồi tự nhận lại khi phím trống. Phần mod nhận việc rồi ghi kiểm bằng test. Chưa chạy trọn đường trong app. Bản 0.7.4 bỏ mẹo, đổi menu thành danh sách có dấu tick: chạy script với dữ liệu giả, chụp bảng và cả sáu menu để nhìn; chưa gõ thật ở bản này |
| Khay, báo khoá màn hình và máy ngủ, thông báo của khay | Chạy thật script: biểu tượng đăng ký được, thông báo hiện, phiên thứ hai chờ rồi nhận biểu tượng khi phiên đầu thoát. Khoá và ngủ thử bằng cách gửi thông điệp Windows cho riêng tiến trình đó, chưa khoá máy thật. Bấm biểu tượng và bấm thông báo: chỉ test phần mod nhận lệnh |
| Giờ riêng từng thứ, tìm kiếm có lọc, nhớ bố cục | Test; nhìn hình mô phỏng |
| Phần giới thiệu, thanh kéo chọn giờ | Test; nhìn hình mô phỏng |
| Hoàn tác từng thay đổi, ghi nhớ, lịch chạy | Test. Chưa chờ một lịch chạy nổ thật |
| Mọi màn ở pane hẹp, pane rộng, terminal | Test vẽ được; nhìn hình mô phỏng, trừ terminal |
| Subtask, hạn chót, nhân bản, thùng rác, nhật ký | Test |
| Việc lặp | Test cả sáu kiểu quy tắc, kể cả tháng thiếu ngày và 29/2; test bỏ một lần, qua ngày mới, dừng |
| Timer, giờ nghỉ, bản ghi tách ở 00:00, đóng bản ghi treo | Test |
| Nhắc việc và chuông khi hết giờ dự kiến | Test phần gọi. Chưa nghe chuông |
| PiP | Test; ở 0.7.4 chạy thật script mới: sáu trạng thái chụp ra đúng mẫu, bấm Dừng và Bắt đầu gửi đúng lệnh về, mod tắt thì cửa sổ tắt. Chưa kiểm: rê chuột thật, và bấm thân thẻ để đưa Claude lên trước |
| Hàng việc đang làm trên ô nhập | Test. Chưa nhìn trong app |
| Nhờ Claude lập kế hoạch, tổng kết, dọn Lưu trữ (`/kehoach`, `/tongket`, nút trong màn) | Chưa kiểm |
| Đọc dữ liệu bản cũ | Test; ở bản 6 chạy trên bản sao dữ liệu thật: việc và mục tiêu còn đủ, không gặp phần giới thiệu. Bản 7 không đổi kiểu dữ liệu. Bản 0.8.0 thêm trường: chạy trên bản sao dữ liệu thật, việc và bản ghi còn nguyên |

Bản 0.8.0 nạp được bằng engine thật với thư mục cấu hình tạm, không hook nào bị bỏ qua. Cài từ GitHub vào một cấu hình tạm cũng nạp được. Hình mô phỏng là cây giao diện từ bộ test xuất ra HTML rồi chụp bằng Chrome. Cách đổi màu, viền, góc bo, cỡ chữ và đệm mặc định chép theo code vẽ mod trong app desktop 19.56994; phông chữ và bề rộng chữ thì vẫn là đoán.

## 5. Phần nào của API mod đã dùng

| Cần gì | Dùng gì | Ghi chú |
|---|---|---|
| Pane cạnh khung chat | `$.ui.open` và hook `ui.render` trên `{ component: 'Pane', requestId }` | Mở tự động lúc `session.start`. `placement: 'full'` để ra cả cửa sổ |
| Hàng phía trên ô nhập | Hook `ui.render` trên `{ component: 'AbovePrompt' }` | Trả `next(e)` khi không có việc đang chạy thì hàng biến mất |
| Kéo thả | `Client` với `module: './board.tsx'`, bên trong nghe `onPointer`, cả lúc không nhấn nút để biết đang rê trên gì; lúc thả thì `post` về hook `ui.message` | Chỉ có trên app desktop. Nơi khác vẽ thẻ thường, bấm được nhưng không kéo được |
| Phím trong pane | `surface.onKey` trong `Client` | Chỉ nhận phím khi vùng đó đang được chọn: bấm vào nó, hoặc `$.ui.focus` theo `key`. Esc không bao giờ tới |
| Lịch Google | `$.tool.list` để tìm connector, `$.mcp.call(server, tool, args)` để gọi | Không hiện hộp xin phép khi gọi, nên mod chỉ gọi sau khi người dùng bấm Kết nối. Mod không giữ token nào |
| Mở trang web | `Link` với `href` là `https` | |
| Vùng `Client` hỏng | Hook `ui.fault` đổi sang thẻ thường, rồi dựng lại vùng với `key` mới sau 1, 10, 60 giây | Để pane không bị trống, và không kẹt ở thẻ thường |
| Popup, dropdown | `Box` có `position="absolute"` | Không có phần tử popup riêng; phải tự lo thứ tự vẽ đè |
| Phần tử giao diện | `Box`, `Text`, `Button`, `Input`, `Svg` lấy từ `$.ui.resolve(e)` | Terminal không có `Svg`, phải có ký tự thay |
| Nút tự vẽ | `Button` có `plain` và `label`, bên trong là `Svg`, `Text` hoặc cả một `Box` | App không vẽ khung nút |
| Vẽ lại khi dữ liệu đổi | `atom` + `read` lúc vẽ, `update` lúc ghi | Ba atom: `data`, `view`, `toast` |
| Lưu qua phiên | `$.store` | Trần 4 MiB JSON cho cả store. Kho gắn với `<tên mod>@<nơi cài>`, không gắn với thư mục: chạy bằng `--plugin-dir` từ thư mục nào cũng ra cùng dữ liệu, còn bản cài từ marketplace thì có kho riêng |
| Thông báo Windows, tiếng | `$.ui.notify`, `$.audio.play({ asset })` | `$.ui.notify` không cho biết người dùng đã bấm; khi có biểu tượng khay thì `quick.ps1` hiện thông báo và báo lại lần bấm. Chuông khi hết giờ cũng do nó phát nếu đang chạy |
| Giờ, nhịp | `$.clock.now`, `$.clock.every`, `$.clock.after` | Lấy giờ qua `$.clock` để test thay được đồng hồ giả |
| Lệnh gạch chéo | `$.command.register` và hook `command.run` | `/viec`, `/them`, `/kehoach`, `/tongket`, `/pip` |
| Gửi prompt cho Claude | `$.prompt.submit({ text })` | |
| Tool cho Claude | `$.tool.register`, và một hook `tool.run` với `tool: /^mcp__snow-rise__/` | Kèm `.catch` trả `{ deny }` |
| Cửa sổ ngoài Claude | `$.process.open`; `send` gửi JSON từng dòng, `read` đọc lệnh trả về | Tiến trình con tắt theo khi mod nạp lại hoặc phiên kết thúc |
| Đọc ghi tệp | `$.fs.read`, `write`, `exists`, `list`, `remove`; thư mục người dùng lấy bằng `$.env.get('USERPROFILE')` | `$.env.get` chỉ nhận tên viết thẳng trong code. `write` tự tạo thư mục |
| Test | `claude-code/testing` | Chạy bằng `claude plugin test` |

## 6. Tool cho Claude

Tên đầy đủ là `mcp__snow-rise__<tên>`.

| Tool | Làm gì |
|---|---|
| `today`, `week`, `drift`, `trash` | Đọc một ngày (kèm sự kiện Google), cả tuần kèm mục tiêu, Lưu trữ (kèm `toReview`: việc nên hỏi Giữ hay Bỏ), thùng rác |
| `stats` | Đọc số liệu một khoảng ngày bất kỳ, lọc được theo channel: tổng, theo ngày hay tuần, channel, mục tiêu, việc, cỡ việc |
| `search` | Tìm việc theo tên, không phân biệt dấu, tối đa 50 |
| `add_task`, `update_task` | Thêm, sửa việc: ngày hoặc ngăn, giờ (`startAt`), Kế hoạch, channel, priority, hạn chót, ghi chú, mục tiêu, vị trí, xong, giữ lại trong Lưu trữ (`isKept`), chuyển vào thùng rác và khôi phục |
| `update_subtask` | Thêm, sửa, xoá subtask |
| `set_repeat` | Đặt, đổi, dừng lặp |
| `log_time`, `focus_log` | Ghi, sửa, đọc bản ghi thời gian |
| `add_goal`, `update_goal` | Thêm, sửa, hoàn thành, xoá mục tiêu |
| `focus` | `start` kèm `id`, `stop`, hoặc `rest` (nghỉ theo số phút đặt trong Cài đặt) |
| `set_hours` | Giờ bắt đầu, giờ kết thúc, ngày làm việc; giờ riêng của một thứ (`weekday`) |
| `remember` | Thêm, sửa, xoá ghi nhớ; ghi nhớ được trả kèm trong `today` và `week` |
| `schedule` | Xem, thêm, sửa, xoá lịch chạy. Lịch Claude đặt luôn ở trạng thái tắt, người dùng tự bật trong Cài đặt |
| `pip` | Mở hoặc đóng cửa sổ PiP |

Tham số sai (ngày, ngăn, channel, `goalId`) thì tool từ chối, không ghi nhầm vào hôm nay. Mọi lần Claude ghi trong một lượt gộp thành một bước Hoàn tác.

## 7. Mô hình dữ liệu

Tất cả nằm trong một giá trị `Data` dưới khoá `data` của `$.store`; kiểu đầy đủ ở `types/index.d.ts`.

- `tasks`: việc, kèm `channelId`, `priority`, `due`, `note`, `subtasks`, `boxes` (timebox đã đặt), `series` (việc là một lần lặp), `history`. `date` là `null` khi việc nằm trong Lưu trữ. Thứ tự trong mảng là thứ tự làm.
- `goals`, `channels`, `series` (quy tắc lặp và mẫu việc), `trash`.
- `logs`: bản ghi thời gian, mỗi bản nằm trọn trong một ngày. `running` là việc đang chạy, `rest` là lượt nghỉ.
- `hours`, `dayHours` (giờ riêng, theo thứ), `workdays`, `reminders`, `hasBell`, `quickAdd`, `timerKey`, `hasTray`, `opensPane`, `defaults` (việc mới), `focus` (mở màn, giờ nghỉ, PiP), `backup`: những gì màn Cài đặt sửa. Dữ liệu trước 0.8.0 chưa có `reminders.event` thì lấy theo `reminders.task`.
- `google`: lịch, bản sao sự kiện từ đầu tháng trước tới hết ba tháng tới, và `pushed` (timebox nào đang là sự kiện nào bên Google).
- `jobs`, `isJobsOn`, `memory`: lịch chạy và ghi nhớ của Claude. `isWelcomed`: đã qua phần giới thiệu.
- `undo`: trạng thái trước thay đổi gần nhất. Các bước cũ hơn (tối đa 20) chỉ sống trong phiên.
- `rituals`, `reminded`, `waiting`, `lastDay`: đã làm nghi thức nào, đã nhắc gì, đã chạy bước đầu ngày chưa.

Giờ gợi ý của việc không được lưu: tính lại từ thứ tự, Kế hoạch còn lại, giờ hiện tại và giờ làm. Màn đang mở, ngày đang xem, mục đang mở của Cài đặt và bộ lọc của Số liệu nằm ở atom `view`, chỉ sống trong phiên. Khoá `layout` giữ hai thanh, kiểu xem Lịch và `Hiện lịch`; khoá `pip` giữ trạng thái mở và chỗ đặt cửa sổ PiP.

## 8. Bài học và bẫy đã gặp

- **Kết quả của tool phải là chuỗi.** Trả `{ result: <object> }` thì engine từ chối. Phải `JSON.stringify`. Bộ test không bắt lỗi này, chỉ gọi tool thật mới thấy.
- **Tên lệnh không được trùng lệnh có sẵn.** `/plan` bị từ chối, đổi thành `/kehoach`. Bộ test cũng không bắt lỗi này.
- **Một lỗi trong `session.start` làm hỏng mọi thứ đứng sau nó.**
- **Không đặt tên biến là `h` trong file có JSX.** JSX biên dịch thành lời gọi `h(...)`, nên biến cục bộ `h` che mất hàm đó và vùng vẽ chết với lỗi "h is not a function".
- **`Box` có `hover` phải có `key`, hoặc nằm trong một `Box` có `key`.** Thiếu thì cả cây trong `Client` không hợp lệ và vùng kéo thả bị gỡ. Chỉ lộ ra đúng lúc phần tử đó được vẽ, vd. thẻ đang kéo.
- **Dữ liệu đưa vào `Client` tối đa 100.000 ký tự.** Mod vẽ thẻ thường khi vượt 95.000.
- **`Client` trên desktop vẽ được `Svg`,** dù kiểu dữ liệu không liệt kê nó; phải ép kiểu. Tài liệu này từng ghi ngược lại.
- **Nút trong `Client` chỉ được chứa chữ, `Text` và `Box`.** Có một `Svg` ở bất kỳ tầng nào là app desktop bỏ cả ruột nút, viết `label` ra thay, không báo lỗi. Nút ở ngoài `Client` thì chứa `Svg` được. Cách làm: vẽ hình ở dưới, đặt một nút trong suốt (`buttons` trong `board.tsx`) đè lên trên. Có một test canh việc này.
- **`Client` trên desktop bỏ qua `hover`, không báo gì.** Hàm vẽ của nó chỉ đọc `type`, `props` và `children`; ở ngoài `Client` thì `hover` vẫn chạy. Tới 0.8.0 mọi `hover` của vùng kéo thả đều vô hiệu: thẻ không có vòng, nút ▶ không bao giờ hiện, mà test và hình mô phỏng đều không thấy. Từ 0.8.1 mod tự vẽ theo con trỏ, và có test cấm viết `hover` trong vùng này.
- **Con trỏ nằm trên một nút trong `Client` thì mod không nhận được `move` hay `down`.** App dành các sự kiện đó cho nút. Vì vậy có một tấm trong suốt phủ trên cùng, và mod tự tra xem con trỏ đang ở nút nào (`zones.ts`). Đổi chỗ một nút trong `board.tsx` thì đổi cả ở `zones.ts`.
- **Cây trong `Client` tối đa 100.000 ký tự, 20.000 nút, sâu 32.** Mỗi `Svg` tính cả chuỗi. Vùng kéo thả tự đo rồi vẽ gọn dần qua bốn mức để dừng ở khoảng 80.000. Tuần có 120 việc hay tháng có 155 việc vẫn vừa; hơn trăm việc dồn vào một ngày thì vượt và ra thẻ thường.
- **App gỡ `Client` nếu nó không trả lời một lần vẽ trong 2 giây.** Máy bận là đủ. Trước 0.7.4 mod kẹt luôn ở thẻ thường, chỗ đó chỉ chữ tên bấm được, nên trông như không bấm vào việc được. Dấu vết nằm ở `claude.ai-web.log` trong thư mục log của app, dòng "engine surface". Chạy test nặng khi đang mở pane thì để ưu tiên thấp.
- **Đơn vị dọc trong `Client` khác bên ngoài.** Đệm, lề, `gap` dọc bằng 1 là 20 px trong `Client` nhưng 10 px ở ngoài.
- **Rê vào nút trần ở ngoài `Client` thì app phủ một lớp trắng 7,5% đúng bằng khung nút,** không tắt được. Khung nút phải bằng khung thẻ, không thì lớp sáng lòi ra hay hụt. Lớp đó mờ quá, không đủ làm trạng thái hover; và nền tự đặt mà tối hơn lúc nghỉ thì bị nó bù lại, trông như không đổi. Luật ở `DESIGN.md` 7.29.
- **`Text` có `wrap="end"` nằm trong nút thì đẩy nút rộng ra khỏi cột.** Dùng `maxLines={1}`, hay đặt bề ngang cố định.
- **Desktop không cuộn riêng được một `Box`.** Cả pane cuộn cùng nhau, nên không có đầu cột đứng yên.
- **`Svg` nằm nguyên trong cây giao diện.** Mỗi biểu tượng là một chuỗi, vẽ bao nhiêu lần thì cộng bấy nhiêu. Bộ Solar bản gốc đưa màn Cài đặt đang mở một popup lên 95.000 ký tự; gộp nét và làm tròn toạ độ thì còn 89.500. Trong bộ test, cây 241.000 ký tự vẫn vẽ được; giới hạn thật của app cho cây ngoài `Client` thì chưa biết.
- **Vị trí lẻ trong `Client`:** chiều ngang tính bằng `ch`, chiều dọc bằng `lh`. Tính chỗ thả phải dùng đúng các số đã dùng để vẽ.
- **Khối giờ thấp thì vùng nắm mép nuốt hết khối.** Vùng đổi độ dài phải co theo chiều cao khối, và phải di quá một ngưỡng nhỏ mới tính là kéo, không thì bấm để mở việc thành kéo. Ngược lại, 0.8.0 co quá tay: khối 30 phút chỉ còn 5 px để nắm, không có dấu hiệu gì, nên người dùng tưởng không kéo được. Từ 0.8.1 vùng nắm lấn thêm 6 px ra dưới đáy khối.
- **Dropdown bị khối phía dưới vẽ đè.** Không có `z-index`; đảo thứ tự vẽ bằng `flexDirection="column-reverse"`.
- **Phím tắt toàn máy chỉ một tiến trình giữ được.** Mod nạp lại khi tiến trình cũ chưa thoát thì phím báo bị chiếm; vì vậy `quick.ps1` thử lại mỗi 5 giây. Trên máy này Ctrl + Alt + Shift + F9 đăng ký được nhưng không bao giờ tới nơi, nên có tổ hợp bị phần mềm khác nuốt mà Windows không báo.
- **Tách mod ra nhiều file thì hàm nhận `$` phải viết bằng `function` ở đầu file.** Viết `const f = ($, …) =>` thì cả mod không nạp được, trong khi kiểm kiểu vẫn qua; `plugin validate` in ra lý do đầy đủ. Atom chỉ đọc ghi được trong file khai báo nó.
- **Các lần ghi phải xếp hàng.** Mỗi lần ghi là đọc cả khối rồi ghi lại cả khối. Hàng đợi chỉ có tác dụng trong một phiên; hai phiên cùng ghi vẫn có thể đè nhau.
- **Đang sửa thì file trên đĩa mới hơn module đang chạy.** Script `.ps1` được đọc từ đĩa mỗi lần mở cửa sổ. Đổi lệnh giữa mod và script thì cửa sổ mở giữa lượt sẽ bấm không ăn; để script mới ở chỗ khác, chép vào cuối lượt.
- **Mod nạp lại khi lượt kết thúc.** Gọi tool trong lượt đang sửa mod vẫn ra bản cũ. Muốn kiểm bản mới thì chạy `claude -p --plugin-dir <mod>` với `CLAUDE_CONFIG_DIR` là thư mục tạm.
- **Dùng đúng bản CLI khi validate.** `claude` trên PATH là 2.1.325 và báo `"tool.run" is not an event`. App tự cập nhật bản của nó, ngày 25/12/2026 là 2.1.358, ở `%APPDATA%\Claude\claude-code\2.1.358\<mã>\claude.exe`.
- **Lệnh gõ ngay khi phiên vừa khởi động lại thì chưa có.** App cập nhật Claude Code rồi khởi động lại phiên; tin nhắn đầu tiên có thể tới trước khi mod nạp xong vài giây, nên `/viec` lúc đó báo không có lệnh. Đợi pane hiện lại rồi gõ; pane tự mở khi phiên bắt đầu.
- **Test qua không có nghĩa là trông ổn.** Bộ test kiểm cây phần tử, không kiểm hình.
- **Tên màu app không hiểu thì viền thành trắng, không báo lỗi.** App desktop chỉ nhận mã `#`, `rgb()`, `hsl()` và tên có sẵn; tên khác, kể cả `transparent`, thành `currentColor`: nền thì bỏ qua, viền thì ra màu chữ. Bản 0.7.0 vì vậy có vòng trắng quanh mọi mục ở thanh trái. Trong suốt thì viết `#00000000`. Có một test quét màu ở các màn để chặn lỗi này.
- **Nút không vẽ ra gì thì chỉ còn chữ của `label`.** App desktop chỉ vẽ nút dạng khối khi bên trong có thứ nhìn thấy: `Box` có nền hay viền, `Svg`, hay chữ khác dấu cách. Màn che sau popup trước 0.7.2 chỉ chứa một dấu cách, nên app vẽ chữ "Đóng" nhỏ ở mép trái và bấm chỗ khác không ăn. Đặt màu nền lên `Box` nằm trong nút. Test gọi thẳng nút theo `key` nên không thấy lỗi này; giờ có một test tìm nút trống ở các màn.
- **Hình mô phỏng tự đoán thì che mất lỗi.** Chrome hiểu `transparent` và vẽ `Svg` trong mọi nút, nên hình trông ổn trong khi app thật thì không. Đã lọt hai lần, ở 0.7.0 và 0.7.4. Code vẽ mod đọc được ở `ion-dist.asar` trong thư mục cài app; khi nghi ngờ thì đọc ở đó, đừng đoán.
- **Nút nhiều thì thô.** Bản đầu có bốn nút mỗi hàng và bị chê thô.
- **`submitLabel` của `Input` vẽ thêm một nút cạnh ô.** Người dùng không muốn nút đó, nên không ô nào đặt nó. Enter vẫn lưu, kể cả ô nhiều dòng: xuống dòng bằng Shift + Enter. Ô Ghi chú tự lưu khi gõ.
- **`Input` không có tuỳ chọn màu, viền, cỡ chữ.** Viền và vòng focus nằm ở mép ô, nên giấu bằng một `Box` cắt phần tràn; nền thì lót tối đi đúng phần app phủ sáng (`textField` trong `parts.tsx`).
- **`Input` một dòng chỉ rộng 183 px trên desktop,** dù `Box` bọc nó rộng bao nhiêu. Từ `rows={2}` thì nó giãn hết bề ngang, và Enter vẫn là gửi.
- **Đọc dữ liệu thật của connector trước khi viết.** Bản nháp đầu bỏ qua `htmlLink` và `conferenceUrl` vì tưởng connector không trả.
- **`[Math]::Min(1, $x)` trong PowerShell làm tròn `$x`.** Viết `1.0`.
- **File `.ps1` có tiếng Việt phải lưu UTF-8 có BOM,** không thì Windows PowerShell 5.1 đọc sai dấu.
- **Đổi kiểu dữ liệu thì phải đọc được dữ liệu cũ.** Hàm `normalize` điền giá trị mặc định cho dữ liệu của mọi bản trước.

## 9. Giới hạn của nền tảng

- Tắt Claude Code là mod ngừng: không phím tắt, không nhắc, không đếm giờ.
- Phím tắt, khay và hai cửa sổ ngoài chỉ chạy trên Windows. Tiến trình giữ phím và khay chiếm khoảng 130 tới 160 MB bộ nhớ (đo ở bản 5); tắt cả phím và khay trong Cài đặt thì nó thoát. Hai phiên cùng nạp mod thì chỉ một phiên giữ phím và biểu tượng.
- Mod không tự khởi động cùng Windows được: nó sống nhờ Claude Code. Thông báo của khay bấm được nhưng không có nút hành động riêng.
- Connector Google Calendar không tạo được lịch, không trả màu và không cho biết lịch nào đang ẩn bên Google. Lần đầu kết nối mod bật mọi lịch, trừ lịch tên `Snow Rise`.
- Ô nhập và phông chữ do app vẽ, mod không đổi được. Vì vậy popup trong pane không giống hẳn ảnh mẫu, còn cửa sổ thêm việc nhanh thì vẽ tự do.
- Con trỏ luôn là mũi tên, rê vào nút cũng không thành bàn tay. App desktop đặt `--cds-cursor-interactive: default` cho mọi nút, kể cả nút của chính nó, không có cài đặt để đổi (đọc ở bản 20.3155). API của mod không có thuộc tính con trỏ. Chỉ `Link` có bàn tay, nhưng bấm vào thì mở trang web. Vì vậy hover phải tự nói được chỗ nào bấm được (`DESIGN.md` 7.29).
- `Svg` là ảnh rời, không biết app đang ở nền sáng hay tối. Mod dùng bảng màu tối riêng.

## 10. Cách kiểm lại

Đặt `$C` là đường tới `claude.exe` mà app đang dùng (mục 8) và `$M` là thư mục repo này.

```powershell
& $C plugin validate $M
```

```powershell
& $C plugin test $M
```

Validate báo thiếu README, LICENSE và icon: chỉ cần khi đăng mod lên danh mục plugin.

## 11. Chưa làm

- Nhìn và dùng thử bản 0.8.1 trong app: rê chuột ở mọi màn, kéo khối giờ bằng chuột thật, màn Số liệu, chín mục Cài đặt, phím bật dừng timer, xuất và nhập tệp thật, kết nối Google, khay, tiếng chuông.
- Những mục ở cột "Chưa có" của mục 2.
- Dùng bản cài từ GitHub trong app desktop: mới thử nạp bằng CLI.
