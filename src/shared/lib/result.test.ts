import { describe, expect, it } from "vitest";
import { createRequestId, failure, success } from "./result";

describe("Result", () => {
  it("success และ failure สร้างรูปแบบตามสัญญา Phase 4 07 §1", () => {
    expect(success({ id: 1 })).toEqual({ ok: true, data: { id: 1 } });
    expect(failure({ type: "FORBIDDEN" })).toEqual({
      ok: false,
      error: { type: "FORBIDDEN" },
    });
  });

  it("requestId ไม่ซ้ำกัน", () => {
    expect(createRequestId()).not.toBe(createRequestId());
  });
});
