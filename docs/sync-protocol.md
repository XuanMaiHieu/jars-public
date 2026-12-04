# Giao thức đồng bộ qua Google Sheet

> Phần rủi ro nhất của hệ thống. Mọi thay đổi ở file này cần Opus review.
> Liên quan: [architecture.md](architecture.md) §5, §9 (ADR 2, 6)

## 1. Mô hình

- Mỗi bên (server web, app Android) có **SQLite riêng** = bản sao đầy đủ.
- Google Sheet = **trạm chung**. Không bên nào là "chủ".
- Mỗi chu kỳ: **đọc toàn bộ Sheet → đối chiếu từng bản ghi theo `id` → bên nào `updated_at` lớn hơn thì thắng → ghi phần chênh lệch về cả hai phía**.
- Vì đối chiếu toàn bộ nên hệ thống **tự chữa lệch**: lần sync hỏng/ghi đè nhầm sẽ được sửa ở chu kỳ sau.

## 2. Cấu trúc Sheet

Một spreadsheet, 17 tab do app quản lý: `transactions`, `categories`, `sync_log`, `balance_checkpoints` (ADR 17), `loans`, `loan_entries` (ADR 19), `jars`, `jar_categories`, `jar_entries`, `income_rules`, `jar_overrides` (ADR 20, J-02), `investments`, `investment_entries`, `asset_prices` (ADR 21, I-02), `jar_bills`, `jar_bill_marks` (ADR 24), `goal_cycle_marks` (ADR 25) (G-03b). `ensureTabs` tự tạo tab còn thiếu ở chu kỳ đầu của mỗi tiến trình (Sheet cũ được thêm các tab mới ở cuối, dữ liệu cũ giữ nguyên). Khi thêm cột vào tab có sẵn, cột mới **bắt buộc ở cuối**; nếu header cũ là tiền tố chính xác của header mới, `ensureTabs` chỉ ghi nối các ô header mới, không ghi lại hay dịch bất kỳ hàng dữ liệu nào (ô mới thiếu ở dòng cũ đọc là `null`). Tab khác trên Sheet (vd. `budgets`, `budget_amounts` cũ) không bị đụng tới. Hàng 1 là header **cố định** (sync kiểm tra header trước khi làm gì; sai → dừng, ghi log lỗi).

### Tab `transactions`
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Ngày | `dd/MM/yyyy HH:mm` (giờ VN) | người |
| B | Phân loại | tên danh mục | người |
| C | Ghi chú | note | người |
| D | Số tiền | số có dấu (`-28000` / `+1500000`) | người |
| E | id | UUID | máy |
| F | category_id | UUID | máy |
| G | occurred_at | ISO +07:00 | máy |
| H | amount | số nguyên dương | máy |
| I | updated_at | ISO UTC ms | máy |
| J | deleted_at | ISO hoặc rỗng | máy |
| K | origin | web / android / import | máy |
| L | note | ghi chú (bản máy đọc; cột C chỉ là bản hiển thị) | máy |

- **Máy chỉ đọc cột E–L**. Cột A–D là bản hiển thị do máy ghi ra cho dễ đọc; sửa tay A–D **không** được đồng bộ (giai đoạn 1).
- Dòng đã xoá mềm vẫn nằm trên sheet (có `deleted_at`). Có thể dùng Filter view để ẩn.

### Tab `categories`
`id | name | type | icon | color | sort_order | updated_at | deleted_at | origin`

### Tab `balance_checkpoints` (ADR 17)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Ngày | `dd/MM/yyyy HH:mm` (giờ VN) | người |
| B | Số dư | số tiền đã đếm (có thể âm) | người |
| C | Ghi chú | note | người |
| D | id | UUID | máy |
| E | at | ISO +07:00 | máy |
| F | amount | số nguyên, **được phép âm / 0** | máy |
| G | updated_at | ISO UTC ms | máy |
| H | deleted_at | ISO hoặc rỗng | máy |
| I | origin | web / android / import | máy |
| J | note | ghi chú (bản máy đọc) | máy |

