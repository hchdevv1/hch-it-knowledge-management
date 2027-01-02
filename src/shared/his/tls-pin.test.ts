import { describe, expect, it } from "vitest";
import { createPinnedAgent, normalizeFingerprint } from "./tls-pin";

describe("normalizeFingerprint", () => {
  it("ตัด : และเป็นตัวพิมพ์ใหญ่ — เขียนแบบไหนก็เทียบกันได้", () => {
    expect(normalizeFingerprint("ab:cd:01")).toBe("ABCD01");
    expect(normalizeFingerprint("ABCD01")).toBe("ABCD01");
  });
});

describe("createPinnedAgent", () => {
  it("ค่าลายนิ้วมือว่างหรือผิดรูปแบบ → ล้มทันทีพร้อมข้อความชัด", () => {
    expect(() => createPinnedAgent("")).toThrow("64 ตัว");
    expect(() => createPinnedAgent("AB:CD")).toThrow("64 ตัว");
  });

  it("ค่าลายนิ้วมือถูกรูปแบบ (มีหรือไม่มี :) → สร้างได้", async () => {
    const withColons = createPinnedAgent(Array(32).fill("ab").join(":"));
    const withoutColons = createPinnedAgent("AB".repeat(32));
    await withColons.close();
    await withoutColons.close();
  });
});
