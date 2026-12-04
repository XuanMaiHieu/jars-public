import { describe, expect, it } from "vitest";
import { DEV_TITLE_PREFIX, devTitle, isDevBuild } from "./app-env";

describe("isDevBuild", () => {
  it("EXPO_PUBLIC_JARS_ENV=dev bật, prod tắt, bỏ trống theo __DEV__", () => {
    expect(isDevBuild("dev", false)).toBe(true);
    expect(isDevBuild(" DEV ", false)).toBe(true);
    expect(isDevBuild("prod", true)).toBe(false);
    expect(isDevBuild(undefined, true)).toBe(true);
    expect(isDevBuild(undefined, false)).toBe(false);
    expect(isDevBuild("", false)).toBe(false);
    expect(isDevBuild("staging", false)).toBe(false);
  });
});

describe("devTitle", () => {
  it("thêm tiền tố một lần", () => {
    expect(devTitle("Tháng")).toBe(`${DEV_TITLE_PREFIX}Tháng`);
    expect(devTitle(devTitle("Tháng"))).toBe(`${DEV_TITLE_PREFIX}Tháng`);
  });
});
