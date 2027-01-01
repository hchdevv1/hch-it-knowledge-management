import { getDataSource } from "./data-source";

// ตรวจว่าแอปยังต่อฐานข้อมูลได้ (ใช้กับ GET /health)
// คืน true/false เท่านั้น — ห้ามส่งรายละเอียด error ออกไป (อาจมีข้อมูลภายใน)
export async function isDatabaseReachable(): Promise<boolean> {
  try {
    const dataSource = await getDataSource();
    await dataSource.query("SELECT 1");
    return true;
  } catch (error) {
    // บันทึกเหตุผลลง log ของ server เท่านั้น (ข้อความจาก env.ts ไม่มีค่าลับ)
    console.error(
      "health: ต่อฐานข้อมูลไม่ได้ —",
      error instanceof Error ? error.message : "ไม่ทราบสาเหตุ",
    );
    return false;
  }
}
