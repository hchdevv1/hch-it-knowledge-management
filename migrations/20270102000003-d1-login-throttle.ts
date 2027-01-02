import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MigrationInterface, QueryRunner } from "typeorm";

// Migration 02b D1 login throttle (Module 1): ตาราง login_attempts นับการ login ที่ล้มเหลว (NFR-SEC-05, P4-53)
// SQL มาจาก Phase 4 (phase-4-data-api/sql/02b_d1_login_throttle.*.sql) แบบคัดลอกตรง ๆ
//
// 1798848003000 = 2027-01-02 00:00:03 UTC

function readSql(fileName: string): string {
  return readFileSync(join(import.meta.dirname, "sql", fileName), "utf8");
}

export class D1LoginThrottle1798848003000 implements MigrationInterface {
  name = "D1LoginThrottle1798848003000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(readSql("02b_d1_login_throttle.up.sql"));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(readSql("02b_d1_login_throttle.down.sql"));
  }
}
