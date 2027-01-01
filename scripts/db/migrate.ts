import "reflect-metadata";
import { DataSource } from "typeorm";
import { allMigrations } from "../../migrations";
import { toPgSslOption, type DatabaseSslMode } from "../../src/shared/db/ssl";

// สคริปต์รัน migration ด้วย role hchit_km_owner (DATABASE_MIGRATION_URL)
//
// วิธีใช้:
//   npm run db:migrate          รัน migration ที่ยังไม่ได้รัน (up)
//   npm run db:migrate:status   ดูว่ารันอะไรไปแล้วบ้าง
//   npm run db:migrate:down     ย้อน migration ล่าสุด 1 ตัว (ต้องตั้ง ALLOW_DOWN=yes ด้วย — down ลบข้อมูล)

type Command = "up" | "down" | "status";

function readCommand(): Command {
  const command = process.argv[2];
  if (command === "up" || command === "down" || command === "status") {
    return command;
  }
  throw new Error("ใช้ได้เฉพาะ: up | down | status");
}

function readSslMode(): DatabaseSslMode {
  const value = process.env.DATABASE_SSL ?? "disable";
  if (value === "disable" || value === "require" || value === "verify-full") {
    return value;
  }
  throw new Error("DATABASE_SSL: ค่าไม่ถูกต้อง");
}

function createMigrationDataSource(command: Command): DataSource {
  const migrationUrl = process.env.DATABASE_MIGRATION_URL;
  if (!migrationUrl) {
    throw new Error("DATABASE_MIGRATION_URL: ไม่ได้ตั้งค่า");
  }

  // down ของทุก migration มีตัวกัน: ต้องตั้ง hchit.allow_down=yes ในการเชื่อมต่อนั้นก่อน (Phase 4 06)
  const allowDown = command === "down" && process.env.ALLOW_DOWN === "yes";

  return new DataSource({
    type: "postgres",
    url: migrationUrl,
    ssl: toPgSslOption(readSslMode()),
    schema: "hchit_km",
    synchronize: false,
    migrations: allMigrations,
    migrationsTableName: "typeorm_migrations",
    // แต่ละ migration อยู่ใน transaction ของตัวเอง: ล้มกลางทาง = ย้อนเฉพาะตัวนั้น
    migrationsTransactionMode: "each",
    extra: allowDown ? { options: "-c hchit.allow_down=yes" } : {},
  });
}

async function main(): Promise<void> {
  const command = readCommand();
  const dataSource = await createMigrationDataSource(command).initialize();

  try {
    if (command === "up") {
      const executed = await dataSource.runMigrations();
      console.log(`รัน migration ${executed.length} ตัว`);
      for (const migration of executed) {
        console.log(`  ✓ ${migration.name}`);
      }
    }

    if (command === "down") {
      await dataSource.undoLastMigration();
      console.log("ย้อน migration ล่าสุดแล้ว");
    }

    if (command === "status") {
      const pending = await dataSource.showMigrations();
      console.log(pending ? "มี migration ที่ยังไม่ได้รัน" : "รันครบทุกตัวแล้ว");
    }
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  // แสดงเฉพาะข้อความ ไม่แสดง connection string
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