- Như `transactions`: **máy chỉ đọc D–J**, sửa tay A–C không được đồng bộ. Dòng chỉ có A–C → `MALFORMED_REMOTE_ROW`.
- `reconcile`: LWW theo `updated_at` + xoá mềm, giống hệt `transactions`, xử lý **sau** categories và transactions; không có khoá ngoại, không có fixup (gộp/đổi tên/trỏ lại) nào.
- Migration "Tháng cũ" → lần chốt chỉ nhận danh mục theo **id cố định** của importer (không theo tên, để máy migrate muộn không xoá nhầm danh mục người dùng tự tạo rồi lan qua sync); chạy khi mở DB và sau mỗi chu kỳ có pull cho tới khi đặt cờ. Chạy ở cả web lẫn Android vẫn ra **cùng một bản ghi** (id, nội dung, `updated_at` tất định theo giao dịch gốc) → không xung đột; người dùng sửa lần chốt sau đó luôn thắng.

### Bảng "LWW thuần" (`balance_checkpoints`, `loans`, `loan_entries`, `jars`, `jar_categories`, `jar_entries`, `income_rules`, `jar_overrides`, `investments`, `investment_entries`, `asset_prices`, `jar_bills`, `jar_bill_marks`, `goal_cycle_marks`)
Mười bốn bảng này dùng chung **một đặc tả** (`packages/core/src/sync/lww-tables.ts`, `LWW_TABLES`): codec, so sánh nội dung, tab, range đọc, cách đọc/ghi SQLite. Luật chung:
- LWW theo dòng trên `updated_at` (hoà → remote, `TIE_DIFFERENT_CONTENT`), xoá mềm (`deleted_at`), **không fixup, không khoá ngoại**: dòng có thể tới không theo thứ tự (khoản trước khoản mượn, dòng sổ cái / gán danh mục trước hũ) và được lưu nguyên văn; SQLite cũng không có FK giữa các bảng này.
- Tab = 1–3 cột hiển thị bên trái (máy ghi, **không bao giờ đọc lại**; sửa tay không đồng bộ) + cột máy đọc theo `*_SYNC_COLUMNS` (`@jars/db/sync-columns`), đúng thứ tự.
- Dòng chỉ có cột hiển thị, hoặc cột máy đọc không hợp lệ → `MALFORMED_REMOTE_ROW`: chu kỳ vẫn chạy cho các dòng khác; nếu id đọc được và có ở local (và không có dòng hợp lệ nào cùng id) thì dòng hỏng bị **ghi đè** bằng bản local (`repaired: true`).
- Thứ tự xử lý trong `reconcile` / ghi local / append: sau categories, transactions; theo `LWW_TABLE_KEYS` = checkpoints, loans, loan_entries, jars, jar_categories, jar_entries, income_rules, jar_overrides, investments, investment_entries, asset_prices, jar_bills, jar_bill_marks, goal_cycle_marks.
- **Cột hiển thị có thể cũ**: cột hiển thị tra cứu dòng khác (người, còn nợ, tên hũ, tên danh mục) theo trạng thái cuối của chu kỳ, nhưng **chỉ được ghi khi chính dòng đó được append / ghi đè** (giống `transactions`, `balance_checkpoints`). Khi dòng KHÁC đổi (thêm khoản trả → "Còn nợ" của khoản mượn; đổi tên hũ → cột "Hũ" của `jar_categories` / `jar_entries`), cột hiển thị của dòng này **giữ giá trị cũ** cho tới lần dòng đó được ghi lại. App không bao giờ đọc các cột này. Không có cơ chế ghi riêng cột hiển thị: nó có thể để lại dòng chỉ có A–C (khi máy khác vừa xoá trắng dòng đó → `MALFORMED_REMOTE_ROW` mãi), đè giá trị mới hơn của máy khác, và không hội tụ khi web/Android khác phiên bản nhãn.

