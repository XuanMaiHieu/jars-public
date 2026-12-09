# Kiến trúc Jars

> App ghi chú thu/chi cá nhân theo tháng. Một nguồn code → **Web (chính)** + **Android APK (dự phòng)**.
> Cập nhật: 2026-11-15 · Trạng thái: **Đã chốt** (thay đổi phải ghi vào §9 Nhật ký quyết định)

## 1. Bối cảnh & ràng buộc

| Ràng buộc | Hệ quả thiết kế |
|---|---|
| Một người dùng duy nhất, không đăng nhập | Không có user/auth trong code. Web mở công khai. |
| Web là kênh chính (máy tính + iOS qua trình duyệt) | Web phải responsive, nhanh, là nơi trải nghiệm tốt nhất. |
| Android chỉ là dự phòng khi server chết | App phải **tự chạy hoàn toàn** (core + DB trong app), **không phụ thuộc server**. |
| Hai DB độc lập, cùng đồng bộ qua Google Sheet | Google Sheet là trạm trung chuyển duy nhất giữa web và app. Xem [sync-protocol.md](sync-protocol.md). |
| Viết tính năng 1 lần | Logic, schema, UI dùng chung tuyệt đối; chỉ khác lớp "adapter" cho từng nền tảng. |
| Server: laptop i3-5010U, RAM 3.7GB, SSD 120GB, Ubuntu 22.04 | SQLite + Node, không chạy thứ gì nặng (không Postgres, không headless browser). |

## 2. Tổng quan

```
┌──────────────── WEB (chính) ────────────────┐      ┌────── ANDROID (dự phòng) ──────┐
│  Trình duyệt (desktop / iOS Safari)          │      │  APK (Expo, React Native)       │
│   └ apps/client (Expo web build)             │      │   └ apps/client (native)        │
│        │ HttpDataService (Hono RPC)          │      │        │ LocalDataService       │
│        ▼                                     │      │        ▼                        │
│  apps/server (Hono, Node 22)                 │      │   packages/core (in-app)        │
│   └ packages/core                            │      │   └ SQLite (expo-sqlite)        │
│   └ SQLite (better-sqlite3, file)            │      │   └ SyncScheduler (60s/15p)     │
│   └ SyncScheduler (60s)                      │      │                                 │
└───────────────────┬──────────────────────────┘      └───────────────┬─────────────────┘
                    │  Sheets API v4 (service account)                │
                    └──────────────►  GOOGLE SHEET  ◄─────────────────┘
                          tabs: transactions | categories | sync_log
```

## 3. Cấu trúc monorepo

```
jars/
├─ apps/
│  ├─ client/          Expo (Expo Router). Build ra: web tĩnh (server phục vụ) + APK Android
│  │  ├─ app/          routes (màn hình)
│  │  └─ src/data/     HttpDataService (web) · LocalDataService (native) — chọn theo Platform.OS
│  └─ server/          Hono + @hono/node-server. API /api/*, phục vụ web build ở /, chạy sync
├─ packages/
│  ├─ core/            domain thuần TS: types, zod schema, services (CRUD, thống kê tháng),
│  │                   DataService interface, sync engine, Sheets client (fetch REST), importer
│  ├─ db/              Drizzle schema (sqlite-core) + migrations SQL (dùng chung 2 nền tảng)
│  └─ ui/              design tokens (dark/light), component dùng chung (theo design phase)
├─ tools/              script: import xlsx, seed, kiểm tra sheet
├─ docs/               tài liệu (file này)
├─ AGENTS.md           quy ước cho mọi agent (Claude, agy)
└─ CLAUDE.md           hướng dẫn riêng cho Claude orchestrator
```

**Quy tắc phụ thuộc** (kiểm bằng lint, vi phạm = fail):
`core` → chỉ `db` (types) + thư viện thuần JS · `db` → không phụ thuộc gói nội bộ ·
`ui` → không biết dữ liệu · `client` → `core`, `db`, `ui` · `server` → `core`, `db`.
`core` **không được** import Node API, React, React Native hay Expo.

## 4. Công nghệ

