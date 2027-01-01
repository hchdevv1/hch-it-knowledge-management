// ชนิดข้อมูลของการ login ผ่าน HIS Login API (สัญญา CT-HIS: Phase 1 04 §10)

// ข้อมูลตัวตนที่ได้จาก HIS เมื่อ login ผ่าน
export type HisIdentity = {
  usercode: string; // รหัสพนักงาน → จับคู่ users.employee_code
  username: string; // ชื่อเริ่มต้นจาก HIS
  rolecode: string; // ใช้ map กลุ่มบุคลากร เฉพาะผู้ไม่มี Local User
  location: string; // แสดงผลใน session เท่านั้น ห้ามเก็บถาวร
};

// เหตุผลที่ login ไม่ผ่าน — ใช้บันทึก audit/log เท่านั้น
// ผู้ใช้ต้องเห็นข้อความเดียวกันทุกกรณี (BR-D1-02) เพื่อไม่บอกใบ้ว่าผิดที่อะไร
export type HisFailureReason =
  | "REJECTED" // รหัสผิด หรือ HIS ตอบว่าไม่ผ่าน
  | "USERCODE_MISMATCH" // HIS ตอบผ่าน แต่ usercode ไม่ตรงกับที่ส่งไป
  | "TIMEOUT" // HIS ไม่ตอบภายในเวลาที่กำหนด
  | "UNAVAILABLE" // เชื่อมต่อไม่ได้ หรือ HIS ตอบ error ของ server
  | "BAD_RESPONSE"; // HIS ตอบรูปแบบที่อ่านไม่ได้

export type HisLoginResult =
  { ok: true; identity: HisIdentity } | { ok: false; reason: HisFailureReason };

// คำตอบดิบจาก HIS (สถานะ HTTP + เนื้อหา) — ทั้งของจริงและของจำลองต้องคืนรูปแบบนี้
export type HisRawResponse = {
  status: number;
  body: unknown;
};

// "ช่องทาง" ส่งคำขอไป HIS: ของจริงใช้ HTTP, ของจำลองตอบจากข้อมูลในโค้ด
// signal ใช้ยกเลิกเมื่อหมดเวลา
export type HisTransport = (
  request: { usercode: string; password: string },
  signal: AbortSignal,
) => Promise<HisRawResponse>;
