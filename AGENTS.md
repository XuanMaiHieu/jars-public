# AGENTS.md — quy ước cho mọi agent làm việc trong repo Jars

Đọc trước khi làm: `docs/architecture.md`, `docs/dev-workflow.md`, task card của bạn trong `docs/epics/`.
Nếu task đụng đồng bộ: đọc thêm `docs/sync-protocol.md`.

## Luật cứng
1. **Chỉ sửa file trong "Phạm vi file" của task card.** Cần sửa ngoài phạm vi → dừng, ghi rõ lý do trong báo cáo.
2. **Không đổi hợp đồng chung** (`DataService`, Drizzle schema, migration, cấu trúc Sheet) trừ khi task nói rõ.
3. Tiền là **số nguyên VND**. Không dùng float/`number` có phần thập phân cho tiền.
4. **Không xoá cứng** bản ghi. Xoá = set `deleted_at` + `updated_at`.
5. `updated_at` do `packages/core` set, không set ở UI hay route.
6. `packages/core` không import Node API, React, React Native, Expo.
7. TypeScript strict, cấm `any` (dùng `unknown` + zod). ESM.
8. Mọi logic mới phải có test Vitest. Không viết test rỗng/luôn pass.
9. Không commit vào `main`, không push, không đổi git config.
10. Không đọc/ghi file bí mật (`*.json` service account, `.env*`). Dùng biến môi trường.

## Tổ chức file (bắt buộc, reviewer kiểm)
1. **Một file = một trách nhiệm.** Tên file nói đúng việc nó làm (`goal-cycles.ts`, `bill-reserve.ts`), không đặt `utils.ts`, `helpers.ts`, `misc.ts`.
2. **≤ 300 dòng mỗi file code** (test ≤ 400). Sắp vượt → tách theo trách nhiệm trước khi thêm code. File đang > 300 dòng: **không làm nó dài thêm** — logic mới vào file mới rồi import; chỉ tách file cũ khi task card cho phép.
3. **Hàm ≤ 50 dòng**, lồng ≤ 3 cấp. Dài hơn → tách hàm con có tên nói rõ việc.
4. **Tách lớp rõ ràng:**
   - Hàm thuần (tính toán, không DB/IO) ở `packages/core/src/<miền>/`; service (đọc/ghi DB, gọi hàm thuần) ở `packages/core/src/services/<miền>/`.
   - Màn hình client: logic thuần trong `*-logic.ts` (có test), component chỉ hiển thị; mỗi component con một file.
5. **Type:**
   - Type hợp đồng dùng chung (DataService, view, input) ở `packages/core/src/domain/`; type nội bộ một module khai báo ngay đầu file đó, không export nếu không ai dùng.
   - Mỗi type một tên, không khai lại cùng hình dạng ở nhiều nơi; dùng `Pick`/`Omit` thay vì chép.
   - Ưu tiên union có nhãn (`kind: 'paid' | 'skip'`) thay vì nhiều cờ boolean; không `any`, không ép `as` để né lỗi.
6. **Thứ tự trong file:** import → type → hằng số → hàm export chính → hàm phụ nội bộ. Export qua `index.ts` của module; không import sâu vào file nội bộ của module khác.
7. **Test đặt cạnh file** (`x.ts` ↔ `x.test.ts`), mỗi quy tắc nghiệp vụ một `it` có tên tiếng Việt nói quy tắc.
8. Báo cáo khi xong phải liệt kê **số dòng các file mới/đã sửa** (`wc -l`).

## Lệnh
```bash
pnpm i
pnpm verify        # phải xanh trước khi báo xong
pnpm --filter <pkg> test
```

## Quy ước code
- Tên file kebab-case; component React PascalCase.
- Import nội bộ qua tên gói: `@jars/core`, `@jars/db`, `@jars/ui`.
- Ngày giờ: ISO 8601; hiển thị theo `Asia/Ho_Chi_Minh`. Dùng helper trong `@jars/core/time`, không tự `new Date().toLocaleString()`.
- UI: chỉ dùng design token trong `@jars/ui` (màu, khoảng cách, chữ). Không hardcode mã màu.
- Văn bản hiển thị: tiếng Việt.

## Báo cáo khi xong
Viết ngắn: đã làm gì · file đã đổi · output `pnpm verify` (dòng tổng kết) · điều chưa chắc/cần người quyết.
