import type { HisRawResponse, HisTransport } from "./types";

// HIS จำลอง — ใช้บนเครื่องพัฒนาและใน test เท่านั้น (AUTH_MODE=mock)
// ตอบ "รูปแบบเดียวกับ HIS จริง" (สถานะ HTTP + JSON) แล้วผ่านตัวแปลผลตัวเดียวกับของจริง
//
// บัญชีจำลอง = ผู้ใช้ทดสอบใน Phase 1 06 (ไม่ใช่บุคคลจริง) รหัสผ่านเดียวกันทุกบัญชี
// rolecode เป็นค่าสมมติ [รอข้อมูล — Q-07 รายการ rolecode จริงจาก HIS]
export const MOCK_PASSWORD = "mock-password";

const MOCK_ACCOUNTS: Record<string, { username: string; rolecode: string }> = {
  "it-reader": { username: "IT Reader (ทดสอบ)", rolecode: "IT" },
  "it-editor": { username: "IT Editor (ทดสอบ)", rolecode: "IT" },
  "it-lead": { username: "IT Lead (ทดสอบ)", rolecode: "IT" },
  "km-admin": { username: "KM Admin (ทดสอบ)", rolecode: "IT" },
  "learn-admin": { username: "Learning Admin (ทดสอบ)", rolecode: "IT" },
  "comp-admin": { username: "Competency Admin (ทดสอบ)", rolecode: "IT" },
  "sys-admin": { username: "System Admin (ทดสอบ)", rolecode: "IT" },
  "nurse-learner": { username: "Nurse Learner (ทดสอบ)", rolecode: "NURSE" },
  "nurse-his": { username: "Nurse HIS (ทดสอบ)", rolecode: "NURSE" },
};

// usercode พิเศษสำหรับจำลองกรณีล้มเหลว (ใช้รหัสผ่าน MOCK_PASSWORD)
export const MOCK_SPECIAL_USERCODES = {
  timeout: "his-timeout", // HIS ไม่ตอบ → ต้องหมดเวลา
  mismatch: "his-mismatch", // HIS ตอบผ่าน แต่ usercode ไม่ตรง
  down: "his-down", // HIS ตอบ 503
} as const;

// รอจนกว่าจะถูกยกเลิก (ใช้จำลอง HIS ที่ไม่ตอบ)
function waitUntilAborted(signal: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    });
  });
}

function response(status: number, body: unknown): HisRawResponse {
  return { status, body };
}

export const mockTransport: HisTransport = async (
  { usercode, password },
  signal,
) => {
  if (usercode === MOCK_SPECIAL_USERCODES.timeout) {
    return waitUntilAborted(signal);
  }
  if (usercode === MOCK_SPECIAL_USERCODES.down) {
    return response(503, { message: "service unavailable" });
  }

  if (password !== MOCK_PASSWORD) {
    return response(401, { authenticated: "false", message: "invalid" });
  }

  if (usercode === MOCK_SPECIAL_USERCODES.mismatch) {
    return response(200, {
      authenticated: "true",
      usercode: "someone-else",
      username: "Someone Else",
      rolecode: "IT",
      location: "MOCK",
    });
  }

  const account = MOCK_ACCOUNTS[usercode];
  if (account === undefined) {
    return response(401, { authenticated: "false", message: "invalid" });
  }

  return response(200, {
    authenticated: "true",
    usercode,
    username: account.username,
    rolecode: account.rolecode,
    location: "MOCK",
    message: "ok",
  });
};
