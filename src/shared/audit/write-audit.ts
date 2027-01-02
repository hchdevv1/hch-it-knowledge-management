import type { EntityManager } from "typeorm";
import { assertNoSecrets } from "./no-secrets";

// writeAudit(): บันทึกการกระทำสำคัญลง audit_logs (BR-D1-08, NFR-SEC-04)
//
// รับ manager ของ transaction เดียวกับงานหลัก (BR-G-05):
//   งานหลักสำเร็จ → audit ถูกบันทึกด้วย · งานหลักถูกยกเลิก → audit ก็หายไปด้วย ไม่มีบันทึกที่ไม่จริง
//
// ใช้ SQL ตรง ๆ แทน entity เพราะ audit_logs เป็นของกลางทุก Domain และเขียนได้อย่างเดียว (append-only)

export type AuditResult = "SUCCESS" | "FAILURE" | "DENIED";
export type AuditDomain = "D1" | "D2" | "D3" | "D4" | "D5";

// ผู้กระทำ: Local User มี userId; ผู้ใช้ HIS ที่ไม่มี Local User มีแค่ employeeCode; ระบบเองไม่มีทั้งคู่
export interface AuditActor {
  userId: string | null;
  employeeCode: string | null;
}

export interface AuditEntry {
  actor: AuditActor;
  sourceDomain: AuditDomain;
  action: string; // ชื่อตามสัญญา Phase 4 07 เช่น "user.create"
  resourceType: string; // เช่น "user"
  resourceId?: string | null;
  result: AuditResult;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}

export async function writeAudit(
  manager: EntityManager,
  entry: AuditEntry,
): Promise<void> {
  // ตรวจก่อนเขียน: ห้ามมีรหัสผ่าน token ฯลฯ (BR-D1-03)
  assertNoSecrets(entry.oldValues, "oldValues");
  assertNoSecrets(entry.newValues, "newValues");
  assertNoSecrets(entry.metadata, "metadata");

  // $1, $2, ... = ค่าที่ส่งแยกจากคำสั่ง SQL (กัน SQL injection)
  await manager.query(
    `INSERT INTO audit_logs
       (actor_user_id, actor_employee_code, source_domain, action, resource_type, resource_id,
        result, old_values, new_values, ip_address, user_agent, request_id, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [
      entry.actor.userId,
      entry.actor.employeeCode,
      entry.sourceDomain,
      entry.action,
      entry.resourceType,
      entry.resourceId ?? null,
      entry.result,
      toJson(entry.oldValues),
      toJson(entry.newValues),
      entry.ipAddress ?? null,
      entry.userAgent ?? null,
      entry.requestId ?? null,
      JSON.stringify(entry.metadata ?? {}),
    ],
  );
}

// jsonb: ส่งเป็นข้อความ JSON; ไม่มีค่า = NULL
function toJson(value: Record<string, unknown> | null | undefined) {
  return value ? JSON.stringify(value) : null;
}