| Lớp | Lựa chọn | Lý do |
|---|---|---|
| Ngôn ngữ | TypeScript strict, ESM | Một ngôn ngữ cho tất cả |
| Monorepo | pnpm workspaces | Nhẹ, Expo hỗ trợ tốt |
| Client | Expo (SDK stable mới nhất lúc dựng) + Expo Router | Native Android + web từ một code |
| Styling | NativeWind (Tailwind cho RN) + CSS variables cho theme | Dark/light bằng token, chạy cả web và native |
| Font | **Nunito** mặc định + 20 font tuỳ chọn, file TTF trong `packages/ui/assets/fonts` (400/600/700, OFL) | Một nguồn font cho web (`@font-face`) và Android (`expo-font`). Chỉ tải font đang chọn khi khởi động, font khác tải khi người dùng chọn |
| Server | Hono + @hono/node-server, Node 22 | Nhẹ, Hono RPC cho client gõ kiểu end-to-end |
| ORM | Drizzle ORM | Hỗ trợ sẵn **cả** `better-sqlite3` và `expo-sqlite` với cùng schema |
| DB | SQLite (server: file `data/jars.db`, app: expo-sqlite) | Cùng dialect, cùng migration |
| Validation | zod | Dùng chung client/server/sync |
| Sheets | REST v4 qua `fetch` + ký JWT service account bằng thư viện thuần JS | Chạy được cả Node lẫn React Native (không dùng `googleapis`) |
| Test | Vitest (core, db, server) · Jest + RNTL (client, hạn chế) | Nhanh |
| Lint/format | Biome | Một công cụ, nhanh |
| Chạy nền Android | `expo-background-task` | Đồng bộ ~15 phút khi app đóng |

## 5. Mô hình dữ liệu

Tất cả bảng đồng bộ có **4 cột đồng bộ**: `updated_at`, `deleted_at`, `origin`, và `id` là UUID.

```ts
categories {
  id          text  PK      // UUID v4 (danh mục import: UUID v5 tất định, xem §7)
  name        text  NOT NULL UNIQUE (trong số chưa xoá)
  type        text  NOT NULL // 'income' | 'expense'
  icon        text  NULL     // tên icon trong bộ icon của design system
  color       text  NULL     // token màu
  sort_order  int   NOT NULL DEFAULT 0
  updated_at  text  NOT NULL // ISO 8601 UTC, độ chính xác ms
  deleted_at  text  NULL
  origin      text  NOT NULL // 'web' | 'android' | 'import'
}

transactions {
  id           text PK
  occurred_at  text NOT NULL   // ISO 8601 có offset +07:00 (vd 2026-11-14T08:56:00+07:00)
  category_id  text NOT NULL → categories.id
  amount       int  NOT NULL   // VND, luôn > 0. Thu/chi suy ra từ category.type
  note         text NULL
  updated_at, deleted_at, origin   // như trên
}

balance_checkpoints {             // "Chốt số dư" (ADR 17, PRD-02 §2)
  id           text PK         // UUID v4 (bản migrate từ "Tháng cũ": UUID v5 tất định)
  at           text NOT NULL   // ISO 8601 +07:00, chuẩn hoá bằng toVnIso (như occurred_at)
  amount       int  NOT NULL   // VND, ĐƯỢC PHÉP âm hoặc 0. CHECK typeof = integer
  note         text NULL
  updated_at, deleted_at, origin   // như trên
}

meta { key text PK, value text }   // cục bộ, KHÔNG đồng bộ: device_id, last_sync_at, cờ migration dữ liệu…
```

Quy tắc:
- **Không bao giờ xoá cứng**. Xoá = set `deleted_at` + `updated_at`. Query mặc định lọc `deleted_at IS NULL`.
- Mọi ghi đều cập nhật `updated_at = now()` (do `core` làm, không để UI tự set).
- Tiền là **số nguyên VND**. Không float ở bất kỳ đâu.
- Tên danh mục được `trim()` + chuẩn hoá Unicode **NFC** khi ghi và khi pull; so trùng tên không phân biệt hoa/thường ("Cafe" = "cafe").
- Múi giờ hiển thị cố định `Asia/Ho_Chi_Minh`. "Tháng" = theo giờ VN.
- Danh mục đã xoá vẫn hiển thị tên trong giao dịch cũ, nhưng không xuất hiện trong ô chọn.
- **Số dư** không lưu, tính lại mỗi lần đọc từ lần chốt gần nhất (`balanceAt` / `monthBalances` trong `@jars/core`, PRD-02 §2.1). SQL chỉ trả tổng thu − chi theo khoảng thời gian; chuỗi số dư là hàm thuần (nhận danh sách lần chốt đã sắp theo `(at, id)`). Giao dịch có `occurred_at` trùng đúng `at` của lần chốt được tính là **trước** lần chốt. Tháng M = `[start, nextStart)`: `opening` = số dư ngay trước `start` (= `closing` tháng trước), `closing` = số dư ngay trước `nextStart`, `adjustments` = tổng điều chỉnh của các lần chốt có `at ∈ [start, nextStart)`; khi `opening ≠ null` luôn có `opening + income − expense + adjustments = closing`. `startCheckpoint` = lần chốt đúng 00:00 ngày 1 (để UI hiện "Đầu tháng · chốt 01/11" khi `opening = null`).