### `budgets`, `budget_amounts` (ADR 18) — **ngừng đồng bộ** (J-02, PRD-04 v2 §11 Q1)
Ngân sách v1 chưa lên prod và được thay bằng Hũ. Hai bảng **vẫn giữ trong SQLite** (không xoá migration, service cũ vẫn chạy), nhưng không còn trong `SYNCED_TABLES` / `LWW_TABLE_KEYS`: chu kỳ sync **không tạo, không đọc, không ghi** hai tab này. Sheet đã có hai tab đó thì để nguyên (không xoá, không kiểm header); dòng local không được đẩy lên, dòng trên Sheet không được kéo về.

### Tab `loans` (ADR 19)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Người | person | người |
| B | Chiều | `Cho mượn` / `Đi mượn` | người |
| C | Còn nợ | `loanTotals(...).outstanding` của các khoản **chưa xoá** lúc dòng này được ghi (có thể cũ, xem trên) | người |
| D–K | `id, direction, person, note, due_date, updated_at, deleted_at, origin` | | máy |

`person` theo `loanPersonSchema` (≤ 60), `note` ≤ 500, `due_date` `YYYY-MM-DD` hoặc rỗng.

### Tab `loan_entries` (ADR 19)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Người | person của khoản mượn (rỗng nếu không tra được) | người |
| B | Loại | gốc: `Cho mượn`/`Đi mượn`; trả: `Nhận trả`/`Trả nợ`; `Xoá nợ` (không tra được khoản mượn: `Gốc`/`Trả`/`Xoá nợ`) | người |
| C | Số tiền | amount | người |
| D–L | `id, loan_id, kind, amount, occurred_at, note, updated_at, deleted_at, origin` | | máy |

`kind` ∈ `principal/repayment/forgive`; `amount` nguyên > 0; `occurred_at` chuẩn hoá `+07:00` như `transactions`.

### Tab `jars` (ADR 20)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Tên | tên hũ | người |
| B | Loại | `Chi tiêu` / `Tích luỹ` / `Mục tiêu` | người |
| C | Hũ mẹ | tên hũ mẹ của mục tiêu (rỗng nếu không có / không tra được) | người |
| D–U | `id, name, icon, color, kind, parent_id, start_date, target, deadline, feed_bps, status, sort_order, updated_at, deleted_at, origin, feed_monthly, renew_months, cycle_start` | | máy |

Kiểm khi pull: `name` theo `jarNameSchema`; `kind` ∈ `spend/saving/goal`, `status` ∈ `active/reached/closed`; `parent_id` UUID hoặc rỗng; `start_date`/`deadline` `YYYY-MM-DD`; `target` nguyên > 0 hoặc rỗng; `feed_bps` nguyên 0–10000 hoặc rỗng; `feed_monthly` nguyên > 0 hoặc rỗng; `renew_months` nguyên 1–36 hoặc rỗng; `cycle_start` `YYYY-MM-DD` hoặc rỗng; `sort_order` nguyên ≥ 0 (rỗng = 0); luật chéo `jarShapeIssues` (mục tiêu phải có `target`/`deadline` và đúng một trong `feed_bps`/`feed_monthly`, hũ khác không có cả `renew_months`/`cycle_start`; hạn ≥ ngày bắt đầu; `cycle_start` ≥ ngày bắt đầu; hạn ≥ `cycle_start`). Luật cần DB (hũ mẹ là Hưởng thụ/Tăng trưởng, Σ `feed_bps` ≤ 100%…) **không** kiểm khi pull.

Nâng header: tab cũ có header là **tiền tố** của header chuẩn và dài ít nhất tới `origin` (S-11: tới `origin`; S-12: tới `feed_monthly`) → `ensureTabs` chỉ ghi nối các ô header còn thiếu, không đụng dữ liệu; ô thiếu ở dòng cũ đọc là rỗng (ADR 23, 25).

### Tab `jar_categories` (ADR 20)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Danh mục | tên danh mục | người |
| B | Hũ | tên hũ | người |
| C–H | `id, category_id, jar_id, updated_at, deleted_at, origin` | | máy |

