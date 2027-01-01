import { afterAll, describe, expect, it } from "vitest";
import { getDataSource, withTransaction } from "@/shared/db";

// test นี้ต่อฐานข้อมูล hchit_km_test จริง (npm run check สร้างให้ใหม่ทุกครั้ง)

afterAll(async () => {
  const dataSource = await getDataSource();
  await dataSource.destroy();
});

describe("การเชื่อมต่อของแอป", () => {
  it("ใช้ role hchit_km_app, เวลา UTC และหา schema hchit_km ก่อน", async () => {
    const dataSource = await getDataSource();
    const [row] = await dataSource.query(
      "SELECT current_user AS role, current_setting('TimeZone') AS timezone, current_setting('search_path') AS search_path",
    );
    expect(row).toEqual({
      role: "hchit_km_app",
      timezone: "UTC",
      search_path: "hchit_km, public",
    });
  });

  it("role ของแอปสร้างตารางเองไม่ได้ (เปลี่ยน schema ผ่าน migration เท่านั้น)", async () => {
    const dataSource = await getDataSource();
    await expect(
      dataSource.query("CREATE TABLE hchit_km.not_allowed (id int)"),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("withTransaction", () => {
  it("คืนค่าที่งานส่งกลับมา", async () => {
    const result = await withTransaction(async (manager) => {
      const [row] = await manager.query("SELECT 1 + 1 AS answer");
      return row.answer;
    });
    expect(result).toBe(2);
  });

  it("ถ้างานมี error: ยกเลิกทั้งหมด (ROLLBACK) และส่ง error ต่อ", async () => {
    // ใช้ตัวแปรของ transaction: SET LOCAL หายไปเมื่อ transaction จบ
    // ทดสอบว่า error ถูกส่งต่อ และ connection กลับมาใช้งานได้ตามปกติ
    await expect(
      withTransaction(async (manager) => {
        await manager.query("SET LOCAL application_name = 'inside'");
        throw new Error("งานล้มกลางทาง");
      }),
    ).rejects.toThrow("งานล้มกลางทาง");

    const [row] = await withTransaction((manager) =>
      manager.query("SELECT current_setting('application_name') AS name"),
    );
    expect(row.name).not.toBe("inside");
  });
});
