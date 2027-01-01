import type { HisLoginResult, HisRawResponse } from "./types";

// แปลคำตอบดิบจาก HIS เป็นผล login ตามสัญญา CT-HIS
// เป็นฟังก์ชันล้วน (ไม่เรียกเครือข่าย) จึง test กฎการแปลผลได้ครบทุกกรณีโดยไม่ต้องรอให้ HIS ตอบแบบนั้นจริง

function readText(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  return typeof value === "string" ? value : "";
}

export function interpretHisResponse(
  sentUsercode: string,
  response: HisRawResponse,
): HisLoginResult {
  // 401 = รหัสผิด
  if (response.status === 401) {
    return { ok: false, reason: "REJECTED" };
  }
  // 5xx = HIS มีปัญหา
  if (response.status >= 500) {
    return { ok: false, reason: "UNAVAILABLE" };
  }
  if (response.status !== 200) {
    return { ok: false, reason: "BAD_RESPONSE" };
  }

  if (typeof response.body !== "object" || response.body === null) {
    return { ok: false, reason: "BAD_RESPONSE" };
  }
  const body = response.body as Record<string, unknown>;

  // authenticated ต้องเป็นสตริง "true" (รับ boolean true ด้วย) — ค่าอื่นทั้งหมดถือว่าไม่ผ่าน
  const authenticated =
    body.authenticated === "true" || body.authenticated === true;
  if (!authenticated) {
    return { ok: false, reason: "REJECTED" };
  }

  // HIS บอกว่าผ่าน แต่ต้องเป็นคนเดียวกับที่ส่งไปด้วย (BR-D1-02)
  const returnedUsercode = readText(body, "usercode");
  if (returnedUsercode !== sentUsercode) {
    return { ok: false, reason: "USERCODE_MISMATCH" };
  }

  return {
    ok: true,
    identity: {
      usercode: returnedUsercode,
      username: readText(body, "username"),
      rolecode: readText(body, "rolecode"),
      location: readText(body, "location"),
    },
  };
  // หมายเหตุ: field "message" ของ HIS ใช้ใน log เท่านั้น ห้าม parse (CT-HIS)
}
