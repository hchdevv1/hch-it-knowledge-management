import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MigrationInterface, QueryRunner } from "typeorm";

// Migration 02 D1 platform (Module 1): session, audit log (แบ่ง partition รายเดือน) และ outbox
// SQL มาจาก Phase 4 (phase-4-data-api/sql/02_d1_platform.*.sql) แบบคัดลอกตรง ๆ
// up สร้าง partition ของ audit log ให้เดือนปัจจุบัน + 3 เดือนข้างหน้า (worker จะสร้างเดือนถัดไปเองทุกวัน)
//
// 1798848002000 = 2027-01-02 00:00:02 UTC

function readSql(fileName: string): string {
  return readFileSync(join(import.meta.dirname, "sql", fileName), "utf8");
}

export class D1Platform1798848002000 implements MigrationInterface {
  name = "D1Platform1798848002000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(readSql("02_d1_platform.up.sql"));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(readSql("02_d1_platform.down.sql"));
  }
}
