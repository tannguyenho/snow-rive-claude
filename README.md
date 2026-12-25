# Snow Rise cho Claude Code

Mod lập kế hoạch ngày chạy ngay trong Claude Code: một pane cạnh khung chat để xếp việc, chạy timer và xem lại thời gian đã đi đâu. Claude đọc và sửa được cùng dữ liệu đó qua tool, nên bạn có thể vừa kéo thả vừa nhờ Claude xếp ngày.

Đây là bản thử nghiệm của [Snow Rise](https://github.com/tannguyenho/snow-rise), làm cho app desktop trên Windows.

## Có gì

- **Hôm nay, Tuần này, Bảng, Lịch**: kéo thả việc giữa các ngày và vào giờ trên lịch, đổi độ dài khối giờ.
- **Tập trung**: timer cho việc và subtask, giờ nghỉ, cửa sổ PiP luôn nổi.
- **Số liệu**: Kế hoạch và Thực tế theo ngày, channel, mục tiêu, cỡ việc; xuất CSV.
- **Lưu trữ, mục tiêu, việc lặp, thùng rác, tìm kiếm.**
- **Thêm việc nhanh** từ bất kỳ ứng dụng nào bằng Ctrl + Alt + N.
- **Lịch Google** qua connector Google Calendar của Claude, chỉ khi bạn bấm Kết nối.
- **19 tool cho Claude**: đọc ngày, tuần, số liệu; thêm và sửa việc, mục tiêu, bản ghi thời gian.

Danh sách đầy đủ, cách từng phần đã được kiểm và các giới hạn: [docs/snow-rise-mod.md](docs/snow-rise-mod.md).

## Cài

Trong phiên Claude Code ở terminal:

```
/plugin install snow-rise --marketplace tannguyenho/snow-rive-claude
```

Từ PowerShell:

```powershell
claude plugin install snow-rise --marketplace tannguyenho/snow-rive-claude
```

Trong app desktop: nút + cạnh ô nhập › Plugins › Add marketplace, điền `tannguyenho/snow-rive-claude`, rồi Add plugin.

Mở pane bằng `/viec`. Các lệnh khác: `/them`, `/kehoach`, `/tongket`, `/pip`.

## Mod làm gì trên máy

- Dữ liệu nằm trên máy bạn, trong kho của Claude Code. Mod không có máy chủ riêng. Những gì Claude đọc qua tool thì đi vào cuộc trò chuyện như mọi kết quả tool khác.
- Mod chạy hai script PowerShell: `quick/quick.ps1` (phím tắt toàn máy, biểu tượng ở khay, thông báo, cửa sổ thêm việc nhanh) và `pip/pip.ps1` (cửa sổ PiP). Tắt được trong Cài đặt › Phím tắt và cửa sổ.
- Mod chỉ ghi tệp vào `Downloads` và `Documents/Snow Rise`, khi bạn bấm Xuất, Nhập hoặc bật Tự sao lưu.

## Chạy từ mã nguồn

```powershell
claude --plugin-dir D:\App\snow-rive-claude
```

Bản cài và bản chạy từ thư mục giữ dữ liệu ở hai kho khác nhau. Chuyển qua lại bằng Cài đặt › Dữ liệu › Xuất và Nhập.

Kiểm kiểu, kiểm mod và chạy test: xem [CLAUDE.md](CLAUDE.md).

## Nguồn

- Biểu tượng: [Solar Icon Set](https://github.com/480-Design/Solar-Icon-Set) của 480 Design, giấy phép [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), đã gộp nét và làm tròn toạ độ.
- Bố cục học theo Sunsama. Mod không liên quan tới Sunsama và không dùng logo, ảnh hay mã nguồn của họ.

Repo chưa chọn giấy phép.
