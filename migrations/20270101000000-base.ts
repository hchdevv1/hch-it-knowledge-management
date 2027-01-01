import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MigrationInterface, QueryRunner } from "typeorm";

// Migration 00 base (Module 0): ฟังก์ชันกลาง set_updated_at(), forbid_mutation() และสิทธิ์เริ่มต้นของ schema
// SQL มาจาก Phase 4 (phase-4-data-api/sql/00_base.*.sql) แบบคัดลอกตรง ๆ ซึ่งทดสอบ up → down → up แล้ว
// เก็บ SQL เป็นไฟล์แยก เพื่อให้อ่านและเทียบกับเอกสาร Phase 4 ได้ง่าย
//
// TypeORM บังคับให้ชื่อ class ลงท้ายด้วยเวลาแบบ JavaScript (มิลลิวินาที): 1798761600000 = 2027-01-01 00:00 UTC

function readSql(fileName: string): string {
  return readFileSync(join(import.meta.dirname, "sql", fileName), "utf8");
}

export class Base1798761600000 implements MigrationInterface {
  name = "Base1798761600000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(readSql("00_base.up.sql"));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(readSql("00_base.down.sql"));
  }
}
