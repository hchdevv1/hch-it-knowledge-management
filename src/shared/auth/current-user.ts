import type { EntityManager } from "typeorm";
import { SCOPE_BREADTH, type Permission, type Scope } from "./permissions";
import type { SessionRecord } from "./session-store";

// CurrentUser = "คนที่ส่ง request นี้ มีสิทธิ์อะไรบ้าง" สร้างใหม่จากฐานข้อมูลทุก request
// เพราะถ้า Admin ปิดผู้ใช้หรือถอน Role สิทธิ์ใหม่ต้องมีผลใน request ถัดไปทันที (BR-D1-09)
//
// ใครได้ Role อะไร (BR-D1-01, Phase 2 §02):
//   Local User ที่ ACTIVE       → Role ที่ Admin มอบ (user_roles ที่ยังไม่ถอน)
//   Local User ที่ INACTIVE     → HIS_READER เท่านั้น (Role ที่มอบไว้ไม่มีผล)
//   ผู้ใช้ HIS ที่ไม่มี Local User → HIS_READER เท่านั้น

export interface CurrentUser {
  sessionId: string;
  userId: string | null; // null = ผู้ใช้ HIS ที่ไม่มี Local User
  employeeCode: string;
  roles: string[];
  // permission ที่มี → scope ที่กว้างที่สุด (permission ที่ไม่มีใน object นี้ = ไม่มีสิทธิ์)
  permissions: Partial<Record<Permission, Scope>>;
  competencyEnabled: boolean;
}

const HIS_READER = "HIS_READER";

export async function loadCurrentUser(
  manager: EntityManager,
  session: SessionRecord,
): Promise<CurrentUser> {
  let employeeCode = session.hisUsercode ?? "";
  let roles = [HIS_READER];
  let competencyEnabled = false;

  if (session.userId !== null) {
    const [user] = await manager.query(
      "SELECT employee_code, status, competency_enabled FROM users WHERE id = $1",
      [session.userId],
    );
    employeeCode = user.employee_code;

    if (user.status === "ACTIVE") {
      competencyEnabled = user.competency_enabled;
      const roleRows: { code: string }[] = await manager.query(
        `SELECT r.code
           FROM user_roles ur
           JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id = $1 AND ur.revoked_at IS NULL
          ORDER BY r.code`,
        [session.userId],
      );
      roles = roleRows.map((row) => row.code);
    }
  }

  return {
    sessionId: session.sessionId,
    userId: session.userId,
    employeeCode,
    roles,
    permissions: await loadPermissionsOfRoles(manager, roles),
    competencyEnabled,
  };
}

// permission ของ Role ทั้งหมดรวมกัน — permission เดียวกันหลาย scope ให้เก็บตัวที่กว้างที่สุด
async function loadPermissionsOfRoles(
  manager: EntityManager,
  roles: string[],
): Promise<Partial<Record<Permission, Scope>>> {
  if (roles.length === 0) {
    return {}; // ไม่มี Role = ไม่มีสิทธิ์อะไรเลย (Default Deny)
  }

  const rows: { permission: Permission; scope: Scope }[] = await manager.query(
    `SELECT p.code AS permission, s.scope_type AS scope
       FROM roles r
       JOIN role_permissions rp      ON rp.role_id = r.id
       JOIN permissions p            ON p.id = rp.permission_id
       JOIN role_permission_scopes s ON s.role_permission_id = rp.id
      WHERE r.code = ANY($1)`,
    [roles],
  );

  const permissions: Partial<Record<Permission, Scope>> = {};
  for (const row of rows) {
    const current = permissions[row.permission];
    if (
      current === undefined ||
      SCOPE_BREADTH[row.scope] > SCOPE_BREADTH[current]
    ) {
      permissions[row.permission] = row.scope;
    }
  }
  return permissions;
}
