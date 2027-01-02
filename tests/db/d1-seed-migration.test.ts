import { afterAll, describe, expect, it } from "vitest";
import { getDataSource } from "@/shared/db";

// ตรวจข้อมูลตั้งต้นจาก migration 01s D1 seed ในฐานข้อมูล hchit_km_test
// ตัวเลขและสิทธิ์อ้างอิง Phase 2 §02 §3 (ตาราง Role → Permission → scope)

afterAll(async () => {
  const dataSource = await getDataSource();
  await dataSource.destroy();
});

// permission ของ Role หนึ่ง พร้อม scope เรียงตามรหัส เช่น "admin.users:SYSTEM"
async function permissionsOf(roleCode: string): Promise<string[]> {
  const dataSource = await getDataSource();
  const rows: { entry: string }[] = await dataSource.query(
    `SELECT p.code || ':' || s.scope_type AS entry
       FROM roles r
       JOIN role_permissions rp       ON rp.role_id = r.id
       JOIN permissions p             ON p.id = rp.permission_id
       JOIN role_permission_scopes s  ON s.role_permission_id = rp.id
      WHERE r.code = $1
      ORDER BY entry`,
    [roleCode],
  );
  return rows.map((row) => row.entry);
}

describe("migration 01s D1 seed", () => {
  it("จำนวนครบ: Role 10, Permission 23, scope 30 แถว", async () => {
    const dataSource = await getDataSource();
    const [row] = await dataSource.query(
      `SELECT (SELECT count(*) FROM roles)::int                  AS roles,
              (SELECT count(*) FROM permissions)::int            AS permissions,
              (SELECT count(*) FROM role_permission_scopes)::int AS scopes`,
    );
    expect(row).toEqual({ roles: 10, permissions: 23, scopes: 30 });
  });

  it("HIS_READER อ่านความรู้ได้อย่างเดียว และมอบให้ผู้ใช้ไม่ได้", async () => {
    expect(await permissionsOf("HIS_READER")).toEqual([
      "knowledge.read:SYSTEM",
    ]);

    const dataSource = await getDataSource();
    const [row] = await dataSource.query(
      "SELECT is_assignable FROM roles WHERE code = 'HIS_READER'",
    );
    expect(row.is_assignable).toBe(false);
  });

  it("SUPER_ADMIN มีเฉพาะสิทธิ์ดูแลระบบ ไม่มีสิทธิ์งานความรู้ การเรียน สมรรถนะ", async () => {
    expect(await permissionsOf("SUPER_ADMIN")).toEqual([
      "admin.audit:SYSTEM",
      "admin.his_mapping:SYSTEM",
      "admin.users:SYSTEM",
      "files.manage:SYSTEM",
    ]);
  });

  it("KN_EDITOR เขียนได้เฉพาะของตัวเอง (scope OWN)", async () => {
    expect(await permissionsOf("KN_EDITOR")).toEqual([
      "knowledge.read:SYSTEM",
      "knowledge.write:OWN",
    ]);
  });

  it("มีกลุ่มระบบ UNMAPPED สำหรับผู้ใช้ HIS ที่ rolecode ยังไม่ถูก map", async () => {
    const dataSource = await getDataSource();
    const [row] = await dataSource.query(
      "SELECT is_system, is_active FROM person_groups WHERE code = 'UNMAPPED'",
    );
    expect(row).toEqual({ is_system: true, is_active: true });
  });

  it("แอปลบ permission ไม่ได้ (ข้อมูลนี้มาจาก seed เท่านั้น)", async () => {
    const dataSource = await getDataSource();
    await expect(
      dataSource.query("DELETE FROM permissions WHERE code = 'admin.audit'"),
    ).rejects.toThrow(/permission denied/);
  });
});
