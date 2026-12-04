# Jars

Ứng dụng quản lý tài chính cá nhân theo tháng, thiết kế theo mô hình **offline-first** và đồng bộ 2 chiều qua **Google Sheet**. Một nguồn code TypeScript duy nhất chạy cho cả **Web** (Hono server + Expo Web) và **Android APK** (Expo React Native + SQLite nội bộ).

## Tính năng chính

- **Thu / Chi & Chốt số dư:** ghi nhận giao dịch theo danh mục, chốt số dư tiền thực tế để tính chuỗi mở/đóng từng tháng, tìm kiếm tiếng Việt không dấu (kể cả cú pháp tiền `50k`, `1tr5`), thống kê tuần/tháng/năm và chế độ ẩn số dư.
- **Hệ thống Hũ & Chia thu nhập:** phân bổ tiền vào các hũ Chi tiêu / Tích luỹ / Mục tiêu theo công thức tự động (cố định, phần trăm, phần còn lại), chuyển tiền giữa các hũ và theo dõi chi tiết biến động.
- **Khoản cố định & Mục tiêu định kỳ:** giữ tiền dự phòng cho các khoản chi cố định hằng tháng, tích chọn đánh dấu đã chi ngay trong form thêm/sửa giao dịch; mục tiêu tự lặp theo chu kỳ `N` tháng và xếp chi FIFO.
- **Mượn · Nợ:** theo dõi cho mượn, đi mượn, trả một phần, tất toán và xoá nợ (chỉ tác động số dư, không làm sai lệch báo cáo Thu/Chi).
- **Đầu tư Vàng · Bạc:** quản lý vị thế theo tiệm và quy cách, tính vốn bình quân, lãi/lỗ đã chốt và chưa chốt, tổng tài sản và biểu đồ biến động theo ngày.
- **Đồng bộ 2 chiều qua Google Sheet:** mỗi bên (server & Android) giữ bản SQLite độc lập, đối chiếu toàn bộ bảng theo `updated_at` (Last-Write-Wins), xoá mềm (`deleted_at`) và dùng UUIDv5 tất định chống trùng lặp khi ghi offline.
- **Giao diện & Tuỳ chọn:** Dark/Light mode dùng chung design token (`@jars/ui`), hỗ trợ 21 font tiếng Việt, kèm bot Discord tuỳ chọn để nhập nhanh và báo cáo hằng ngày.

## Giao diện (dữ liệu minh hoạ)

### Desktop

| Tháng & Thêm giao dịch | Hệ thống Hũ & Khoản cố định |
|---|---|
| ![Màn Tháng Desktop](docs/screenshots/desktop-month.png) | ![Màn Hũ Desktop](docs/screenshots/desktop-jars.png) |

| Đầu tư Vàng · Bạc & Tổng tài sản | Thống kê Thu / Chi |
|---|---|
| ![Màn Đầu tư Desktop](docs/screenshots/desktop-investments.png) | ![Màn Thống kê Desktop](docs/screenshots/desktop-stats.png) |

### Mobile

| Tháng | Hũ |
|---|---|
| <img src="docs/screenshots/mobile-month.png" width="280" alt="Màn Tháng Mobile" /> | <img src="docs/screenshots/mobile-jars.png" width="280" alt="Màn Hũ Mobile" /> |

## Công nghệ & Cấu trúc monorepo

```text
jars/
├─ apps/
│  ├─ client/        Expo (Expo Router) + NativeWind — build Web tĩnh & Android APK
│  └─ server/        Hono + Node 22 — API /api/*, phục vụ Web, chạy sync nền & bot Discord
├─ packages/
│  ├─ core/          Domain thuần TS, zod schemas, services, sync engine & Sheets REST client
│  ├─ db/            Drizzle ORM (sqlite-core) + SQL migrations dùng chung Web & Android
│  └─ ui/            Design tokens (dark/light), font & component dùng chung
├─ tools/            Script CLI: kiểm tra secret bundle, ping Sheet, import xlsx, export public
└─ deploy/           Cấu hình PM2, backup SQLite & script build APK release
```

## Cài đặt & Chạy local

Yêu cầu **Node.js ≥ 22** và **pnpm 12**.

```bash
pnpm i
cp .env.example .env
```

Điền `SHEET_ID` và đặt file JSON service account vào `key/` theo hướng dẫn trong `.env.example` (cả `.env` và `key/` đều đã được `.gitignore`), sau đó chạy:

```bash
# Chạy API server + sync nền
pnpm dev:server

# Chạy giao diện web (Expo) ở terminal khác
pnpm dev:web
```

Các lệnh kiểm tra & build thường dùng:

```bash
# Kiểm tra typecheck, lint (Biome), dependency boundaries & toàn bộ test Vitest
pnpm verify

# Build web tĩnh và kiểm tra không rò rỉ secret vào bundle client
pnpm build:web && pnpm check:web-secrets
```

## Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Kiến trúc tổng quan, công nghệ, mô hình dữ liệu & nhật ký quyết định (ADR) |
| [docs/sync-protocol.md](docs/sync-protocol.md) | Giao thức đồng bộ 2 chiều qua Google Sheet & quy tắc xử lý xung đột |
| [AGENTS.md](AGENTS.md) | Quy ước tổ chức code, kiểm thử và tiêu chuẩn dự án |
