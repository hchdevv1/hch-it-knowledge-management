import type { EntityManager } from "typeorm";
import { UserEntity, type User } from "../entities";

// Repository ของ users: รวม "คำสั่งอ่าน/เขียนตาราง users" ไว้ที่เดียว
// ไม่มีกฎธุรกิจ (เช่น ใครสร้างผู้ใช้ได้) — กฎอยู่ใน service ชั้นถัดไป
//
// ทุกฟังก์ชันรับ manager เข้ามา แทนที่จะเรียก getDataSource() เอง
// เพื่อให้ service ส่ง manager ของ transaction เดียวกันมาได้
// (เช่น สร้างผู้ใช้ + เขียน audit ต้องสำเร็จหรือล้มพร้อมกัน)

// ข้อมูลที่ต้องส่งตอนสร้างผู้ใช้ — field อื่นฐานข้อมูลใส่ค่าเริ่มต้นให้
export interface NewUser {
  employeeCode: string;
  firstName?: string | null;
  lastName?: string | null;
  positionTitle?: string | null;
  competencyEnabled?: boolean;
  createdBy?: string | null;
}

// SQL เทียบเท่า: SELECT * FROM hchit_km.users WHERE id = $1 LIMIT 1
export async function findUserById(
  manager: EntityManager,
  id: string,
): Promise<User | null> {
  return manager.findOneBy(UserEntity, { id });
}

// SQL เทียบเท่า: SELECT * FROM hchit_km.users WHERE employee_code = $1 LIMIT 1
// ใช้ตอน login: HIS ตอบ usercode มา แล้วหาว่ามี Local User ไหม
export async function findUserByEmployeeCode(
  manager: EntityManager,
  employeeCode: string,
): Promise<User | null> {
  return manager.findOneBy(UserEntity, { employeeCode });
}

// SQL เทียบเท่า:
//   INSERT INTO hchit_km.users (employee_code, first_name, last_name, position_title, competency_enabled, created_by)
//   VALUES ($1, $2, $3, $4, $5, $6)
//   RETURNING *
// รหัสซ้ำ → ฐานข้อมูลปฏิเสธด้วย ux_users_employee_code (service เป็นคนแปลงเป็นข้อความให้ผู้ใช้)
export async function insertUser(
  manager: EntityManager,
  newUser: NewUser,
): Promise<User> {
  const user = manager.create(UserEntity, {
    employeeCode: newUser.employeeCode,
    firstName: newUser.firstName ?? null,
    lastName: newUser.lastName ?? null,
    positionTitle: newUser.positionTitle ?? null,
    competencyEnabled: newUser.competencyEnabled ?? false,
    createdBy: newUser.createdBy ?? null,
  });
  return manager.save(UserEntity, user);
}

// login สำเร็จ: อัปเดตชื่อจาก HIS และเวลา login ล่าสุด
// SQL เทียบเท่า: UPDATE hchit_km.users SET his_username = $2, last_login_at = now() WHERE id = $1
export async function recordSuccessfulLogin(
  manager: EntityManager,
  userId: string,
  hisUsername: string,
): Promise<void> {
  await manager.update(
    UserEntity,
    { id: userId },
    { hisUsername, lastLoginAt: () => "now()" },
  );
}
