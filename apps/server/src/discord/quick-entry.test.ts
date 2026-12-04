import type { Category } from "@jars/core";
import { describe, expect, it } from "vitest";
import { parseDiscordInput } from "./quick-entry";

const CATS: Category[] = [
  {
    id: "c-an-sang",
    name: "Ăn sáng",
    type: "expense",
    icon: "bakery_dining",
    color: "#F5C451",
    sortOrder: 1,
    updatedAt: "2026-11-01T00:00:00Z",
    deletedAt: null,
    origin: "web",
  },
  {
    id: "c-an-trua",
    name: "Ăn trưa",
    type: "expense",
    icon: "lunch_dining",
    color: "#F2A68B",
    sortOrder: 2,
    updatedAt: "2026-11-01T00:00:00Z",
    deletedAt: null,
    origin: "web",
  },
  {
    id: "c-cafe",
    name: "Cafe",
    type: "expense",
    icon: "coffee",
    color: "#D4A373",
    sortOrder: 3,
    updatedAt: "2026-11-01T00:00:00Z",
    deletedAt: null,
    origin: "web",
  },
  {
    id: "c-luong",
    name: "Lương IT",
    type: "income",
    icon: "work",
    color: "#6BDC9E",
    sortOrder: 4,
    updatedAt: "2026-11-01T00:00:00Z",
    deletedAt: null,
    origin: "web",
  },
  {
    id: "c-deleted",
    name: "Đã xoá",
    type: "expense",
    icon: null,
    color: null,
    sortOrder: 9,
    updatedAt: "2026-11-01T00:00:00Z",
    deletedAt: "2026-11-02T00:00:00Z",
    origin: "web",
  },
];

const REF_ISO = "2026-11-28T09:15:00+07:00";

describe("parseDiscordInput", () => {
  it("nhận diện các lệnh tra cứu tiếng Việt", () => {
    expect(parseDiscordInput("?", CATS, REF_ISO)).toEqual({
      kind: "command",
      command: "help",
    });
    expect(parseDiscordInput("Số dư", CATS, REF_ISO)).toEqual({
      kind: "command",
      command: "balance",
    });
    expect(parseDiscordInput("kiểm tra", CATS, REF_ISO)).toEqual({
      kind: "command",
      command: "check",
    });
    expect(parseDiscordInput("tổng kết", CATS, REF_ISO)).toEqual({
      kind: "command",
      command: "summary",
    });
  });

  it("parse 1 dòng chi tiêu chuẩn: danh mục + số tiền + ghi chú", () => {
    const r = parseDiscordInput("ăn sáng 35k phở bò", CATS, REF_ISO);
    expect(r).toMatchObject({
      kind: "entry",
      category: { id: "c-an-sang" },
      amount: 35_000,
      note: "phở bò",
      occurredAt: "2026-11-28T09:15:00+07:00",
    });
  });

  it("parse số tiền đứng trước, có giờ và ngày hôm qua", () => {
    const r = parseDiscordInput(
      "50 ăn trưa cơm sườn hôm qua 12:15",
      CATS,
      REF_ISO,
    );
    expect(r).toMatchObject({
      kind: "entry",
      category: { id: "c-an-trua" },
      amount: 50_000,
      note: "cơm sườn",
      occurredAt: "2026-11-27T12:15:00+07:00",
    });
  });

  it("parse khoản thu với dấu + và viết tắt triệu", () => {
    const r = parseDiscordInput("+13tr5 lương it tháng 11", CATS, REF_ISO);
    expect(r).toMatchObject({
      kind: "entry",
      category: { id: "c-luong" },
      amount: 13_500_000,
      note: "tháng 11",
    });
  });

  it("bỏ qua danh mục đã xoá mềm và trả về gợi ý khi không khớp", () => {
    const r = parseDiscordInput("đã xoá 20k", CATS, REF_ISO);
    expect(r.kind).toBe("ambiguous_category");
    if (r.kind === "ambiguous_category") {
      expect(r.amount).toBe(20_000);
      expect(r.suggestions.some((c) => c.id === "c-deleted")).toBe(false);
    }
  });

  it("báo lỗi rõ ràng khi thiếu số tiền", () => {
    const r = parseDiscordInput("ăn sáng phở bò", CATS, REF_ISO);
    expect(r.kind).toBe("invalid");
  });
});
