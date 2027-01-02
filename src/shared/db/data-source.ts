import "reflect-metadata";
import { DataSource } from "typeorm";
import { getEnv } from "@/shared/config/env";
import { allEntities } from "./entities";
import { toPgSslOption } from "./ssl";

// DataSource = ตัวจัดการการเชื่อมต่อฐานข้อมูลของ TypeORM (ภายในมี connection pool)
// แอปใช้ role hchit_km_app (DATABASE_URL) เท่านั้น — migration ใช้ role owner แยกใน scripts/db/migrate.ts

function createAppDataSource(): DataSource {
  const env = getEnv();

  return new DataSource({
    type: "postgres",
    url: env.DATABASE_URL,
    ssl: toPgSslOption(env.DATABASE_SSL),
    schema: "hchit_km",
    // ห้ามให้ TypeORM สร้าง/แก้ตารางเอง — เปลี่ยน schema ด้วย migration เท่านั้น (B-02)
    synchronize: false,
    migrationsRun: false,
    // entity ของทุก Domain รวมอยู่ใน ./entities.ts
    entities: allEntities,
    extra: { max: env.DATABASE_POOL_MAX },
  });
}

// ตอนพัฒนา Next.js โหลดโค้ดใหม่บ่อย (hot reload) ถ้าสร้าง DataSource ใหม่ทุกครั้งจะเปิด connection ค้างเต็มไปหมด
// จึงเก็บตัวเดียวไว้ใน globalThis แล้วใช้ซ้ำ
const globalStore = globalThis as unknown as {
  hchitKmDataSource?: Promise<DataSource>;
};

// เรียกฟังก์ชันนี้ทุกครั้งที่ต้องใช้ฐานข้อมูล: ครั้งแรกจะเชื่อมต่อ ครั้งต่อไปคืนตัวเดิม
export function getDataSource(): Promise<DataSource> {
  if (globalStore.hchitKmDataSource === undefined) {
    globalStore.hchitKmDataSource = createAppDataSource().initialize();
  }
  return globalStore.hchitKmDataSource;
}
