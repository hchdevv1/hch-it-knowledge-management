import { afterAll, describe, expect, it } from "vitest";
import type { EntityManager } from "typeorm";
import {
  authorize,
  createSession,
  findActiveSession,
  loadCurrentUser,
  PERMISSIONS,
} from "@/shared/auth";
import { getDataSource } from "@/shared/db";
import { insideRollback } from "./inside-rollback";

// loadCurrentUser + authorize กับฐานข้อมูลจริง (seed จาก migration 01s) — ROLLBACK ทุก test
// ข้อมูลทดสอบเป็นข้อมูลสมมติ

afterAll(async () => {
  const dataSource = await getDataSource();
  await dataSource.destroy();
});

const client = { ip: null, userAgent: null };

// สร้าง Local User + มอบ Role (ใช้ SQL ตรง ๆ เพราะยังไม่มี service มอบ Role)
async function createLocalUser(
  manager: EntityManager,
  employeeCode: string,
  roleCodes: string[],
  status: "ACTIVE" | "INACTIVE" = "ACTIVE",
): Promise<string> {
  const [user] = await manager.query(
    `INSERT INTO users (employee_code, status, deactivated_at)
     VALUES ($1, $2, CASE WHEN $2 = 'INACTIVE' THEN now() END)
     RETURNING id`,
    [employeeCode, status],
  );
  for (const roleCode of roleCodes) {
    await manager.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT $1, id FROM roles WHERE code = $2`,
      [user.id, roleCode],
    );
  }
  return user.id;
}

// login แล้วโหลด CurrentUser (เส้นทางเดียวกับที่ action จะใช้จริง)
async function loginAndLoad(
  manager: EntityManager,
  identity: { userId: string | null; hisUsercode: string | null },
) {
  const { token } = await createSession(
    manager,
    { ...identity, hisUsername: null, hisRolecode: null, hisLocation: null },
    client,
  );
  const session = await findActiveSession(manager, token);
  if (session === null) throw new Error("ไม่พบ session ที่เพิ่งสร้าง");
  return loadCurrentUser(manager, session);
}

describe("PERMISSIONS ตรงกับฐานข้อมูล", () => {
  it("ค่าคงที่ในโค้ด = รายการในตาราง permissions ทุกตัว", async () => {
    const dataSource = await getDataSource();
    const rows: { code: string }[] = await dataSource.query(
      "SELECT code FROM permissions ORDER BY code",
    );
    expect(rows.map((row) => row.code)).toEqual([...PERMISSIONS].sort());
  });
});

describe("loadCurrentUser", () => {
  it("ผู้ใช้ HIS ที่ไม่มี Local User → HIS_READER อ่านความรู้ได้อย่างเดียว", async () => {
    const user = await insideRollback((manager) =>
      loginAndLoad(manager, { userId: null, hisUsercode: "0000001" }),
    );
    expect(user.roles).toEqual(["HIS_READER"]);
    expect(user.employeeCode).toBe("0000001");
    expect(user.permissions).toEqual({ "knowledge.read": "SYSTEM" });
  });

  it("Local User ACTIVE → ได้สิทธิ์ตาม Role ที่มอบ", async () => {
    const user = await insideRollback(async (manager) => {
      const userId = await createLocalUser(manager, "0000002", ["SUPER_ADMIN"]);
      return loginAndLoad(manager, { userId, hisUsercode: null });
    });
    expect(user.roles).toEqual(["SUPER_ADMIN"]);
    expect(user.employeeCode).toBe("0000002");
    expect(user.permissions).toEqual({
      "admin.users": "SYSTEM",
      "admin.his_mapping": "SYSTEM",
      "admin.audit": "SYSTEM",
      "files.manage": "SYSTEM",
    });
  });

  it("Local User INACTIVE → Role ที่มอบไม่มีผล ใช้ HIS_READER", async () => {
    const user = await insideRollback(async (manager) => {
      const userId = await createLocalUser(
        manager,
        "0000003",
        ["SUPER_ADMIN"],
        "INACTIVE",
      );
      return loginAndLoad(manager, { userId, hisUsercode: null });
    });
    expect(user.roles).toEqual(["HIS_READER"]);
    expect(user.permissions["admin.users"]).toBeUndefined();
  });

  it("หลาย Role ให้ permission เดียวกันคนละ scope → ใช้ scope ที่กว้างที่สุด", async () => {
    const user = await insideRollback(async (manager) => {
      // KN_EDITOR: knowledge.write = OWN · KN_ADMIN: knowledge.write = SYSTEM
      const userId = await createLocalUser(manager, "0000004", [
        "KN_EDITOR",
        "KN_ADMIN",
      ]);
      return loginAndLoad(manager, { userId, hisUsercode: null });
    });
    expect(user.permissions["knowledge.write"]).toBe("SYSTEM");
  });

  it("Role ที่ถูกถอนแล้ว → ไม่มีผลใน request ถัดไป", async () => {
    const user = await insideRollback(async (manager) => {
      const userId = await createLocalUser(manager, "0000005", ["SUPER_ADMIN"]);
      await manager.query(
        `UPDATE user_roles SET revoked_at = now(), revoked_by = $1 WHERE user_id = $1`,
        [userId],
      );
      return loginAndLoad(manager, { userId, hisUsercode: null });
    });
    expect(user.roles).toEqual([]);
    expect(user.permissions).toEqual({}); // ไม่มี Role = ไม่มีสิทธิ์ (Default Deny)
  });
});

describe("authorize", () => {
  const deniedInfo = {
    sourceDomain: "D1" as const,
    action: "user.create",
    resourceType: "user",
    requestId: "req-1",
  };

  async function deniedAudits(manager: EntityManager) {
    return manager.query(
      "SELECT result, action, actor_employee_code, metadata FROM audit_logs WHERE result = 'DENIED'",
    );
  }

  it("มีสิทธิ์ → true และไม่เขียน audit", async () => {
    const result = await insideRollback(async (manager) => {
      const userId = await createLocalUser(manager, "0000006", ["SUPER_ADMIN"]);
      const user = await loginAndLoad(manager, { userId, hisUsercode: null });
      const allowed = await authorize(
        manager,
        user,
        "admin.users",
        undefined,
        deniedInfo,
      );
      return { allowed, audits: await deniedAudits(manager) };
    });
    expect(result.allowed).toBe(true);
    expect(result.audits).toEqual([]);
  });

  it("ไม่มีสิทธิ์ → false และเขียน audit DENIED พร้อมชื่อ permission", async () => {
    const result = await insideRollback(async (manager) => {
      const user = await loginAndLoad(manager, {
        userId: null,
        hisUsercode: "0000007",
      });
      const allowed = await authorize(
        manager,
        user,
        "admin.users",
        undefined,
        deniedInfo,
      );
      return { allowed, audits: await deniedAudits(manager) };
    });
    expect(result.allowed).toBe(false);
    expect(result.audits).toEqual([
      {
        result: "DENIED",
        action: "user.create",
        actor_employee_code: "0000007",
        metadata: { permission: "admin.users" },
      },
    ]);
  });
});
