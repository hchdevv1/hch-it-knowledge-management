// ชนิดผลลัพธ์ของ Server Action ตามสัญญา Phase 4 07 §1
// หลักคือ action ไม่ throw ให้หน้าจอ แต่คืน Result ที่บอกว่าสำเร็จหรือล้มเหลวเพราะอะไร

export type ActionError =
  // Zod ไม่ผ่าน: fields = { ชื่อช่อง: ข้อความ } ให้ฟอร์มแสดงใต้ช่อง
  | { type: "VALIDATION"; fields: Record<string, string> }
  // session หมดอายุ → หน้าจอพาไปหน้า login
  | { type: "UNAUTHENTICATED" }
  // ไม่มีสิทธิ์ (ไม่บอกว่าข้อมูลมีอยู่หรือไม่)
  | { type: "FORBIDDEN" }
  | { type: "NOT_FOUND" }
  // สถานะไม่ถูกต้อง เช่น ส่งตรวจซ้ำ
  | { type: "CONFLICT"; message: string }
  // ผิดกฎธุรกิจ (ตรงกับ trigger/CHECK ใน DB)
  | { type: "RULE"; code: string; message: string }
  // ข้อผิดพลาดที่ไม่คาดคิด: แสดงผู้ใช้เฉพาะ requestId ส่วนรายละเอียดอยู่ใน log
  | { type: "INTERNAL"; requestId: string };

export type Result<T> =
  { ok: true; data: T } | { ok: false; error: ActionError };

// ตัวช่วยสร้าง Result ให้อ่านง่าย: return success(data) / return failure({ type: "FORBIDDEN" })
export function success<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function failure(error: ActionError): Result<never> {
  return { ok: false, error };
}

// รหัสอ้างอิงที่ผู้ใช้แจ้งผู้ดูแลได้ และใช้ค้นหาใน log
export function createRequestId(): string {
  return crypto.randomUUID();
}