1 dòng / danh mục: `id = jarCategoryId(category_id)` (uuidv5). Khi pull **bắt buộc** `id` đúng bằng `jarCategoryId(category_id)` — sai (gõ tay, sửa `category_id`) → `MALFORMED_REMOTE_ROW`. Nhờ vậy hai máy gán cùng danh mục vào hai hũ khác nhau luôn ra **cùng id** → LWW giữ một dòng, không bao giờ vướng UNIQUE `category_id` ở SQLite. Bỏ gán = xoá mềm.

### Tab `jar_entries` (ADR 20)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Hũ | tên hũ | người |
| B | Loại | `Chia thu nhập` / `Nạp ban đầu` / `Chuyển` / `Trả về Chưa chia` | người |
| C | Số tiền | amount (có dấu) | người |
| D–N | `id, jar_id, kind, amount, occurred_at, source_tx_id, transfer_group, note, updated_at, deleted_at, origin` | | máy |

`kind` ∈ `allocate/seed/transfer/release`; `amount` số nguyên an toàn **≠ 0**, dấu theo loại: `allocate`/`seed` > 0, `release` < 0, `transfer` âm hoặc dương; `occurred_at` chuẩn hoá `+07:00`; `source_tx_id`/`transfer_group` UUID hoặc rỗng, `allocate` bắt buộc có `source_tx_id`, `transfer` bắt buộc có `transfer_group`. Dòng `allocate` **bắt buộc** `id = jarAllocationEntryId(source_tx_id, jar_id)` (sai → `MALFORMED_REMOTE_ROW`) → hai máy chia cùng một khoản thu ra cùng id, LWW giữ một bản, không nhân đôi.

### Tab `income_rules` (ADR 20)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Tên | tên công thức | người |
| B | Danh mục thu | tên các danh mục thu (thứ tự id; không tra được bị bỏ); `Mặc định` khi `category_ids` rỗng | người |
| C–K | `id, name, category_ids, lines, auto_apply, sort_order, updated_at, deleted_at, origin` | | máy |

`category_ids` = **ô JSON mảng UUID** (rỗng ô / không phải JSON / không phải mảng UUID → hỏng; chuẩn hoá bỏ trùng + sắp xếp; `[]` = công thức mặc định). `lines` = **ô JSON** `[{"jar_id","kind","value"?}]` khoá snake_case, kiểm bằng `incomeRuleLinesJsonSchema` (đúng 1 `remainder`, Σ% ≤ 100%, mỗi hũ 1 dòng, `fixed` nguyên ≥ 0, `percent` 0–10000 bp); ghi ra bằng `serializeIncomeRuleLines`. `auto_apply` 0/1 (bắt buộc). Luật cần DB (một danh mục chỉ thuộc 1 công thức, ≤ 1 mặc định) **không** kiểm khi pull. Dòng `income_rules` **local** có ô JSON hỏng (`lines` / `category_ids`) bị bỏ khỏi snapshot: không đẩy lên (không đoán thành `[]` đè bản tốt trên Sheet), không bị ghi đè; runner log `invalid_local_rows` (warn).

### Tab `jar_overrides` (ADR 20)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Hũ | tên hũ được tính cho giao dịch | người |
| B–G | `id, transaction_id, jar_id, updated_at, deleted_at, origin` | | máy |

1 dòng / giao dịch: `id = jarOverrideId(transaction_id)`, kiểm khi pull như `jar_categories` (UNIQUE `transaction_id`). Bỏ override = xoá mềm. Tab `transactions` không đổi.

### Tab `jar_bills` (ADR 24)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Hũ | tên hũ của khoản | người |
| B–M | `id, jar_id, name, amount, due_day, category_id, start_month, end_month, sort_order, updated_at, deleted_at, origin` | | máy |

Kiểm khi pull: `name` theo `jarBillInputSchema` (1–40 ký tự); `amount` nguyên > 0; `due_day` nguyên 1–31; `category_id` UUID hoặc rỗng; `start_month`/`end_month` `YYYY-MM`, `end_month` rỗng hoặc ≥ `start_month`. LWW thuần. Bước 5b (gộp danh mục trùng tên) trỏ lại `category_id` sang danh mục thắng.

