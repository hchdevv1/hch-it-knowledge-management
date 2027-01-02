import type { EntityManager } from "typeorm";

// Repository ของ his_role_sightings: rolecode ที่เคยเห็นตอน login (FR-D1-08)
// Admin ใช้ดูว่ามี rolecode ไหนที่ยังไม่ได้ map เข้ากลุ่ม

// เห็นครั้งแรก → เพิ่มแถว · เห็นซ้ำ → นับเพิ่มและอัปเดตเวลาล่าสุด
// SQL "INSERT ... ON CONFLICT DO UPDATE" ทำทั้งสองกรณีในคำสั่งเดียว (เรียกว่า upsert)
// จึงไม่ชนกันแม้ 2 คนที่ rolecode เดียวกัน login พร้อมกัน
export async function recordRoleSighting(
  manager: EntityManager,
  hisRoleCode: string,
): Promise<void> {
  await manager.query(
    `INSERT INTO his_role_sightings (his_role_code) VALUES ($1)
     ON CONFLICT (his_role_code)
     DO UPDATE SET last_seen_at = now(),
                   seen_count   = his_role_sightings.seen_count + 1`,
    [hisRoleCode],
  );
}
