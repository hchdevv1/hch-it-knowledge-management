import type { EntityManager } from "typeorm";
import { getDataSource } from "@/shared/db";

// รันงานใน transaction แล้ว ROLLBACK เสมอ — test ไม่ทิ้งข้อมูลไว้ในฐานข้อมูล
// (ใช้ withTransaction ไม่ได้ เพราะตัวนั้น COMMIT เมื่องานสำเร็จ)
// DDL ใน PostgreSQL ก็ย้อนได้ เช่น partition ที่ฟังก์ชันสร้างระหว่าง test จะหายไปด้วย
export async function insideRollback<T>(
  work: (manager: EntityManager) => Promise<T>,
): Promise<T> {
  const dataSource = await getDataSource();
  const queryRunner = dataSource.createQueryRunner();
  await queryRunner.connect();
  await queryRunner.startTransaction();
  try {
    return await work(queryRunner.manager);
  } finally {
    await queryRunner.rollbackTransaction();
    await queryRunner.release();
  }
}