### Tab `jar_bill_marks` (ADR 24)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Khoản | tên khoản cố định | người |
| B–I | `id, bill_id, month, kind, transaction_id, updated_at, deleted_at, origin` | | máy |

Kiểm khi pull: `kind` ∈ `paid/skip`; `paid` ⇔ `transaction_id` UUID; **id tất định**: `paid` = `uuidv5("bill-paid:"+transaction_id)`, `skip` = `uuidv5("bill-skip:"+bill_id+":"+month)`; sai → `MALFORMED_REMOTE_ROW`. LWW thuần. `paid` thắng `skip` khi tính (PRD-07 §3.2), không xử lý ở sync.

### Tab `goal_cycle_marks` (ADR 25)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Mục tiêu | tên hũ mục tiêu | người |
| B–I | `id, jar_id, cycle_start, cycle_deadline, kind, updated_at, deleted_at, origin` | | máy |

Kiểm khi pull: ngày `YYYY-MM-DD`, `cycle_deadline` ≥ `cycle_start`; `kind = skip`; **id tất định** `uuidv5("goal-skip:"+jar_id+":"+cycle_start+":"+cycle_deadline)`; sai → `MALFORMED_REMOTE_ROW`. LWW thuần; hiệu lực tính khi đọc (PRD-08 §2.4).

### Tab `investments` (ADR 21)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Tên | tên vị thế | người |
| B | Sản phẩm | `Nhẫn tròn 999.9` / `SJC miếng` | người |
| C | Tiệm | `Phú Quý` / `PNJ` / `Bảo Tín Minh Châu` | người |
| D–M | `id, asset, product, provider, name, note, sort_order, updated_at, deleted_at, origin` | | máy |

`asset` ∈ `gold/silver`; vàng chỉ `ring/sjc`, bạc chỉ `silver_1l/silver_5l/silver_10l/silver_500g/silver_1kg`; provider thêm `ancarat`. Sai cặp asset/product là `MALFORMED_REMOTE_ROW`.

### Tab `investment_entries` (ADR 21)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Vị thế | tên vị thế | người |
| B | Loại | `Mua 2 chỉ` / `Bán 0,5 chỉ` | người |
| C | Số tiền | amount | người |
| D–M | `id, investment_id, kind, qty_milli, amount, occurred_at, note, updated_at, deleted_at, origin` | | máy |

`kind` ∈ `buy/sell`; `qty_milli` (phần nghìn chỉ) và `amount` số nguyên an toàn **> 0**; `occurred_at` chuẩn hoá `+07:00`. "Đang giữ không âm" chỉ kiểm khi ghi local; dữ liệu đồng bộ lệch (hai máy cùng bán) vẫn được lưu, khi tính thì đang giữ âm hiển thị là 0.

### Tab `asset_prices` (ADR 21)
| Cột | Header | Nội dung | Ai đọc |
|---|---|---|---|
| A | Ngày | date | người |
| B | Tiệm · sản phẩm | vd. `Phú Quý · Nhẫn tròn 999.9` | người |
| C | Giá mua vào | buy | người |
| D–M | `id, provider, product, date, buy, sell, fetched_at, updated_at, deleted_at, origin` | | máy |

1 dòng / tiệm + sản phẩm + ngày: **bắt buộc** `id = assetPriceId(provider, product, date)` = `uuidv5("price:"+provider+":"+product+":"+date)` (sai → `MALFORMED_REMOTE_ROW`) → hai máy ghi giá cùng ngày ra cùng id, LWW giữ một bản. `buy`, `sell` số nguyên > 0 (vàng VNĐ/chỉ, bạc VNĐ/lượng), `buy ≤ sell`; `date` `YYYY-MM-DD` giờ VN; `fetched_at` ISO.

