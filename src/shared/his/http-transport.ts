import type { HisTransport } from "./types";

// ช่องทางจริง: POST ไปที่ HIS_LOGIN_URL
// รูปแบบ request เป็น JSON { usercode, userpassword } ตามชื่อ field ใน CT-HIS
// [รอยืนยัน — Q-07] รูปแบบการส่ง (JSON หรือ form) และพฤติกรรมจริงของ HIS ยังต้องยืนยันกับทีม HIS
export function createHttpTransport(url: string): HisTransport {
  return async ({ usercode, password }, signal) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usercode, userpassword: password }),
      signal,
    });

    // อ่านเนื้อหาเป็น JSON ถ้าอ่านไม่ได้ให้เป็น null (interpretHisResponse จะตอบ BAD_RESPONSE)
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    return { status: response.status, body };
  };
}
