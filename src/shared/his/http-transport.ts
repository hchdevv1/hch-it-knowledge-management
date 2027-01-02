import { fetch, type Dispatcher } from "undici";
import type { HisTransport } from "./types";

// ช่องทางจริง: POST ไปที่ URL ของ Login API (HIS_BASE_URL + HIS_LOGIN_PATH)
// รูปแบบ request เป็น JSON { usercode, userpassword } ตามชื่อ field ใน CT-HIS
// [รอยืนยัน — Q-07] รูปแบบการส่ง (JSON หรือ form) และพฤติกรรมจริงของ HIS ยังต้องยืนยันกับทีม HIS
// dispatcher (ไม่บังคับ) = ตัวจัดการการเชื่อมต่อของ undici เช่น แบบตรึงใบรับรอง (tls-pin.ts)
export function createHttpTransport(
  url: string,
  dispatcher?: Dispatcher,
): HisTransport {
  return async ({ usercode, password }, signal) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usercode, userpassword: password }),
      signal,
      dispatcher,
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
