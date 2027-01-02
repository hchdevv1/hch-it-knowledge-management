import type { EntityManager } from "typeorm";
import { writeAudit, type AuditDomain } from "@/shared/audit";
import type { CurrentUser } from "./current-user";
import { NEEDS_COMPETENCY_ENABLED, type Permission } from "./permissions";

// ตรวจสิทธิ์ฝั่ง server (BR-G-01) — Default Deny: ไม่มีอะไรบอกว่า "ได้" = "ไม่ได้"

// ข้อมูลของสิ่งที่จะทำ ใช้ตรวจ scope (server หาค่าเองจากฐานข้อมูล ห้ามเชื่อค่าจาก client)
export interface ResourceContext {
  ownerUserId?: string | null; // scope OWN: เจ้าของข้อมูล
  isAssigned?: boolean; // scope ASSIGNED: ผู้ใช้ได้รับมอบหมายข้อมูลนี้ไหม (Domain ตรวจแล้วส่งมา)
}

// ตัดสินอย่างเดียว ไม่แตะฐานข้อมูล (test ได้ง่าย)
//
// permission ที่ scope ไม่ใช่ SYSTEM ต้องส่ง resource มาเสมอ ไม่ส่ง = ไม่ผ่าน
// เช่น Editor สร้าง Draft ใหม่: ส่ง { ownerUserId: user.userId } ให้ชัดว่าทำกับของตัวเอง
export function checkPermission(
  user: CurrentUser,
  permission: Permission,
  resource?: ResourceContext,
): boolean {
  const scope = user.permissions[permission];
  if (scope === undefined) {
    return false; // ไม่มี permission นี้เลย
  }

  // competency.self / development.self ต้องเปิดระบบสมรรถนะให้ผู้ใช้คนนี้ด้วย
  if (
    NEEDS_COMPETENCY_ENABLED.includes(permission) &&
    !user.competencyEnabled
  ) {
    return false;
  }

  switch (scope) {
    case "SYSTEM":
      return true;
    case "OWN":
      return (
        user.userId !== null &&
        resource?.ownerUserId !== undefined &&
        resource.ownerUserId === user.userId
      );
    case "ASSIGNED":
      return resource?.isAssigned === true;
    case "GROUP":
    case "DEPARTMENT":
      // สำรองไว้ ยังไม่ใช้ในรอบเปิดใช้ — ปฏิเสธไว้ก่อน (Default Deny)
      return false;
  }
}

// ข้อมูลที่ต้องเขียนใน audit ถ้าถูกปฏิเสธ
export interface DeniedAuditInfo {
  sourceDomain: AuditDomain;
  action: string; // ชื่อ action ตามสัญญา Phase 4 07 เช่น "user.create"
  resourceType: string;
  resourceId?: string | null;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

// ตรวจสิทธิ์ + ถูกปฏิเสธแล้วเขียน audit DENIED (BR-D1-08)
//
// manager ต้องเป็น transaction ที่ COMMIT แน่ ๆ — ไม่ใช่ transaction ของงานหลัก
// เพราะถ้าถูกปฏิเสธ งานหลักจะไม่ทำ แต่ audit DENIED ต้องถูกบันทึกไว้ (Phase 4 07 §1)
// action จะเรียกแบบนี้:  withTransaction((manager) => authorize(manager, user, ...))
export async function authorize(
  manager: EntityManager,
  user: CurrentUser,
  permission: Permission,
  resource: ResourceContext | undefined,
  denied: DeniedAuditInfo,
): Promise<boolean> {
  if (checkPermission(user, permission, resource)) {
    return true;
  }

  await writeAudit(manager, {
    actor: { userId: user.userId, employeeCode: user.employeeCode },
    sourceDomain: denied.sourceDomain,
    action: denied.action,
    resourceType: denied.resourceType,
    resourceId: denied.resourceId ?? null,
    result: "DENIED",
    requestId: denied.requestId ?? null,
    ipAddress: denied.ipAddress ?? null,
    userAgent: denied.userAgent ?? null,
    metadata: { permission },
  });
  return false;
}