### Hũ khi gộp danh mục trùng tên (reconcile bước 5b)
Cùng luật với bước trỏ lại giao dịch (§3 "Hai danh mục sống trùng tên"): mỗi danh mục **đã xoá mềm** có một danh mục sống cùng loại cùng name key (bên thắng) thì, trong cùng chu kỳ, tất định (duyệt theo id) và idempotent:
- `jar_categories`: dòng còn sống của danh mục thua bị xoá mềm; nếu danh mục thắng **chưa** có dòng sống thì ghi dòng `jarCategoryId(thắng)` (mới hoặc hồi sinh) trỏ cùng hũ. Danh mục thắng đã có dòng sống → giữ nguyên dòng đó.
- `income_rules.category_ids`: id danh mục thua thay bằng id danh mục thắng, bỏ trùng, sắp xếp.
- `jar_bills.category_id` (khoản còn sống): id danh mục thua thay bằng id danh mục thắng (ADR 24).
- Mọi dòng đổi được bump `updated_at` → ghi local và đẩy lên Sheet như dòng pull/push thường. Ví dụ: web có "Cafe" (A) gán Thiết yếu, Android offline tạo "Cafe" (B < A) → sau sync B thuộc Thiết yếu, dòng của A xoá mềm.

### UNIQUE `category_id` / `transaction_id` khi ghi local
Dòng pull về luôn có id tất định (kiểm khi decode). Nếu local còn dòng khác id giữ cùng `category_id` / `transaction_id` (id cũ không tất định, sửa tay), insert sẽ vỡ UNIQUE và rollback cả lần apply — xoá mềm cũng không giải phóng giá trị UNIQUE. Vì vậy khi **insert**, dòng local đó được **đổi khoá** sang id tất định, giữ nội dung mới hơn (LWW); khi **update** mà vướng → bỏ qua ghi (`local_writes_skipped`), chu kỳ sau thử lại.

### Tab `sync_log`
`at | origin | device_id | pulled | pushed | conflicts | duration_ms | status | error`
- Chỉ ghi khi chu kỳ **có thay đổi** (pulled + pushed > 0) **hoặc lỗi**. Chu kỳ "không có gì" không ghi (tránh 1.440 dòng/ngày); chỉ có conflict (vd. dòng gõ tay không đọc được, lặp mãi) cũng không ghi — xem ở màn Đồng bộ (`status().conflicts`). Lỗi **xác thực / mạng / 429 / 5xx** không ghi (lệnh ghi log cũng sẽ lỗi như vậy), lỗi header không ghi (tab chưa được kiểm), chỉ hiện ở màn Đồng bộ (`recentLogs`).

## 3. Thuật toán một chu kỳ

```
sync():
  if running: return            // khoá trong tiến trình, 1 chu kỳ tại một thời điểm
  t0 = now()
  remote = sheets.batchGet([transactions!A:L, categories!A:I, balance_checkpoints!A:J,
                            loans!A:K, loan_entries!A:L, jars!A:U, jar_categories!A:H,
                            jar_entries!A:N, income_rules!A:K, jar_overrides!A:G,
                            investments!A:M, investment_entries!A:M, asset_prices!A:M,
                            jar_bills!A:M, jar_bill_marks!A:I, goal_cycle_marks!A:I])   // 1 request
  validateHeaders(remote) else fail("HEADER_MISMATCH")
  local  = db.readAll()          // cả bản đã xoá mềm

  plan = reconcile(local, remote) // hàm THUẦN, test kỹ nhất
    với mỗi id trong (local ∪ remote):
      chỉ local            → push.append
      chỉ remote           → pull.insert
      cả hai, L.u > R.u    → push.update(rowIndex)
      cả hai, R.u > L.u    → pull.update
      bằng nhau            → bỏ qua
      (L.u = local.updated_at, R.u = remote.updated_at)
    categories xử lý TRƯỚC transactions (khoá ngoại); 14 bảng LWW thuần sau cùng (độc lập)

  sheets.batchUpdate(plan.push.update)      // 1 request, theo rowIndex đọc ở bước trên
  sheets.append(plan.push.append)           // 1 request/tab có dòng mới (16 tab dữ liệu), range neo ở dòng cuối của lần đọc (vd `transactions!A57:L`) → không chèn vào chỗ trống phía trên
  db.transaction(() => apply(plan.pull))    // ghi local nguyên tử
  if pulled+pushed > 0 or (error and not auth/network/header): sheets.append(sync_log, row)
  meta.last_sync_at = t0
```

