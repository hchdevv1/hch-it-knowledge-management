// รายการ entity ทั้งหมดของ D1 — src/shared/db/entities.ts นำไปลงทะเบียนกับ DataSource
// ไฟล์นี้ import ได้แค่ entity (ห้าม import repository/service) เพื่อไม่ให้เกิดการ import วนกับ shared/db
import { UserEntity } from "./user.entity";

export { UserEntity };
export type { User, UserStatus } from "./user.entity";

export const d1CoreEntities = [UserEntity];
