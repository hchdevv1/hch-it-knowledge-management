import { afterAll, describe, expect, it } from "vitest";
import { writeAudit } from "@/shared/audit";
import { getDataSource } from "@/shared/db";
import { insideRollback } from "./inside-rollback";

// writeAudit() กับฐานข้อมูลจริง (role ของแอป) — ROLLBACK ทุก test

afterAll(async () => {
  const dataSource = await getDataSource();
  await dataSource.destroy();
});

describe("writeAudit", () => {
  it("บันทึกครบทุก field ที่ส่งไป", async () => {
    const row = await insideRollback(async (manager) => {
      await writeAudit(manager, {
        actor: { userId: null, employeeCode: "0000001" },
        sourceDomain: "D1",
        action: "user.update",
        resourceType: "user",
        resourceId: "abc",
        result: "SUCCESS",
        oldValues: { firstName: "เดิม" },
        newValues: { firstName: "ใหม่" },
        ipAddress: "10.0.0.5",
        userAgent: "test-agent",
        requestId: "req-1",
        metadata: { note: "ทดสอบ" },
      });
      const [saved] = await manager.query(
        `SELECT actor_employee_code, source_domain, action, resource_type, resource_id, result,
                old_values, new_values, host(ip_address) AS ip, user_agent, request_id, metadata
           FROM audit_logs`,
      );
      return saved;
    });

    expect(row).toEqual({
      actor_employee_code: "0000001",
      source_domain: "D1",
      action: "user.update",
      resource_type: "user",
      resource_id: "abc",
      result: "SUCCESS",
      old_values: { firstName: "เดิม" },
      new_values: { firstName: "ใหม่" },
      ip: "10.0.0.5",
      user_agent: "test-agent",
      request_id: "req-1",
      metadata: { note: "ทดสอบ" },
    });
  });

  it("field ที่ไม่ส่ง → NULL และ metadata เป็น {}", async () => {
    const row = await insideRollback(async (manager) => {
      await writeAudit(manager, {
        actor: { userId: null, employeeCode: null },
        sourceDomain: "D1",
        action: "session.cleanup",
        resourceType: "session",
        result: "SUCCESS",
      });
      const [saved] = await manager.query(
        "SELECT resource_id, old_values, new_values, metadata FROM audit_logs",
      );
      return saved;
    });
    expect(row).toEqual({
      resource_id: null,
      old_values: null,
      new_values: null,
      metadata: {},
    });
  });

  it("มีข้อมูลลับ → ไม่บันทึก และ throw (BR-D1-03)", async () => {
    await expect(
      insideRollback((manager) =>
        writeAudit(manager, {
          actor: { userId: null, employeeCode: "0000001" },
          sourceDomain: "D1",
          action: "auth.login",
          resourceType: "session",
          result: "FAILURE",
          metadata: { password: "ห้ามเก็บ" },
        }),
      ),
    ).rejects.toThrow("ห้ามบันทึกข้อมูลลับ");
  });
});
