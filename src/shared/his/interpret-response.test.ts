import { describe, expect, it } from "vitest";
import { interpretHisResponse } from "./interpret-response";

// ทดสอบ "กฎการแปลคำตอบ" ของเรา (CT-HIS, BR-D1-02) ด้วยตัวอย่างคำตอบ
// ไม่ได้จำลอง HIS ทั้งระบบ — การ login จริงทดสอบใน tests/his/real-his.test.ts

describe("interpretHisResponse", () => {
  const passed = {
    authenticated: "true",
    usercode: "u1",
    username: "ผู้ใช้ทดสอบ",
    rolecode: "R1",
    location: "L1",
    message: "ok",
  };

  it("ผ่าน: ได้ตัวตนจาก HIS (ไม่อ่าน message)", () => {
    expect(interpretHisResponse("u1", { status: 200, body: passed })).toEqual({
      ok: true,
      identity: {
        usercode: "u1",
        username: "ผู้ใช้ทดสอบ",
        rolecode: "R1",
        location: "L1",
      },
    });
  });

  it("รับ authenticated เป็น boolean true ด้วย", () => {
    const body = { ...passed, authenticated: true };
    expect(interpretHisResponse("u1", { status: 200, body }).ok).toBe(true);
  });

  it.each([
    ["รหัสผิด (HTTP 401)", 401, passed, "REJECTED"],
    [
      "authenticated เป็นค่าอื่น",
      200,
      { ...passed, authenticated: "yes" },
      "REJECTED",
    ],
    ["ไม่มี authenticated", 200, { usercode: "u1" }, "REJECTED"],
    [
      "usercode ไม่ตรงกับที่ส่งไป",
      200,
      { ...passed, usercode: "u2" },
      "USERCODE_MISMATCH",
    ],
    [
      "usercode ต่างตัวพิมพ์",
      200,
      { ...passed, usercode: "U1" },
      "USERCODE_MISMATCH",
    ],
    ["HIS ล่ม (HTTP 503)", 503, null, "UNAVAILABLE"],
    ["HTTP 302", 302, passed, "BAD_RESPONSE"],
    ["เนื้อหาไม่ใช่ JSON", 200, null, "BAD_RESPONSE"],
  ])("%s → %s", (_label, status, body, reason) => {
    expect(interpretHisResponse("u1", { status, body })).toEqual({
      ok: false,
      reason,
    });
  });
});
