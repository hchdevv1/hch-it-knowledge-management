import { afterAll, describe, expect, it } from "vitest";
import type { EntityManager } from "typeorm";
import { getDataSource } from "@/shared/db";
import { insideRollback } from "../../../../tests/db/inside-rollback";
import {
  createUser,
  USER_RULES,
  type RequestContext,
} from "../services/user.service";

// integration test: service + PostgreSQL จริง — ROLLBACK ทุก test (audit ก็หายไปด้วย)
// ข้อมูลทดสอบเป็นข้อมูลสมมติ

afterAll(async () => {
  const dataSource = await getDataSource();
  await dataSource.destroy();
});

// Admin สมมติที่เป็นผู้กระทำ (ยังไม่มี session จริง — ใช้ userId ว่าง)
const adminContext: RequestContext = {
  actor: { userId: null, employeeCode: "9000001" },
  requestId: "test-request-1",
};

// อ่าน audit ของ user.create ใน transaction เดียวกัน
async function userCreateAudits(manager: EntityManager) {
  return manager.query(
    `SELECT result, resource_id, actor_employee_code, new_values, metadata, request_id
       FROM audit_logs
      WHERE action = 'user.create'
      ORDER BY id`,
  );
}

describe("createUser", () => {
  it("สำเร็จ: สร้างผู้ใช้ และบันทึก audit SUCCESS ใน transaction เดียวกัน", async () => {
    const { result, audits } = await insideRollback(async (manager) => {
      const result = await createUser(manager, adminContext, {
        employeeCode: "0000001",
        firstName: "ทดสอบ",
        lastName: "ระบบ",
      });
      return { result, audits: await userCreateAudits(manager) };
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.employeeCode).toBe("0000001");

    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      result: "SUCCESS",
      resource_id: result.data.id,
      actor_employee_code: "9000001",
      request_id: "test-request-1",
      new_values: {
        employeeCode: "0000001",
        firstName: "ทดสอบ",
        lastName: "ระบบ",
        positionTitle: null,
        competencyEnabled: false,
      },
    });
  });

  it("ตัดช่องว่างหน้า/หลังรหัส และช่องที่เว้นว่างเก็บเป็น null", async () => {
    const result = await insideRollback((manager) =>
      createUser(manager, adminContext, {
        employeeCode: "  0000001  ",
        firstName: "   ",
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.employeeCode).toBe("0000001");
    expect(result.data.firstName).toBeNull();
  });

  it("รหัสซ้ำ: คืน RULE และบันทึก audit FAILURE (ไม่ throw)", async () => {
    const { second, audits } = await insideRollback(async (manager) => {
      await createUser(manager, adminContext, { employeeCode: "0000001" });
      const second = await createUser(manager, adminContext, {
        employeeCode: "0000001",
      });
      return { second, audits: await userCreateAudits(manager) };
    });

    expect(second).toEqual({
      ok: false,
      error: {
        type: "RULE",
        code: USER_RULES.EMPLOYEE_CODE_TAKEN,
        message: "รหัสพนักงานนี้มีผู้ใช้อยู่แล้ว",
      },
    });
    expect(audits.map((row: { result: string }) => row.result)).toEqual([
      "SUCCESS",
      "FAILURE",
    ]);
    expect(audits[1].metadata).toEqual({
      reason: USER_RULES.EMPLOYEE_CODE_TAKEN,
    });
  });

  it("created_by = ผู้ใช้ที่เป็นผู้กระทำ", async () => {
    const createdBy = await insideRollback(async (manager) => {
      const admin = await createUser(manager, adminContext, {
        employeeCode: "9000001",
      });
      if (!admin.ok) throw new Error("สร้าง admin ไม่สำเร็จ");

      const context: RequestContext = {
        actor: { userId: admin.data.id, employeeCode: "9000001" },
      };
      const user = await createUser(manager, context, {
        employeeCode: "0000001",
      });
      if (!user.ok) throw new Error("สร้างผู้ใช้ไม่สำเร็จ");
      return { expected: admin.data.id, actual: user.data.createdBy };
    });
    expect(createdBy.actual).toBe(createdBy.expected);
  });
});
