// รายการ migration ทั้งหมด เรียงตามลำดับที่ต้องรัน
// เพิ่ม migration ใหม่ต่อท้ายเสมอ และห้ามแก้ migration ที่รันไปแล้ว
import { Base1798761600000 } from "./20270101000000-base";
import { D1Core1798848000000 } from "./20270102000000-d1-core";
import { D1Seed1798848001000 } from "./20270102000001-d1-seed";

export const allMigrations = [
  Base1798761600000,
  D1Core1798848000000,
  D1Seed1798848001000,
];