### Quy tắc cạnh
- **Hoà (`updated_at` bằng nhau, nội dung khác)**: ưu tiên bản remote (xác định, hai phía hội tụ).
- **Ghi cục bộ xảy ra trong lúc đang sync**: bản đó có `updated_at` > snapshot → chu kỳ sau tự đẩy lên. Không mất dữ liệu.
- **Hai danh mục sống trùng tên, khác `id`** (2 máy cùng tạo "Cafe" lúc offline, hoặc đổi tên đụng nhau): DB có unique index trên tên chưa xoá → pull thẳng sẽ lỗi cả chu kỳ. Xử lý trong `reconcile` sau bước LWW, nhóm theo `categoryNameKey`, duyệt nhóm theo thứ tự key (tất định):
  - **Cùng loại → gộp**: bên thắng = **`id` nhỏ hơn** (không đổi theo lần sửa → mọi thiết bị tự tính ra cùng bên thắng; KHÔNG dùng `updated_at`). Bên thua bị xoá mềm, mọi transaction của nó trỏ sang bên thắng (bump `updated_at` để được đẩy lên). Conflict `DUPLICATE_CATEGORY_NAME_MERGED`.
  - **Khác loại (thu vs chi) → KHÔNG gộp** (gộp sẽ đổi nghĩa/dấu tiền): `id` nhỏ hơn giữ tên; bên kia đổi tên thành `"<tên> (thu)"` / `"<tên> (chi)"` theo loại của nó (trùng nữa thì thêm ` 2`, ` 3`…, cắt tên gốc để ≤ 40 ký tự), bump `updated_at`, giao dịch giữ nguyên. Conflict `DUPLICATE_CATEGORY_NAME_RENAMED`.
  - **Gom giao dịch bị treo** (mỗi chu kỳ, tất định, idempotent): transaction sống mà category cuối cùng đã bị xoá mềm VÀ tồn tại đúng một category sống cùng loại cùng name key → trỏ sang category đó (bump `updated_at`, đẩy lên). Trường hợp máy khác offline thêm giao dịch vào category vừa bị gộp. Không có category tương ứng → giữ nguyên (category do người dùng xoá; FR-12). Hệ quả có chủ đích: người dùng xoá "Cafe" rồi tạo lại "Cafe" cùng loại → giao dịch cũ tự chuyển sang danh mục mới.
- **Pull một transaction có `category_id` chưa có ở local**: không xảy ra vì categories xử lý trước; nếu vẫn thiếu (sheet bị sửa tay) → bỏ qua dòng đó, ghi `conflicts++`, log cảnh báo.
- **Sheet trống (lần đầu)**: tạo 17 tab + header nếu thiếu, rồi chạy bình thường (mọi thứ local = push.append).
- **App Android lần đầu**: local trống → mọi thứ = pull.insert.
- **Lỗi mạng / 429 / 5xx**: không ghi gì local, retry chu kỳ sau với backoff (60s → 2p → 5p, tối đa 15p). 401/403 hoặc header sai → dừng tự động, báo lỗi cấu hình trên màn Đồng bộ; chỉ "Đồng bộ ngay" thành công mới gỡ. Trạng thái dừng/backoff lưu trong `meta` (sống qua khởi động lại / tác vụ nền).
- **rowIndex lệch** (ai đó sort/xoá dòng tay giữa bước đọc và ghi): ghi có thể đè nhầm dòng. Chu kỳ sau đối chiếu sẽ thấy id lệch → sửa lại. Hướng dẫn chủ app: **không sort/xoá dòng tay**, dùng Filter view.
- **`occurred_at` luôn lưu dạng `+07:00`**: truy vấn tháng so sánh chuỗi, nên mọi đường ghi (service, import, pull từ sheet) phải chuẩn hoá bằng `toVnIso`; dòng sheet có `occurred_at` không đọc được → `MALFORMED_REMOTE_ROW`. `updated_at` thì so sánh theo thời điểm thật (không so chuỗi).
- **Đồng hồ thiết bị**: LWW dựa vào giờ máy. Server dùng NTP; Android dùng giờ mạng. Chấp nhận.

