import { interpretHisResponse } from "./interpret-response";
import type { HisLoginResult, HisTransport } from "./types";

// ตัวเรียก HIS: ส่งคำขอผ่าน transport (ของจริงหรือจำลอง) พร้อมจำกัดเวลา แล้วแปลผล
// ทุกความผิดพลาดกลายเป็น { ok: false, reason } — ไม่ throw ให้ผู้เรียก
// ห้าม log หรือเก็บรหัสผ่าน (BR-D1-03)

export type HisClient = {
  login(usercode: string, password: string): Promise<HisLoginResult>;
};

export function createHisClient(
  transport: HisTransport,
  timeoutMs: number,
): HisClient {
  return {
    async login(usercode, password) {
      // AbortSignal.timeout = สัญญาณที่ "ยกเลิก" อัตโนมัติเมื่อครบเวลา
      const signal = AbortSignal.timeout(timeoutMs);
      try {
        const response = await transport({ usercode, password }, signal);
        return interpretHisResponse(usercode, response);
      } catch {
        // ถ้าหมดเวลา signal จะถูกยกเลิก; นอกนั้นคือเชื่อมต่อไม่ได้
        if (signal.aborted) {
          return { ok: false, reason: "TIMEOUT" };
        }
        return { ok: false, reason: "UNAVAILABLE" };
      }
    },
  };
}