## 6. DataService — hợp đồng dùng chung

UI **chỉ** nói chuyện qua interface này (định nghĩa trong `packages/core`):

```ts
interface DataService {
  // giao dịch
  listTransactions(q: { month: string /* 'YYYY-MM' */ }): Promise<Transaction[]>
  getMonthSummary(month: string): Promise<MonthSummary>
  //   { income, expense, balance /* thu − chi tháng */,
  //     opening, closing: number | null, adjustments: number, projected: boolean,
  //     startCheckpoint: { at, amount } | null }   // lần chốt đúng 00:00 ngày 1
  createTransaction(input: TransactionInput): Promise<Transaction>
  updateTransaction(id: string, patch: Partial<TransactionInput>): Promise<Transaction>
  deleteTransaction(id: string): Promise<void>
  // danh mục
  listCategories(opts?: { includeDeleted?: boolean }): Promise<Category[]>
  createCategory(input: CategoryInput): Promise<Category>
  updateCategory(id: string, patch: Partial<CategoryInput>): Promise<Category>
  deleteCategory(id: string): Promise<void>
  // thống kê
  getStats(q: { period: "week" | "month" | "year"; anchor: string /* YYYY-MM-DD */ }): Promise<StatsResult>
  // số dư (ADR 17)
  listCheckpoints(q?: { month?: string }): Promise<CheckpointListItem[]>  // + adjustment: number | null
  createCheckpoint(input: { at: string; amount: number; note?: string | null }): Promise<Checkpoint>
  updateCheckpoint(id: string, patch: Partial<CheckpointInput>): Promise<Checkpoint>
  deleteCheckpoint(id: string): Promise<void>
  getBalance(at?: string): Promise<{ balance: number | null; checkpoint: Checkpoint | null }>
  // đồng bộ
  getSyncStatus(): Promise<SyncStatus>      // lastSyncAt, lastResult, running, recentLogs
  syncNow(): Promise<SyncResult>
}
```

- **LocalDataService** (`core`): gọi thẳng services + Drizzle. Dùng trên Android **và** bên trong server.
- **HttpDataService** (`client/src/data`): gọi `apps/server` qua Hono RPC. Dùng trên web.
- Server = các route Hono mỏng bọc LocalDataService 1-1. Thêm method vào interface → TypeScript buộc cả 3 chỗ phải cập nhật.

## 7. Nhập dữ liệu ban đầu

Nguồn: `../bookkeeping_export_*.xlsx` (export từ app iOS "Sổ Thu Chi"), 1 sheet `Data`: `Ngày | Phân loại | Ghi chú | Số tiền`.
- `Ngày` dạng `HH:mm d/M/yy`, giờ VN → `occurred_at` ISO +07:00.
- `Số tiền` là chuỗi số nguyên có dấu → `amount = abs`, dấu xác định `type` của danh mục.
- 50 danh mục, mỗi danh mục một dấu duy nhất (7 thu, 43 chi).
- **85 giao dịch trùng phút** → không có khoá tự nhiên. ID tất định: `uuidv5(NAMESPACE, ngày|phânloại|ghichú|sốtiền|thứ_tự_lặp)` → import chạy lại không nhân đôi.
- Importer chạy trên **server** (CLI `pnpm --filter @jars/tools import:xlsx <file> --db <path> [--dry-run] [--strict]`, code ở `tools/src/import/`), rồi sync đẩy lên Sheet. Android lấy về qua sync lần đầu.

## 8. Triển khai

