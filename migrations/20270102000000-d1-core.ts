import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MigrationInterface, QueryRunner } from "typeorm";

// Migration 01 D1 core (Module 1): ผู้ใช้ Role Permission กลุ่ม หน่วยงาน และการ map HIS role (12 ตาราง)
// SQL มาจาก Phase 4 (phase-4-data-api/sql/01_d1_core.*.sql) แบบคัดลอกตรง ๆ ซึ่งทดสอบ up → down → up แล้ว
// คำอธิบายแต่ละคอลัมน์อยู่ใน Phase 4 §02 (data dictionary) — สร้างจาก comment ในไฟล์ SQL เดียวกันนี้
//
// 1798848000000 = 2027-01-02 00:00 UTC (เวลาแบบ JavaScript หน่วยมิลลิวินาที ตามที่ TypeORM บังคับ)

function readSql(fileName: string): string {
  return readFileSync(join(import.meta.dirname, "sql", fileName), "utf8");
}

export class D1Core1798848000000 implements MigrationInterface {
  name = "D1Core1798848000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(readSql("01_d1_core.up.sql"));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(readSql("01_d1_core.down.sql"));
  }
}
