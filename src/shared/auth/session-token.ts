import { createHmac, randomBytes } from "node:crypto";

// token ของ session (P0-10, BR-D1-09)
//
// - cookie เก็บ "token ตัวจริง" (สุ่ม 32 ไบต์ เดาไม่ได้)
// - ฐานข้อมูลเก็บแค่ "hash ของ token" — ถ้าฐานข้อมูลรั่ว ก็เอา hash ไปใช้แทน cookie ไม่ได้
// - hash ด้วย HMAC-SHA256 + pepper (SESSION_TOKEN_PEPPER ใน env ไม่อยู่ในฐานข้อมูล)
//   ต่อให้ได้ทั้งฐานข้อมูล ถ้าไม่มี pepper ก็ตรวจย้อนไม่ได้

// สร้าง token ใหม่ในรูปแบบ base64url (ใช้ในคุกกี้ได้ ไม่มีอักษรพิเศษ) ยาว 43 ตัวอักษร
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

// hash ของ token สำหรับเก็บ/ค้นในคอลัมน์ user_sessions.token_hash (bytea)
export function hashSessionToken(token: string, pepper: string): Buffer {
  return createHmac("sha256", pepper).update(token).digest();
}
