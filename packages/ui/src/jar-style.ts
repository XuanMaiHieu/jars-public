import { categoryStyle } from "./category-style";

export const JAR_GROWTH_COLOR = "#5ED39A" as const;
export const JAR_GLYPH_COLOR = categoryStyle.glyphColor;

export type JarTemplateKey =
  | "du_phong"
  | "suc_khoe"
  | "qua_le"
  | "thiet_yeu"
  | "huong_thu"
  | "tang_truong";

export interface JarTemplate {
  key: JarTemplateKey;
  name: string;
  kind: "spend" | "saving";
  icon: string;
  color: string;
  defaultSeed: number;
  hint: string;
  defaultCategories: readonly string[];
}

export const JAR_DEFAULT_TEMPLATES: readonly JarTemplate[] = [
  {
    key: "du_phong",
    name: "Dự phòng",
    kind: "spend",
    icon: "umbrella",
    color: "#86AEFF",
    defaultSeed: 38_000_000,
    hint: "Quỹ khẩn cấp ~6 tháng chi thiết yếu",
    // PRD-04 Q8: không gắn danh mục chi; chỉ ra tiền bằng chuyển hũ khi có biến cố.
    defaultCategories: [],
  },
  {
    key: "suc_khoe",
    name: "Sức khỏe",
    kind: "spend",
    icon: "favorite",
    color: "#FF9FB2",
    defaultSeed: 6_500_000,
    hint: "Bảo hiểm sức khỏe (tháng 8) · gym (tháng 9)",
    // "Bảo hiểm" là tên cũ của "Bảo hiểm sức khỏe" (Q8).
    defaultCategories: [
      "Bảo hiểm sức khỏe",
      "Bảo hiểm",
      "Sức khỏe",
      "Thể thao",
    ],
  },
  {
    key: "qua_le",
    name: "Quà & Lễ",
    kind: "spend",
    icon: "redeem",
    color: "#C3A6FF",
    defaultSeed: 8_000_000,
    hint: "Dồn cho Tết sắp tới",
    defaultCategories: ["Quà"],
  },
  {
    key: "thiet_yeu",
    name: "Thiết yếu",
    kind: "spend",
    icon: "home",
    color: "#67D4F0",
    defaultSeed: 6_000_000,
    hint: "Lương ngày 5 nạp 6.300.000",
    defaultCategories: [
      "Ck cho chị",
      "Ăn sáng",
      "Ăn trưa",
      "Ăn tối",
      "Đi chợ",
      "Thực phẩm",
      "Hoa quả",
      "Đồ ăn vặt",
      "Xăng",
      "Di chuyển",
      "Gia dụng",
      "Giặt giũ",
      "Giao hàng",
      "Chi phí điện thoại",
      "Chi phí điện nước",
      "Nhà ở",
      "Dịch vụ online",
      "Ngân hàng",
      "Văn phòng",
      "Giáo dục",
      "Sửa chữa",
      "Đột xuất",
      "Xây dựng",
      "Xe cộ",
      // Tên cũ của "Xe cộ" (Q8).
      "Ô tô",
      "Thuế",
      "Dịch vụ cc",
      "In credit",
    ],
  },
  {
    key: "huong_thu",
    name: "Hưởng thụ",
    kind: "spend",
    icon: "celebration",
    color: "#F7B267",
    defaultSeed: 3_000_000,
    hint: "Lương ngày 5 nạp 1.500.000",
    defaultCategories: [
      "Cafe",
      "Đồ uống",
      "Nhậu",
      "Giải trí",
      "Làm đẹp",
      "Du lịch",
      "Xã hội",
      "Quần áo",
      "Phụ kiện",
      "Mua sắm",
      "Kỹ thuật số",
    ],
  },
  {
    key: "tang_truong",
    name: "Tăng trưởng",
    kind: "saving",
    icon: "potted_plant",
    color: JAR_GROWTH_COLOR,
    defaultSeed: 0,
    hint: "Mọi đồng còn lại về đây",
    defaultCategories: [],
  },
] as const;

export const JAR_COLOR_OPTIONS: readonly string[] = [
  ...new Set([
    ...JAR_DEFAULT_TEMPLATES.map((t) => t.color),
    ...categoryStyle.categories.map((c) => c.color),
  ]),
];
