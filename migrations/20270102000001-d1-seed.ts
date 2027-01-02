import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MigrationInterface, QueryRunner } from "typeorm";

// Migration 01s D1 seed (Module 1): ข้อมูลตั้งต้นที่ระบบขาดไม่ได้
// Role 10, Permission 23, Role → Permission + scope 30 แถว และกลุ่ม UNMAPPED
// SQL มาจาก Phase 4 (phase-4-data-api/sql/01s_d1_seed.*.sql) แบบคัดลอกตรง ๆ
// แยกจากไฟล์โครงสร้าง (01) ตาม P4-50 เพื่อให้รู้ชัดว่าข้อมูลมาจากไหน และถอยแยกกันได้
//
// ผู้ใช้ SUPER_ADMIN คนแรกไม่อยู่ใน seed — สร้างด้วยสคริปต์ตอนติดตั้ง (Phase 4 §08)
//
// 1798848001000 = 2027-01-02 00:00:01 UTC (ต่อจาก migration 01 หนึ่งวินาที)

function readSql(fileName: string): string {
  return readFileSync(join(import.meta.dirname, "sql", fileName), "utf8");
}

export class D1Seed1798848001000 implements MigrationInterface {
  name = "D1Seed1798848001000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(readSql("01s_d1_seed.up.sql"));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(readSql("01s_d1_seed.down.sql"));
  }
}
