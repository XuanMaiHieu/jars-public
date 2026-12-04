/**
 * Danh sách biểu tượng cho hũ: giữ 12 biểu tượng cũ đứng đầu đúng thứ tự
 * (đảm bảo hũ đang lưu icon cũ vẫn chọn được), kèm 24 biểu tượng mới nhóm theo nghĩa.
 */
export const JAR_ICONS = [
  // 12 biểu tượng cũ (không đổi thứ tự)
  "home",
  "celebration",
  "favorite",
  "redeem",
  "umbrella",
  "potted_plant",
  "savings",
  "shopping_bag",
  "flight",
  "directions_car",
  "school",
  "watch",
  // Ăn uống & mua sắm
  "restaurant",
  "local_cafe",
  "local_grocery_store",
  "cake",
  // Sức khỏe & cá nhân
  "medical_services",
  "fitness_center",
  "spa",
  "checkroom",
  // Gia đình & sẻ chia
  "family_restroom",
  "child_care",
  "pets",
  "volunteer_activism",
  // Thiết bị, học tập & giải trí
  "phone_iphone",
  "laptop",
  "sports_esports",
  "menu_book",
  // Di chuyển, nhà cửa & nghỉ dưỡng
  "two_wheeler",
  "local_gas_station",
  "beach_access",
  "construction",
  // Tài chính, hoá đơn & bảo vệ
  "account_balance",
  "trending_up",
  "payments",
  "shield",
] as const;

export type JarIconName = (typeof JAR_ICONS)[number];
