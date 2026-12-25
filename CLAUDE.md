# CLAUDE.md

Mod `snow-rise` cho Claude Code: bản thử nghiệm của app lập kế hoạch ngày [Snow Rise](https://github.com/tannguyenho/snow-rise). Tài liệu, chữ trên màn và trao đổi bằng tiếng Việt.

## Bản đồ

| Chỗ | Chứa gì | Đọc khi |
|---|---|---|
| `docs/snow-rise-mod.md` | Tính năng đã có, cách đã kiểm, API đã dùng, tool cho Claude, mô hình dữ liệu, bẫy đã gặp, việc chưa làm | Trước khi sửa code; mục 8 là các bẫy |
| `docs/DESIGN.md` | Số đo giao diện Sunsama và cách mod vẽ lại từng element | Sửa bất cứ thứ gì nhìn thấy được |
| `hooks/` | Mã nguồn mod; `register.tsx` là điểm vào | Bản đồ từng file ở mục 1 của `docs/snow-rise-mod.md` |
| `quick/`, `pip/` | Hai cửa sổ Windows viết bằng PowerShell | Sửa phím tắt toàn máy, khay, thêm việc nhanh, PiP |
| `types/index.d.ts` | Kiểu dữ liệu của mod | Thêm hay đổi trường dữ liệu |
| `tests/` | Test; `kit.ts` là đồ dùng chung | Mọi thay đổi hành vi |

Đặc tả sản phẩm, thuật ngữ (`context/GLOSSARY.md`) và ADR nằm ở repo `tannguyenho/snow-rise`. Mã như FR-WIN-32, NT-TB-05, ADR-0004 trỏ về đó. Quyết định sản phẩm ghi ở repo đó, không ghi ở đây.

## Khi sửa

- Thêm bớt tính năng, tool hay kiểu dữ liệu thì sửa `docs/snow-rise-mod.md` trong cùng lượt, cả dòng "Cập nhật", và tăng `version` trong `.claude-plugin/plugin.json`.
- Đổi giao diện thì sửa `docs/DESIGN.md` trước, rồi mới sửa code.
- Cột "Đã kiểm bằng" ghi đúng cách đã kiểm: test, gọi thật, hay nhìn bằng mắt. Chưa kiểm thì ghi chưa kiểm.
- Thêm trường dữ liệu thì cho mặc định trong `EMPTY` và `normalize` (`hooks/model.ts`), và đổi `shape` của atom trong `hooks/io.ts`. Dữ liệu bản cũ phải đọc được.
- Giao diện gọn: ít nút, không nút Lưu cạnh ô nhập, không hộp hỏi xác nhận, không chữ giải thích.

## Kiểm

Dùng đúng `claude.exe` mà app desktop đang chạy, ở `%APPDATA%\Claude\claude-code\<phiên bản>\<mã>\`. Bản `claude` trên PATH có thể cũ và chưa biết các sự kiện của mod.

```powershell
& $C plugin validate .
```

```powershell
& $C plugin test .
```

```powershell
npx --yes -p typescript tsc -p . --noUnusedLocals
```

`tsc` cần `.claude-plugin/types/`. Claude Code tự sinh thư mục này khi nạp mod bằng `--plugin-dir`; nó không nằm trong git.

Test đạt chưa nói được giao diện có ổn không: bộ test kiểm cây phần tử, không kiểm hình.
