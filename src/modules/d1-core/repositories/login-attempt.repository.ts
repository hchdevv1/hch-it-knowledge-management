import type { EntityManager } from "typeorm";

// Repository ของ login_attempts: นับการ login ที่ล้มเหลว (NFR-SEC-05, Phase 4 07 §6)
// ตารางนี้เก็บเฉพาะครั้งที่ล้มเหลว; แอป INSERT / SELECT / DELETE ได้ แต่ UPDATE ไม่ได้

// SQL เทียบเท่า:
//   SELECT count(*) FROM login_attempts
//    WHERE employee_code = $1 AND attempted_at > now() - interval '15 minutes'
// employeeCode เป็น null = ไม่นับต่อรหัส (คืน 0)
export async function countRecentFailuresByCode(
  manager: EntityManager,
  employeeCode: string | null,
  withinMinutes: number,
): Promise<number> {
  if (employeeCode === null) {
    return 0;
  }
  const [row] = await manager.query(
    `SELECT count(*)::int AS count FROM login_attempts
      WHERE employee_code = $1 AND attempted_at > now() - make_interval(mins => $2)`,
    [employeeCode, withinMinutes],
  );
  return row.count;
}

// เหมือนข้างบน แต่นับต่อ IP
export async function countRecentFailuresByIp(
  manager: EntityManager,
  ipAddress: string | null,
  withinMinutes: number,
): Promise<number> {
  if (ipAddress === null) {
    return 0;
  }
  const [row] = await manager.query(
    `SELECT count(*)::int AS count FROM login_attempts
      WHERE ip_address = $1 AND attempted_at > now() - make_interval(mins => $2)`,
    [ipAddress, withinMinutes],
  );
  return row.count;
}

// SQL เทียบเท่า: INSERT INTO login_attempts (employee_code, ip_address) VALUES ($1, $2)
// ต้องรู้อย่างน้อยรหัสหรือ IP (CHECK ck_login_attempts_who) — ไม่รู้ทั้งคู่ก็ไม่ต้องบันทึก
export async function recordFailedAttempt(
  manager: EntityManager,
  employeeCode: string | null,
  ipAddress: string | null,
): Promise<void> {
  if (employeeCode === null && ipAddress === null) {
    return;
  }
  await manager.query(
    "INSERT INTO login_attempts (employee_code, ip_address) VALUES ($1, $2)",
    [employeeCode, ipAddress],
  );
}

// login สำเร็จ → ล้างประวัติล้มเหลวของรหัสนี้
// SQL เทียบเท่า: DELETE FROM login_attempts WHERE employee_code = $1
export async function clearFailuresOfCode(
  manager: EntityManager,
  employeeCode: string,
): Promise<void> {
  await manager.query("DELETE FROM login_attempts WHERE employee_code = $1", [
    employeeCode,
  ]);
}
