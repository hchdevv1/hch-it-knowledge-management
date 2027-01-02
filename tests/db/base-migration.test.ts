import { afterAll, describe, expect, it } from "vitest";
import { getDataSource } from "@/shared/db";

// ตรวจผลของ migration 00 base ในฐานข้อมูล hchit_km_test

afterAll(async () => {
  const dataSource = await getDataSource();
  await dataSource.destroy();
});

describe("migration 00 base", () => {
  it("มีฟังก์ชันกลาง set_updated_at และ forbid_mutation", async () => {
    const dataSource = await getDataSource();
    const rows: { proname: string }[] = await dataSource.query(
      `SELECT p.proname
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'hchit_km'
        ORDER BY p.proname`,
    );
    // ใช้ arrayContaining เพราะ migration ถัดไปเพิ่มฟังก์ชันของตัวเองใน schema เดียวกัน
    expect(rows.map((row) => row.proname)).toEqual(
      expect.arrayContaining(["forbid_mutation", "set_updated_at"]),
    );
  });

  it("มีตารางประวัติ typeorm_migrations (แอปมองเห็นแต่ไม่มีสิทธิ์อ่าน)", async () => {
    const dataSource = await getDataSource();
    const [row] = await dataSource.query(
      "SELECT to_regclass('hchit_km.typeorm_migrations') IS NOT NULL AS exists",
    );
    expect(row.exists).toBe(true);
  });

  it("ภาษาไทยแยกเป็น trigram ได้ (จำเป็นต่อการค้นหา)", async () => {
    const dataSource = await getDataSource();
    const [row] = await dataSource.query(
      "SELECT cardinality(public.show_trgm('เครื่องพิมพ์')) AS count",
    );
    expect(Number(row.count)).toBeGreaterThan(0);
  });
});
