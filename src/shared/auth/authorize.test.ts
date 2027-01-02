import { describe, expect, it } from "vitest";
import { checkPermission } from "./authorize";
import type { CurrentUser } from "./current-user";

// unit test: ตัดสินสิทธิ์อย่างเดียว ไม่ต่อฐานข้อมูล

function makeUser(overrides: Partial<CurrentUser>): CurrentUser {
  return {
    sessionId: "s1",
    userId: "u1",
    employeeCode: "0000001",
    roles: [],
    permissions: {},
    competencyEnabled: false,
    ...overrides,
  };
}

describe("checkPermission", () => {
  it("ไม่มี permission นั้นเลย → ไม่ผ่าน (Default Deny)", () => {
    const user = makeUser({ permissions: {} });
    expect(checkPermission(user, "admin.users")).toBe(false);
  });

  it("scope SYSTEM → ผ่าน ไม่ต้องส่ง resource", () => {
    const user = makeUser({ permissions: { "admin.users": "SYSTEM" } });
    expect(checkPermission(user, "admin.users")).toBe(true);
  });

  it("scope OWN → ผ่านเฉพาะข้อมูลของตัวเอง", () => {
    const user = makeUser({ permissions: { "knowledge.write": "OWN" } });
    expect(
      checkPermission(user, "knowledge.write", { ownerUserId: "u1" }),
    ).toBe(true);
    expect(
      checkPermission(user, "knowledge.write", { ownerUserId: "u2" }),
    ).toBe(false);
  });

  it("scope OWN แต่ไม่ส่ง resource → ไม่ผ่าน (ต้องระบุให้ชัด)", () => {
    const user = makeUser({ permissions: { "knowledge.write": "OWN" } });
    expect(checkPermission(user, "knowledge.write")).toBe(false);
  });

  it("scope OWN กับผู้ใช้ที่ไม่มี Local User → ไม่ผ่าน (null ไม่นับว่าเป็นเจ้าของ)", () => {
    const user = makeUser({
      userId: null,
      permissions: { "knowledge.write": "OWN" },
    });
    expect(
      checkPermission(user, "knowledge.write", { ownerUserId: null }),
    ).toBe(false);
  });

  it("scope ASSIGNED → ผ่านเฉพาะเมื่อได้รับมอบหมาย", () => {
    const user = makeUser({ permissions: { "competency.assess": "ASSIGNED" } });
    expect(
      checkPermission(user, "competency.assess", { isAssigned: true }),
    ).toBe(true);
    expect(
      checkPermission(user, "competency.assess", { isAssigned: false }),
    ).toBe(false);
  });

  it("competency.self ต้องเปิด competency_enabled ด้วย", () => {
    const permissions = { "competency.self": "OWN" } as const;
    const resource = { ownerUserId: "u1" };
    expect(
      checkPermission(
        makeUser({ permissions, competencyEnabled: false }),
        "competency.self",
        resource,
      ),
    ).toBe(false);
    expect(
      checkPermission(
        makeUser({ permissions, competencyEnabled: true }),
        "competency.self",
        resource,
      ),
    ).toBe(true);
  });

  it("scope GROUP / DEPARTMENT ยังไม่ใช้ → ไม่ผ่าน", () => {
    const user = makeUser({ permissions: { "admin.audit": "GROUP" } });
    expect(checkPermission(user, "admin.audit", { ownerUserId: "u1" })).toBe(
      false,
    );
  });
});
