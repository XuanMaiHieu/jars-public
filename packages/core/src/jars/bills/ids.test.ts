import { v5 as uuidv5, validate, version } from "uuid";
import { describe, expect, it } from "vitest";
import { JAR_NAMESPACE } from "../../domain";
import { jarBillPaidMarkId, jarBillSkipMarkId } from "./ids";

const TX_1 = "0b6c8a52-6f3e-4c1a-9a51-1f0d3d6c2a11";
const TX_2 = "5d1e2f43-1a2b-4c3d-8e4f-5a6b7c8d9e0f";
const BILL_1 = "11111111-1111-4111-8111-111111111111";
const BILL_2 = "22222222-2222-4222-8222-222222222222";

describe("id tất định cho đánh dấu khoản cố định (ADR 24)", () => {
  it("tạo UUID v5 ổn định cho mark paid bằng đúng namespace JAR_NAMESPACE", () => {
    const id = jarBillPaidMarkId(TX_1);
    expect(validate(id)).toBe(true);
    expect(version(id)).toBe(5);
    expect(id).toBe(uuidv5(`bill-paid:${TX_1}`, JAR_NAMESPACE));
    expect(jarBillPaidMarkId(TX_1)).toBe(id);
  });

  it("tạo UUID v5 ổn định cho mark skip theo (billId, month) bằng đúng namespace JAR_NAMESPACE", () => {
    const id = jarBillSkipMarkId(BILL_1, "2026-12");
    expect(validate(id)).toBe(true);
    expect(version(id)).toBe(5);
    expect(id).toBe(uuidv5(`bill-skip:${BILL_1}:2026-12`, JAR_NAMESPACE));
    expect(jarBillSkipMarkId(BILL_1, "2026-12")).toBe(id);
  });

  it("phân biệt id theo giao dịch, khoản, tháng và giữa paid với skip", () => {
    expect(jarBillPaidMarkId(TX_1)).not.toBe(jarBillPaidMarkId(TX_2));
    expect(jarBillSkipMarkId(BILL_1, "2026-12")).not.toBe(
      jarBillSkipMarkId(BILL_2, "2026-12"),
    );
    expect(jarBillSkipMarkId(BILL_1, "2026-12")).not.toBe(
      jarBillSkipMarkId(BILL_1, "2026-11"),
    );
    expect(jarBillPaidMarkId(BILL_1)).not.toBe(
      jarBillSkipMarkId(BILL_1, "2026-12"),
    );
  });
});
