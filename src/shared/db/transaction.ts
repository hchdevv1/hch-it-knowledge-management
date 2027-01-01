import type { EntityManager } from "typeorm";
import { getDataSource } from "./data-source";

// รันงานทั้งหมดใน transaction เดียว: สำเร็จทั้งหมด (COMMIT) หรือยกเลิกทั้งหมด (ROLLBACK)
// ใช้กับทุก service ที่เขียนข้อมูล เพื่อให้ข้อมูลหลัก + audit + event อยู่ transaction เดียวกัน (BR-G-05)
//
// ตัวอย่าง:
//   const user = await withTransaction(async (manager) => {
//     const saved = await manager.save(newUser);
//     await writeAudit(manager, { ... });   // ใช้ manager ตัวเดียวกัน
//     return saved;
//   });
//
// SQL ที่เกิดขึ้นจริง:  BEGIN; ...คำสั่งทั้งหมด...; COMMIT;   (ถ้ามี error → ROLLBACK;)
export async function withTransaction<T>(
  work: (manager: EntityManager) => Promise<T>,
): Promise<T> {
  const dataSource = await getDataSource();
  return dataSource.transaction(work);
}
