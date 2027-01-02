import { EntitySchema } from "typeorm";

// Entity ของตาราง hchit_km.users (migration 01, Phase 4 §02 data dictionary)
//
// เขียนแบบ EntitySchema (P5-07): แยกเป็น 2 ส่วน
//   1) interface User — "หน้าตาข้อมูล" ที่โค้ด TypeScript ใช้ (ชื่อแบบ camelCase)
//   2) UserEntity     — "การจับคู่" แต่ละ field กับคอลัมน์จริงในตาราง (ชื่อแบบ snake_case)
//
// กฎของข้อมูล (UNIQUE, CHECK, trigger) อยู่ในฐานข้อมูลแล้ว ที่นี่ไม่ต้องเขียนซ้ำ
// synchronize ปิดอยู่ TypeORM จึงไม่สร้างหรือแก้ตารางจากไฟล์นี้ — ใช้อ่านและเขียนข้อมูลเท่านั้น

export type UserStatus = "ACTIVE" | "INACTIVE";

export interface User {
  id: string;
  employeeCode: string;
  hisUsername: string | null;
  displayNameOverride: string | null;
  firstName: string | null;
  lastName: string | null;
  positionTitle: string | null;
  bio: string | null;
  status: UserStatus;
  competencyEnabled: boolean;
  deactivatedAt: Date | null;
  lastLoginAt: Date | null;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export const UserEntity = new EntitySchema<User>({
  name: "User",
  tableName: "users",
  columns: {
    // ฐานข้อมูลสร้าง id ให้เอง (DEFAULT gen_random_uuid())
    id: { type: "uuid", primary: true, generated: "uuid" },
    employeeCode: { name: "employee_code", type: "text" },
    hisUsername: { name: "his_username", type: "text", nullable: true },
    displayNameOverride: {
      name: "display_name_override",
      type: "text",
      nullable: true,
    },
    firstName: { name: "first_name", type: "text", nullable: true },
    lastName: { name: "last_name", type: "text", nullable: true },
    positionTitle: { name: "position_title", type: "text", nullable: true },
    bio: { type: "text", nullable: true },
    status: { type: "text", default: "ACTIVE" },
    competencyEnabled: {
      name: "competency_enabled",
      type: "boolean",
      default: false,
    },
    deactivatedAt: {
      name: "deactivated_at",
      type: "timestamptz",
      nullable: true,
    },
    lastLoginAt: { name: "last_login_at", type: "timestamptz", nullable: true },
    // เก็บเป็น uuid ตรง ๆ (ยังไม่ผูก relation) — อ่านง่ายกว่า และพอสำหรับงานตอนนี้
    createdBy: { name: "created_by", type: "uuid", nullable: true },
    // ฐานข้อมูลใส่เวลาให้เอง (DEFAULT now() และ trigger set_updated_at)
    createdAt: { name: "created_at", type: "timestamptz", createDate: true },
    updatedAt: { name: "updated_at", type: "timestamptz", updateDate: true },
  },
});