| | Web | Android |
|---|---|---|
| Build | `expo export -p web` → `apps/client/dist` | `expo prebuild` + Gradle `assembleRelease` (JDK 17 + Android SDK) hoặc EAS Build |
| Chạy | `apps/server` (systemd service) phục vụ API + dist | Cài APK thủ công (sideload) |
| DB | `/var/lib/jars/jars.db` + backup hằng ngày (sqlite `.backup`) | expo-sqlite trong app |
| Bí mật | Dev: `.env` ở gốc repo + khóa trong `key/` (cả hai gitignore). Prod: `/etc/jars/env` | Nhúng lúc build từ `.env` (APK cá nhân, **không phát tán**) |
| Public | Cloudflare Tunnel, **không auth** (quyết định của chủ app) | — |

## 9. Nhật ký quyết định (ADR rút gọn)

| # | Ngày | Quyết định | Lý do / đã loại |
|---|---|---|---|
| 1 | 2026-11-15 | Expo (RN + web) cho client | Loại Capacitor (Android kém native), Flutter (web nặng) |
| 2 | 2026-11-15 | Google Sheet là hub đồng bộ, cả web và Android đều ghi | Android phải sống được khi server chết. Loại phương án server làm hub |
| 3 | 2026-11-15 | SQLite cả hai phía, Drizzle chung schema | Một người dùng, máy yếu; chung migration |
| 4 | 2026-11-15 | Không auth cho web | Chủ app chấp nhận rủi ro: ai có URL đều xem/sửa được |
| 5 | 2026-11-15 | Service account cho Sheets, key nhúng trong APK | APK chỉ dùng cá nhân |
| 6 | 2026-11-15 | Đồng bộ đối chiếu toàn bộ mỗi chu kỳ (full reconcile, LWW) thay vì cờ `dirty` | Dữ liệu nhỏ (~2k dòng); tự chữa lệch; đơn giản hơn |
| 7 | 2026-11-15 | Dark mode mặc định, có chuyển light; 1 design system cho web + app | Yêu cầu chủ app |
| 8 | 2026-11-15 | Font chuẩn Nunito; cài đặt đổi font trong 21 font đã kiểm đủ dấu tiếng Việt | Yêu cầu chủ app. Nunito không có số tabular → số tiền căn phải, không dựa vào `tnum` |
| 9 | 2026-11-15 | Design làm dạng artifact HTML (claude.ai), không dùng Figma | Yêu cầu chủ app; token viết thẳng thành CSS variables → chuyển sang NativeWind |
| 10 | 2026-11-15 | **TypeScript ghim 6.0.x**; `module: ESNext` + `moduleResolution: Bundler`, import nội bộ không đuôi `.js`; gói export thẳng `src/index.ts` (server chạy bằng `tsx`, Expo/Metro đọc TS trực tiếp) | TS 7 (native) bỏ API JS → Expo, drizzle-kit hỏng. Đuôi `.js` của NodeNext làm Metro không resolve được. Nâng TS 7 khi hệ sinh thái hỗ trợ |
| 11 | 2026-11-15 | Core nhận `JarsDb = BaseSQLiteDatabase<'sync', unknown, typeof schema>`, **không có lớp Db adapter**. Server: `drizzle-orm/better-sqlite3`; Android: `drizzle-orm/expo-sqlite/driver` + `openDatabaseSync` | Spike F-03: driver expo của Drizzle là sync, transaction/savepoint giống better-sqlite3; cùng hàm chạy đúng trên cả hai |
| 12 | 2026-11-15 | Callback transaction trong core **phải đồng bộ**, chỉ qua helper `runTx` (chặn Promise ở type + runtime). Không dùng `db.$count()` | Callback async: better-sqlite3 ném lỗi, expo **commit ngay, mất nguyên tử không báo lỗi**. `$count` trả Promise |
| 13 | 2026-11-15 | Một thư mục `packages/db/migrations` (drizzle-kit `driver: 'expo'`). Server: migrator better-sqlite3 (folder); client: migrator expo + `migrations.js` (babel inline-import, Metro `sourceExts += sql`), gọi ở `apps/client` | Cùng `SQLiteSyncDialect.migrate`. Migrator expo import `react` nên không nằm trong core. Không sửa migration đã áp |
| 14 | 2026-11-15 | Ký RS256 bằng module core tự viết (BigInt + CRT, SHA-256 từ `@noble/hashes`), sau interface `Rs256Signer`; dự phòng `jsrsasign`. Bắt buộc test đối chiếu `node:crypto` (ở `tools/`) | Google chấp nhận; Hermes 180 ms vs 1150 ms; 7 KB vs 300 KB. Chỉ ký khoá của chính mình. Loại `node-forge` (cần `crypto`), `micro-rsa-dsa-dh` (không PEM/CRT) |
| 15 | 2026-11-15 | Core không dùng kiểu DOM/Node (`lib: ES2022`, `types: []`); `fetch` tiêm qua `FetchLike`; base64url/utf8 tự viết; UUID `uuid` lib, client polyfill `crypto.getRandomValues` bằng `expo-crypto` ở entry | Hermes không có `crypto` (`uuid.v4()` lỗi), không `Buffer`, `URLSearchParams` RN thiếu |
| 16 | 2026-11-15 | Component trong `@jars/ui` (export qua `@jars/ui/components`) tô màu bằng bảng màu lấy từ context (`JarsUiProvider`: mode, palette, `familyFor`) + `style`, KHÔNG dùng class NativeWind; gốc `@jars/ui` không import react-native. Màn hình trong `apps/client` được dùng NativeWind cho bố cục | Chạy giống hệt web/native, không phụ thuộc Tailwind quét `packages/ui`, không vướng biến CSS trong `Modal`; test Vitest không kéo react-native |
| 17 | 2026-11-16 | Số dư = bảng đồng bộ mới `balance_checkpoints` (lần "Chốt số dư": `at`, `amount` có thể âm) + tab Sheet thứ 4 `balance_checkpoints` (A–C hiển thị, D–J máy đọc; LWW + xoá mềm như `transactions`). Bỏ danh mục "Tháng cũ": migration dữ liệu một lần trong core (`migrateLegacyThangCu`, chỉ khớp **id cố định** của danh mục do importer tạo, không khớp theo tên; cờ `meta` chỉ đặt khi DB đã có dữ liệu; id checkpoint `uuidv5("checkpoint:"+tx.id)`, nội dung + `updated_at` tất định) chạy khi mở DB, trước chu kỳ sync đầu tiên (server: `openDatabase`; Android: `getNativeContext`), và lại sau mỗi chu kỳ sync có pull cho tới khi cờ được đặt (`withLegacyMigration`, cho DB trống lúc khởi động). Số dư tính khi đọc, không cache; `MonthSummary` thêm `opening`, `closing`, `adjustments`, `projected`, `startCheckpoint` | Cách cũ (khoản Thu "Tháng cũ" mỗi tháng) làm sai Thu nhập, sai tỷ lệ chi/thu, quên là đứt chuỗi. Loại: lưu số dư theo tháng (phải tính lại khi sửa giao dịch cũ), giao dịch điều chỉnh tự động (làm bẩn Thu/Chi). Không giữ tương thích APK v1 |
| 18 | 2026-11-18 | Ngân sách = 2 bảng đồng bộ mới `budgets` (phạm vi `all/include/exclude`, `category_ids` là **một ô JSON đã sắp xếp** để đổi phạm vi là một lần ghi LWW) + `budget_amounts` (lịch sử hạn mức theo `effective_from`, id `uuidv5("budget-amount:"+budget_id+":"+effective_from)` để 2 máy đặt cùng kỳ trùng id). Không FK giữa chúng (sync tới không theo thứ tự). Số liệu (đã chi, chuyển dư, nhịp, trạng thái) tính khi đọc, không lưu. Migration `0002_budgets_loans` (PRD-04) | Gộp hạn mức vào `budgets` làm sai kỳ cũ khi đổi hạn mức. Loại bảng nối budget↔category (đổi phạm vi thành nhiều dòng LWW rời nhau, dễ lệch giữa 2 máy) |
| 19 | 2026-11-18 | Mượn · nợ = 2 bảng đồng bộ mới `loans` (người, chiều `lend/borrow`, hạn trả) + `loan_entries` (`principal/repayment/forgive`, số nguyên > 0). **Không ghi vào `transactions`**: chỉ đổi Số dư (`MonthSummary.loanNet`, `getBalance`), không vào Thu/Chi, Thống kê, Ngân sách, Tìm kiếm. `forgive` = xoá nợ, không đổi Số dư. Chuyển giao dịch Chi cũ sang mượn chỉ khi người dùng bấm, có hoàn tác (PRD-05). Cùng migration `0002` | Chủ app chọn (18/11). Loại: thêm loại giao dịch "mượn/trả" trong `transactions` (mọi chỗ cộng Thu/Chi phải lọc, sót một chỗ là sai số; đổi cấu trúc tab Sheet giao dịch); loại: nhét vào `budgets` (khác bản chất: hạn mức vs tiền thật) |
| 20 | 2026-11-30 | Hũ = 5 bảng đồng bộ LWW thuần mới (migration `0003_jars`, PRD-04 v2): `jars` (`spend/saving/goal`, mục tiêu có `parent_id`/`target`/`deadline`/`feed_bps`), `jar_categories` (1 dòng/danh mục, id `uuidv5("jar-cat:"+category_id)`), `jar_entries` (sổ cái `allocate/seed/transfer/release`, số nguyên có dấu ≠ 0; `allocate` id `uuidv5("jar-alloc:"+source_tx_id+":"+jar_id)` để 2 máy chia cùng khoản thu không nhân đôi), `income_rules` (`category_ids` + `lines` là ô JSON; `lines` khoá snake_case), `jar_overrides` (1 dòng/giao dịch, id `uuidv5("jar-ovr:"+transaction_id)`). Không FK, không đổi `transactions`/`categories`. Số dư hũ, Chưa chia tính khi đọc; mượn nợ cộng vào hũ `saving` đầu tiên | Hũ có số dư thật thay hạn mức đoán trước (Ngân sách v1 chưa lên prod). Loại: cột `jar_id` trong `transactions` (đổi tab Sheet giao dịch, mỗi lần chi phải chọn hũ); loại: bảng nối nhiều-nhiều danh mục↔hũ (một danh mục phải thuộc đúng 1 hũ) |
| 21 | 2026-11-30 | Đầu tư = 3 bảng đồng bộ LWW thuần mới (migration `0004_investments`, PRD-06): `investments` (vị thế: `asset`, `product`, `provider`), `investment_entries` (`buy/sell`, `qty_milli` = phần nghìn chỉ, `amount` VND nguyên > 0), `asset_prices` (giá cuối ngày theo tiệm + sản phẩm, id `uuidv5("price:"+provider+":"+product+":"+date)`). **Không ghi `transactions`**: mua/bán chỉ đổi Số dư qua `investNet` (như `loanNet`, ADR 19) và cộng vào hũ `saving` đầu tiên; không vào Thu/Chi, Thống kê, Tìm kiếm, công thức chia. Giá vàng chỉ server lấy (Phú Quý HTML, PNJ, BTMC; không trộn tiệm), lưu `asset_prices` rồi đồng bộ để Android đọc. Giá trị, vốn bình quân, Tổng tài sản tính khi đọc. Mobile: Danh mục vào Cài đặt, tab Đầu tư thay chỗ | Chủ app duyệt 30/11. Loại: ghi mua vàng là Chi (sai Số dư/Thống kê, Tăng trưởng không nhận chi); loại: gọi bot Discord lấy giá (dự án khác, không có HTTP, tắt bot là mất giá) |
| 22 | 2026-12-01 | Bạc lấy qua BTMC cho Phú Quý, Bảo Tín Minh Châu, Ancarat; tách quy cách. `qty_milli` giữ nghĩa phần nghìn chỉ; giá bạc VND/lượng với `priceUnitMilli`; migration 0005 rebuild CHECK. | Loại: lưu kg, gộp một dòng/hãng, Phú Quý HTML riêng. |
| 23 | 2026-12-02 | Mục tiêu tách **số cố định mỗi tháng**: thêm cột đồng bộ `feed_monthly` (VND nguyên > 0, nullable) vào `jars` + 1 cột tab Hũ trên Sheet, migration `0006`. Mục tiêu `goal` có đúng một trong `feed_bps`/`feed_monthly` (cả hai NULL với kind khác). Mỗi lần hũ mẹ được nạp X: mục tiêu % lấy `floor(X·bps/10000)` trước (như cũ), phần còn lại cho mục tiêu cố định theo `deadline` gần nhất trước (hoà → `sort_order`), mỗi cái lấy `min(còn lại, feed_monthly − đã nhận trong tháng giờ VN, target − số dư)`; hũ mẹ giữ dư. **Không bù** tháng thiếu. "Đã nhận trong tháng" = tổng entry `allocate` (dương, chưa xoá mềm) vào mục tiêu có khoản thu nguồn cùng tháng VN (theo `occurred_at` của khoản thu nguồn), trừ entry của chính khoản thu đang chia — không phân biệt sớm/muộn, không tự động chia lại khoản khác (khoản chia trước lấy quota trước); tính khi đọc (không lưu thêm). Giới hạn: hai máy offline cùng chia thu vào cùng goal cố định trong một tháng có thể vượt quota; không tự tính lại (hiếm, chấp nhận). Nhãn "Tháng này X / Y" trên thẻ mục tiêu tính theo entry trong tháng hiện tại, có thể lệch quota core khi chia lại khoản thu tháng trước (chấp nhận, chỉ hiển thị). | Chủ app duyệt 02/12. Loại: quy đổi số cố định ra % theo mức nạp TB (số thật dao động theo thu nhập); loại: bù tháng thiếu (hũ mẹ hụt dây chuyền); loại: chia đều theo tỉ lệ khi thiếu (bảo hiểm có hạn cứng nên ưu tiên hạn gần) |
| 24 | 2026-12-02 | **Duyệt 02/12/2026.** Khoản cố định trong hũ (PRD-07) = 2 bảng LWW thuần mới `jar_bills` (`jar_id, name, amount > 0, due_day 1–31, category_id?, start_month, end_month?, sort_order`) + `jar_bill_marks` (`bill_id, month YYYY-MM, kind paid/skip, transaction_id?`; id `paid` = `uuidv5("bill-paid:"+transaction_id)`, `skip` = `uuidv5("bill-skip:"+bill_id+":"+month)`) — `paid` thắng `skip` khi tính, 2 tab Sheet mới, migration `0007`. Không chuyển tiền, không ghi `jar_entries`: "đang giữ" = Σ (số tiền − chi thật đã đánh dấu) của khoản tháng hiện tại, "còn tiêu được" = số dư − đang giữ, tính khi đọc. Số đã chi lấy từ giao dịch sống, không lưu trong mark. Đánh dấu chỉ khi người dùng bấm (gợi ý theo danh mục/số tiền/ngày). | Loại: mỗi khoản là một hũ mục tiêu tháng (phải chuyển tiền mỗi tháng, tách số dư ra khỏi hũ mẹ); dùng lại Ngân sách (đã ngừng sync từ ADR 20, hạn mức không chứng minh có tiền); tự khớp theo danh mục (một danh mục nhiều khoản → khớp nhầm). |
| 25 | 2026-12-02 | **Duyệt 02/12/2026.** Mục tiêu định kỳ + chi cho kỳ (PRD-08): `jars` thêm 2 cột đồng bộ cuối tab Hũ `renew_months` (1–36?) và `cycle_start` (ngày?) + bảng LWW thuần `goal_cycle_marks` (`jar_id, cycle_start, cycle_deadline, kind skip`, id `uuidv5("goal-skip:"+jar_id+":"+cycle_start+":"+cycle_deadline)`, chỉ hiệu lực với mốc hiện tại và khi kỳ không có chi), cùng migration `0007`. Kỳ k hạn `deadline + k·N tháng`, kỳ hiện tại (mục tiêu không lặp luôn kỳ 0), xếp chi vào kỳ (FIFO, chi trước cho kỳ sau khi kỳ đã đủ, chi dư không sang kỳ sau) và "còn thiếu = target × số kỳ tính − (số dư + chi tính)" đều **tính khi đọc**, không có thao tác ghi "gia hạn". Sửa target/hạn/N đặt mốc = đầu kỳ hiện tại. Một hàm `goalRoom` thay mọi `target − số dư` (`allocateIncome`, preview, `applyAllocation`, gợi ý mức nạp). Cột `status` của mục tiêu chỉ còn quyết định đóng/chưa đóng; bỏ `reconcileGoalStatuses`, `reached` cũ đọc như chưa đóng. Bỏ giới hạn 3 mục tiêu đang chạy, giữ Σ `feed_bps` ≤ 100% mỗi hũ mẹ. | Loại: ghi đè `deadline`/`status` khi đến hạn (2 máy offline cùng ghi → LWW giành nhau, cần job định kỳ); bảng lịch sử kỳ (thêm đồng bộ mà không cần thiết vì kỳ suy ra được); mỗi kỳ nạp thêm đủ target (chủ app chọn bù tới target). |
| 26 | 2026-12-07 | **Duyệt 07/12/2026.** Đóng mục tiêu sạch sổ (Hướng 2): hũ mục tiêu `status = "closed"` **giữ nguyên các `jar_overrides`** đã gắn trong thời gian hoạt động (chỉ thả rơi & bù qua `compensateFallenOverrides` khi xoá mềm `deleted_at IS NOT NULL`). Bỏ gọi `compensateFallenOverrides` khi đóng mục tiêu trong `updateJar`; đóng mục tiêu chỉ sinh duy nhất 1 bút toán chuyển số dư còn lại (`balance`) về hũ mẹ (hoặc `release` về Chưa chia). UI đóng dùng `CloseGoalSheet` (`ResponsiveSheet`: Drawer trên mobile, Popup trên desktop) hiển thị rõ Đã nạp / Đã chi / Hoàn về (hoặc Bù từ). Bất biến tổng tiền hệ thống giữ nguyên. | Loại: Hướng 1 giữ cơ chế thả rơi + bù khi đóng và chỉ sửa ghi chú (sổ hũ mẹ vẫn xuất hiện cặp dòng `−X` và `+X` gây rối mắt). |
| 27 | 2026-12-08 | **Duyệt 08/12/2026.** Giới hạn chi tháng trên từng hũ chi tiêu (`jars.monthly_limit`) + Chuyển dư về `Tăng trưởng` (PA 5): thêm cột đồng bộ `monthly_limit` (VND nguyên > 0, nullable; chỉ hợp lệ với `kind = "spend"`, `NULL` với `saving`/`goal`) vào `jars` và cuối `JAR_SYNC_COLUMNS` (migration `0008`). Giới hạn áp dụng cho chi tiêu ngoài khoản cố định (`jar_bills`): với từng `(bill_id, mark.month)` có mark `paid` sống nối tới giao dịch chi sống trong tháng hiệu lực và thuộc hũ `bill.jar_id`, phần loại trừ = `min(Σ đã chi trong tháng, bill.amount)`; phần **vượt** khoản cố định (`max(0, Σ − bill.amount)`) tính trừ vào giới hạn tháng, phần chi **dư** dưới kế hoạch không cộng thêm vào giới hạn. `Chuyển dư về Tăng trưởng` đặt duy nhất dạng Header Quick Pill (`PA 5`) trong chi tiết hũ chi tiêu → mở `SweepSurplusSheet` gọi `transferBetweenJars` thường (ghi chú `Chốt dư tháng MM/YYYY về Tăng trưởng`, không thêm bảng mới, hoàn tác được). | Loại: giới hạn cứng chặn ghi chi; tách khái niệm mới "chi linh hoạt"; tự động quét dư cuối tháng không qua xác nhận; cộng phần tiết kiệm khoản cố định vào giới hạn chi tháng. |
| 28 | 2026-12-09 | **Duyệt 09/12/2026.** Nguồn giá bạc trực tiếp chính chủ + fallback BTMC: thêm parser `phuquy-silver-html` (`https://giabac.phuquygroup.vn/`, bảng giá bạc Phú Quý, bỏ qua mỹ nghệ & thương hiệu khác) và `ancarat-silver-html` (`https://giabac.ancarat.com/bac`, nhóm `Bạc tích trữ 999 bản Capsule`). `price-sources` ưu tiên nguồn trực tiếp trước `btmc`; `fetcher` dùng chung tập `freshInCycle` để nguồn fallback (`btmc`) chỉ lấp các quy cách bị thiếu hoặc lỗi, không ghi đè giá trực tiếp và chạy được cả khi thiếu `BTMC_API_KEY`. | Loại: phụ thuộc hoàn toàn `api.btmc.vn` cho bạc Phú Quý & Ancarat (chậm, thiếu `10L` Phú Quý / `1L` Ancarat, sai lệch giá 1kg Ancarat). |
