import { afterAll, describe, expect, it } from "vitest";
import type { EntityManager } from "typeorm";
import { getDataSource } from "@/shared/db";

// ตรวจกฎสำคัญของ migration 01 D1 core ในฐานข้อมูล hchit_km_test
// ต่อด้วย role ของแอป (hchit_km_app) — จึงตรวจ "สิทธิ์ของแอป" ไปในตัว
// ดัดแปลงจาก Phase 4 tests/01-d1-core.sql (เฉพาะส่วนของ migration 01)

afterAll(async () => {
  const dataSource = await getDataSource();
  await dataSource.destroy();
});

// รันงานใน transaction แล้ว ROLLBACK เสมอ — test ไม่ทิ้งข้อมูลไว้ในฐานข้อมูล
// (ใช้ withTransaction ไม่ได้ เพราะตัวนั้น COMMIT เมื่องานสำเร็จ)
async function insideRollback<T>(
  work: (manager: EntityManager) => Promise<T>,
): Promise<T> {
  const dataSource = await getDataSource();
  const queryRunner = dataSource.createQueryRunner();
  await queryRunner.connect();
  await queryRunner.startTransaction();
  try {
    return await work(queryRunner.manager);
  } finally {
    await queryRunner.rollbackTransaction();
    await queryRunner.release();
  }
}

describe("migration 01 D1 core", () => {
  it("สร้างครบ 12 ตาราง", async () => {
    const dataSource = await getDataSource();
    const rows: { tablename: string }[] = await dataSource.query(
      `SELECT tablename
         FROM pg_tables
        WHERE schemaname = 'hchit_km' AND tablename <> 'typeorm_migrations'
        ORDER BY tablename`,
    );
    expect(rows.map((row) => row.tablename)).toEqual([
      "departments",
      "his_group_mappings",
      "his_role_sightings",
      "permissions",
      "person_groups",
      "role_permission_scopes",
      "role_permissions",
      "roles",
      "user_departments",
      "user_groups",
      "user_roles",
      "users",
    ]);
  });

  it("สร้างผู้ใช้ได้ และ status เริ่มต้นเป็น ACTIVE", async () => {
    const status = await insideRollback(async (manager) => {
      const [row] = await manager.query(
        "INSERT INTO users (employee_code) VALUES ('0000001') RETURNING status",
      );
      return row.status;
    });
    expect(status).toBe("ACTIVE");
  });

  it("แก้ employee_code หลังสร้างไม่ได้ (BR-D1-05)", async () => {
    await expect(
      insideRollback(async (manager) => {
        await manager.query(
          "INSERT INTO users (employee_code) VALUES ('0000001')",
        );
        await manager.query(
          "UPDATE users SET employee_code = '0000002' WHERE employee_code = '0000001'",
        );
      }),
    ).rejects.toThrow("employee_code แก้ไขไม่ได้");
  });

  it("INACTIVE ต้องมี deactivated_at คู่กันเสมอ", async () => {
    await expect(
      insideRollback(async (manager) => {
        await manager.query(
          "INSERT INTO users (employee_code, status) VALUES ('0000001', 'INACTIVE')",
        );
      }),
    ).rejects.toThrow("ck_users_deactivated");
  });

  it("รหัสพนักงานว่าง (มีแต่ช่องว่าง) ไม่ได้", async () => {
    await expect(
      insideRollback(async (manager) => {
        await manager.query("INSERT INTO users (employee_code) VALUES ('  ')");
      }),
    ).rejects.toThrow("ck_users_employee_code");
  });

  it("แอปเขียนตาราง roles ไม่ได้ (Role มาจาก seed เท่านั้น)", async () => {
    await expect(
      insideRollback(async (manager) => {
        await manager.query(
          "INSERT INTO roles (code, name, kind) VALUES ('X', 'X', 'FUNCTIONAL')",
        );
      }),
    ).rejects.toThrow(/permission denied/);
  });

  it("ผู้ใช้มีกลุ่มหลักได้กลุ่มเดียว", async () => {
    await expect(
      insideRollback(async (manager) => {
        await manager.query(
          "INSERT INTO users (employee_code) VALUES ('0000001')",
        );
        await manager.query(
          "INSERT INTO person_groups (code, name) VALUES ('IT-A', 'กลุ่ม A'), ('IT-B', 'กลุ่ม B')",
        );
        // ใส่กลุ่มหลักทั้ง 2 กลุ่ม — แถวที่ 2 ต้องชน unique index ux_user_groups_one_primary
        await manager.query(
          `INSERT INTO user_groups (user_id, group_id, is_primary)
           SELECT u.id, g.id, true
             FROM users u, person_groups g
            WHERE u.employee_code = '0000001' AND g.code IN ('IT-A', 'IT-B')`,
        );
      }),
    ).rejects.toThrow("ux_user_groups_one_primary");
  });

  it("rolecode ของ HIS ต้องเป็นตัวพิมพ์ใหญ่ ตัวเลข และ _ . - เท่านั้น", async () => {
    await expect(
      insideRollback(async (manager) => {
        await manager.query(
          "INSERT INTO person_groups (code, name) VALUES ('IT-A', 'กลุ่ม A')",
        );
        await manager.query(
          "INSERT INTO his_group_mappings (his_role_code, group_id) SELECT 'it dev', id FROM person_groups WHERE code = 'IT-A'",
        );
      }),
    ).rejects.toThrow("ck_his_group_mappings_code");
  });
});
