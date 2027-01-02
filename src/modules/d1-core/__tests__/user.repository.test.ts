import { afterAll, describe, expect, it } from "vitest";
import { getDataSource } from "@/shared/db";
import { insideRollback } from "../../../../tests/db/inside-rollback";
import {
  findUserByEmployeeCode,
  findUserById,
  insertUser,
} from "../repositories/user.repository";

// integration test: repository + PostgreSQL จริง (hchit_km_test) — ROLLBACK ทุก test
// ข้อมูลทดสอบเป็นข้อมูลสมมติ ไม่ใช่บุคคลจริง

afterAll(async () => {
  const dataSource = await getDataSource();
  await dataSource.destroy();
});

describe("user.repository", () => {
  it("insertUser: คืนผู้ใช้ที่ฐานข้อมูลเติมค่าเริ่มต้นให้แล้ว", async () => {
    const user = await insideRollback((manager) =>
      insertUser(manager, {
        employeeCode: "0000001",
        firstName: "ทดสอบ",
        lastName: "ระบบ",
      }),
    );

    expect(user.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(user.employeeCode).toBe("0000001");
    expect(user.firstName).toBe("ทดสอบ");
    expect(user.status).toBe("ACTIVE");
    expect(user.competencyEnabled).toBe(false);
    expect(user.deactivatedAt).toBeNull();
    expect(user.createdAt).toBeInstanceOf(Date);
  });

  it("findUserByEmployeeCode: เจอผู้ใช้ที่มีอยู่", async () => {
    const found = await insideRollback(async (manager) => {
      await insertUser(manager, { employeeCode: "0000001" });
      return findUserByEmployeeCode(manager, "0000001");
    });
    expect(found?.employeeCode).toBe("0000001");
  });

  it("findUserByEmployeeCode: ไม่เจอ → null", async () => {
    const found = await insideRollback((manager) =>
      findUserByEmployeeCode(manager, "9999999"),
    );
    expect(found).toBeNull();
  });

  it("findUserById: อ่านกลับได้ตรงกับที่สร้าง", async () => {
    const [created, found] = await insideRollback(async (manager) => {
      const user = await insertUser(manager, { employeeCode: "0000001" });
      return [user, await findUserById(manager, user.id)] as const;
    });
    expect(found).toEqual(created);
  });

  it("insertUser: รหัสพนักงานซ้ำ → ฐานข้อมูลปฏิเสธ", async () => {
    await expect(
      insideRollback(async (manager) => {
        await insertUser(manager, { employeeCode: "0000001" });
        await insertUser(manager, { employeeCode: "0000001" });
      }),
    ).rejects.toThrow("ux_users_employee_code");
  });
});
