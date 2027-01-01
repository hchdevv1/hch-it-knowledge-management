import { isDatabaseReachable } from "@/shared/db";

// GET /health — ให้ PM2/Nginx ตรวจว่าระบบพร้อม (Phase 4 07 §2)
// ไม่ต้อง login และคืนเฉพาะ { status } ห้ามมีข้อมูลภายใน (เวอร์ชัน, ชื่อ host, ข้อความ error)
export async function GET(): Promise<Response> {
  const databaseOk = await isDatabaseReachable();

  if (databaseOk) {
    return Response.json({ status: "ok" });
  }
  return Response.json({ status: "unavailable" }, { status: 503 });
}
