import { afterAll, describe, expect, it } from "vitest";
import { getDataSource } from "@/shared/db";
import { insideRollback } from "./inside-rollback";

// ตรวจกฎสำคัญของ migration 02 D1 platform และ 02b login throttle ในฐานข้อมูล hchit_km_test
// ต่อด้วย role ของแอป (hchit_km_app) และ ROLLBACK ทุก test ที่เขียนข้อมูล
// ดัดแปลงจาก Phase 4 tests/01-d1-core.sql (ส่วนของ 02 และ 02b)

afterAll(async () => {
  const dataSource = await getDataSource();
  await dataSource.destroy();
});

// แถว audit ขั้นต่ำที่ผ่านทุก CHECK
const INSERT_AUDIT = `INSERT INTO audit_logs (source_domain, action, resource_type, result)
                      VALUES ('D1', 'user.create', 'user', 'SUCCESS')`;

describe("migration 02 — audit_logs", () => {
  it("มี partition เดือนปัจจุบัน + 3 เดือนข้างหน้า และ partition default", async () => {
    const dataSource = await getDataSource();
    const rows: { name: string }[] = await dataSource.query(
      `SELECT c.relname AS name
         FROM pg_inherits i
         JOIN pg_class c ON c.oid = i.inhrelid
        WHERE i.inhparent = 'hchit_km.audit_logs'::regclass
        ORDER BY c.relname`,
    );
    const names = rows.map((row) => row.name);
    expect(names).toContain("audit_logs_default");
    // ชื่อ partition รายเดือนเป็นแบบ audit_logs_YYYY_MM — ต้องมีอย่างน้อย 4 เดือน
    const monthly = names.filter((name) =>
      /^audit_logs_\d{4}_\d{2}$/.test(name),
    );
    expect(monthly.length).toBeGreaterThanOrEqual(4);
  });

  it("แอปเขียน audit ได้ และแถวไปอยู่ใน partition ของเดือนนั้น (ไม่ตกไป default)", async () => {
    const partition = await insideRollback(async (manager) => {
      const [row] = await manager.query(
        `${INSERT_AUDIT} RETURNING tableoid::regclass::text AS partition`,
      );
      return row.partition;
    });
    expect(partition).toMatch(/audit_logs_\d{4}_\d{2}$/);
  });

  // ป้องกัน 2 ชั้น: (1) แอปไม่มีสิทธิ์ UPDATE/DELETE (ตรวจที่นี่)
  // (2) trigger forbid_mutation กันแม้แต่ owner — ทดสอบจาก role ของแอปไม่ได้ เพราะชั้น 1 ตัดก่อน
  it("แก้ audit ไม่ได้ (แอปไม่มีสิทธิ์ UPDATE)", async () => {
    await expect(
      insideRollback(async (manager) => {
        await manager.query(INSERT_AUDIT);
        await manager.query("UPDATE audit_logs SET result = 'DENIED'");
      }),
    ).rejects.toThrow(/permission denied/);
  });

  it("ลบ audit ไม่ได้ (แอปไม่มีสิทธิ์ DELETE)", async () => {
    await expect(
      insideRollback(async (manager) => {
        await manager.query(INSERT_AUDIT);
        await manager.query("DELETE FROM audit_logs");
      }),
    ).rejects.toThrow(/permission denied/);
  });

  it("result ต้องเป็น SUCCESS / FAILURE / DENIED เท่านั้น", async () => {
    await expect(
      insideRollback(async (manager) => {
        await manager.query(
          `INSERT INTO audit_logs (source_domain, action, resource_type, result)
           VALUES ('D1', 'x', 'x', 'OK')`,
        );
      }),
    ).rejects.toThrow("ck_audit_logs_result");
  });

  it("แอปสร้าง partition ล่วงหน้าผ่านฟังก์ชันได้ (แม้ไม่มีสิทธิ์ CREATE TABLE เอง)", async () => {
    const created = await insideRollback(async (manager) => {
      // up สร้างไว้ถึง +3 เดือน ขอถึง +5 จึงต้องได้ใหม่ 2 ตัว
      const [row] = await manager.query(
        "SELECT ensure_audit_partitions(5) AS created",
      );
      return row.created;
    });
    expect(created).toBe(2);
  });

  it("ลบ partition ที่ยังไม่ครบ 3 ปีไม่ได้", async () => {
    await expect(
      insideRollback(async (manager) => {
        await manager.query(
          "SELECT drop_audit_partitions_before(current_date)",
        );
      }),
    ).rejects.toThrow("เก่ากว่า 3 ปี");
  });
});

describe("migration 02 — user_sessions", () => {
  it("session ต้องรู้ว่าเป็นใคร (Local User หรือ usercode ของ HIS)", async () => {
    await expect(
      insideRollback(async (manager) => {
        await manager.query(
          `INSERT INTO user_sessions (token_hash, expires_at)
           VALUES ('\\x01', now() + interval '1 hour')`,
        );
      }),
    ).rejects.toThrow("ck_user_sessions_identity");
  });

  it("session ของผู้ใช้ HIS ที่ไม่มี Local User สร้างได้", async () => {
    const count = await insideRollback(async (manager) => {
      await manager.query(
        `INSERT INTO user_sessions (token_hash, his_usercode, expires_at)
         VALUES ('\\x01', '0000001', now() + interval '1 hour')`,
      );
      const [row] = await manager.query(
        "SELECT count(*)::int AS count FROM user_sessions",
      );
      return row.count;
    });
    expect(count).toBe(1);
  });
});

describe("migration 02b — login_attempts", () => {
  it("บันทึก นับ และลบได้", async () => {
    const count = await insideRollback(async (manager) => {
      await manager.query(
        "INSERT INTO login_attempts (employee_code, ip_address) VALUES ('x001', '10.0.0.5')",
      );
      const [row] = await manager.query(
        `SELECT count(*)::int AS count FROM login_attempts
          WHERE employee_code = 'x001' AND attempted_at > now() - interval '15 minutes'`,
      );
      await manager.query(
        "DELETE FROM login_attempts WHERE employee_code = 'x001'",
      );
      return row.count;
    });
    expect(count).toBe(1);
  });

  it("แก้ไม่ได้ (แอปไม่มีสิทธิ์ UPDATE)", async () => {
    await expect(
      insideRollback(async (manager) => {
        await manager.query("UPDATE login_attempts SET employee_code = 'x002'");
      }),
    ).rejects.toThrow(/permission denied/);
  });

  it("ต้องรู้อย่างน้อยรหัสหรือ IP", async () => {
    await expect(
      insideRollback(async (manager) => {
        await manager.query(
          "INSERT INTO login_attempts (employee_code, ip_address) VALUES (NULL, NULL)",
        );
      }),
    ).rejects.toThrow("ck_login_attempts_who");
  });
});
