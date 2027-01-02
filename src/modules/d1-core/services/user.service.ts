import type { EntityManager } from "typeorm";
import { writeAudit, type AuditActor } from "@/shared/audit";
import { failure, success, type Result } from "@/shared/lib/result";
import type { User } from "../entities";
import {
  findUserByEmployeeCode,
  insertUser,
} from "../repositories/user.repository";

// Service ของผู้ใช้: กฎธุรกิจ + เขียนข้อมูล + audit ในขั้นตอนเดียว
//
// ผู้เรียก (Server Action) เป็นคนเปิด transaction แล้วส่ง manager มา:
//   withTransaction((manager) => createUser(manager, context, input))
// ทำให้ข้อมูลผู้ใช้กับ audit อยู่ transaction เดียวกัน (BR-G-05)
// และ test ส่ง manager ของ transaction ที่ ROLLBACK มาได้ (ไม่ทิ้งข้อมูล)
//
// service ไม่ตรวจสิทธิ์ — action ตรวจด้วย authorize() ก่อนเรียก (Phase 4 07 §1)
// service ไม่ throw เมื่อผิดกฎธุรกิจ — คืน Result ให้ action ส่งต่อหน้าจอ

// ข้อมูลของ request ที่ audit ต้องใช้ (มาจาก session และ header ใน action)
export interface RequestContext {
  actor: AuditActor;
  requestId?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

// ข้อมูลที่ Admin กรอกตอนสร้างผู้ใช้ (ผ่าน Zod ใน action มาแล้ว)
// กลุ่ม หน่วยงาน Role ตั้งด้วย action แยก (setUserGroups, assignRole) ตามสัญญา Phase 4 07
export interface CreateUserInput {
  employeeCode: string;
  firstName?: string | null;
  lastName?: string | null;
  positionTitle?: string | null;
  competencyEnabled?: boolean;
}

// รหัสกฎที่หน้าจอใช้แยกกรณี (RULE.code)
export const USER_RULES = {
  EMPLOYEE_CODE_TAKEN: "EMPLOYEE_CODE_TAKEN",
} as const;

export async function createUser(
  manager: EntityManager,
  context: RequestContext,
  input: CreateUserInput,
): Promise<Result<User>> {
  const employeeCode = input.employeeCode.trim();
  const newValues = {
    employeeCode,
    firstName: emptyToNull(input.firstName),
    lastName: emptyToNull(input.lastName),
    positionTitle: emptyToNull(input.positionTitle),
    competencyEnabled: input.competencyEnabled ?? false,
  };

  // กฎ BR-D1-05: รหัสพนักงานห้ามซ้ำ — ตรวจก่อน เพื่อตอบเป็นข้อความที่ผู้ใช้เข้าใจ
  // (ฐานข้อมูลยังมี UNIQUE กันอีกชั้น กรณี Admin 2 คนสร้างรหัสเดียวกันพร้อมกันพอดี)
  const existing = await findUserByEmployeeCode(manager, employeeCode);
  if (existing !== null) {
    // ผิดกฎก็ต้องมี audit (FAILURE) — transaction ยังดีอยู่เพราะยังไม่มีคำสั่งไหนล้ม จึงเขียนต่อได้
    await writeAudit(manager, {
      ...auditBase(context),
      action: "user.create",
      resourceType: "user",
      resourceId: existing.id,
      result: "FAILURE",
      newValues,
      metadata: { reason: USER_RULES.EMPLOYEE_CODE_TAKEN },
    });
    return failure({
      type: "RULE",
      code: USER_RULES.EMPLOYEE_CODE_TAKEN,
      message: "รหัสพนักงานนี้มีผู้ใช้อยู่แล้ว",
    });
  }

  const user = await insertUser(manager, {
    ...newValues,
    createdBy: context.actor.userId,
  });

  await writeAudit(manager, {
    ...auditBase(context),
    action: "user.create",
    resourceType: "user",
    resourceId: user.id,
    result: "SUCCESS",
    newValues,
  });

  return success(user);
}

// ส่วนของ audit ที่มาจาก request (ใช้ซ้ำทุกครั้งที่เขียน audit ใน service นี้)
function auditBase(context: RequestContext) {
  return {
    actor: context.actor,
    sourceDomain: "D1" as const,
    requestId: context.requestId ?? null,
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null,
  };
}

// ช่องที่กรอกแต่ช่องว่าง ให้เก็บเป็น NULL (ไม่มีข้อมูล) แทนข้อความว่าง
function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}