### Vì sao an toàn khi hai bên cùng ghi
- Gần như không xảy ra (Android chỉ dùng khi server chết).
- `append` là thao tác nguyên tử phía Google → hai bên thêm dòng mới cùng lúc không đè nhau. Google chèn (INSERT_ROWS) ngay sau khối liền mạch bắt đầu ở dòng đầu của range, nên range được neo ở dòng cuối đã đọc: dòng trống ở giữa (dòng trùng đã xoá trắng, ô chủ app xoá tay) không nhận dòng mới và không làm xô lệch rowIndex của bên kia.
- `update` theo rowIndex có thể va chạm hiếm hoi → full reconcile chữa ở chu kỳ sau.

## 4. Lịch chạy

| Bên | Trigger |
|---|---|
| Server | `setInterval` 60s, luôn chạy · sau mỗi lần ghi (debounce 3s) · khi khởi động |
| Android – foreground | mở app · quay lại foreground · sau mỗi lần ghi (debounce 3s) · 60s/lần khi có mạng (NetInfo) |
| Android – background | `expo-background-task`, tối thiểu ~15 phút (giới hạn của Android) |

Quota Google Sheets: 60 request/phút/người dùng. Mỗi chu kỳ = 1 đọc + 0–18 ghi (≤ 1 batchUpdate, ≤ 16 append dữ liệu, ≤ 1 append `sync_log`; append rỗng không gửi request — thực tế một lần sửa chỉ chạm 1–2 tab); chu kỳ đầu của mỗi tiến trình thêm `ensureTabs` (1–2 đọc + 0–2 ghi) → 2 bên chạy 60s/lần ≤ ~38 request/phút (trường hợp xấu nhất).

## 5. Xác thực Google

- Service account (Google Cloud) + share spreadsheet cho email của service account (quyền Editor).
- Ký JWT RS256 → đổi lấy access token (hạn 1 giờ, cache trong bộ nhớ, làm mới trước 5 phút).
- Thư viện ký phải chạy được trên **cả Node và React Native** (không phụ thuộc WebCrypto). Lựa chọn cụ thể chốt ở task spike `F-03`.

## 6. Kiểm thử bắt buộc

- `reconcile()` là hàm thuần → **unit test bảng** cho mọi nhánh ở §3 (≥ 20 case), gồm hoà, xoá mềm hai phía, hồi sinh (remote xoá, local sửa sau), category thiếu.
- **Fake Sheets** (in-memory, cùng interface) cho integration test: 2 "thiết bị" + 1 sheet giả, kịch bản ghi đan xen, kiểm hội tụ sau ≤ 2 chu kỳ.
- **Property test**: chuỗi thao tác ngẫu nhiên trên 2 thiết bị → sau khi sync xong cả hai và sheet bằng nhau.
- **Khoản cố định / bỏ qua kỳ (G-03b)**: codec round trip + từng luật `MALFORMED_REMOTE_ROW` (kể cả id tất định sai); hội tụ 2 máy offline: `paid` ở máy A + `skip` ở máy B cùng khoản cùng tháng → cả hai dòng sống ở cả hai máy; hai máy đánh dấu cùng giao dịch cho hai khoản → cùng id, LWW giữ một; hai máy bỏ qua cùng kỳ → một dòng; sửa mục tiêu (đổi mốc) đan xen bỏ qua kỳ cũ → giữ cả hai; gộp danh mục trùng tên trỏ `jar_bills.category_id` sang danh mục thắng.
- Smoke test với Sheet thật (spreadsheet riêng `Jars-dev`) trước khi bật production.
