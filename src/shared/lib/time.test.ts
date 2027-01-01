import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "./time";

describe("เวลาแสดงผล (BR-G-04)", () => {
  it("แปลง UTC เป็นเวลาไทย รูปแบบ 30/12/2026, 13:23", () => {
    const utc = new Date("2026-12-30T06:23:00Z");
    expect(formatDateTime(utc)).toBe("30/12/2026, 13:23");
    expect(formatDate(utc)).toBe("30/12/2026");
  });

  it("ข้ามวันตามเวลาไทย และเที่ยงคืนเป็น 00 ไม่ใช่ 24", () => {
    const utc = new Date("2026-12-30T17:30:00Z");
    expect(formatDateTime(utc)).toBe("31/12/2026, 00:30");
  });
});
