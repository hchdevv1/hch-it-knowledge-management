import { getEnv } from "@/shared/config/env";
import { createHisClient, type HisClient } from "./his-client";
import { createHttpTransport } from "./http-transport";
import { mockTransport } from "./mock-transport";

export type { HisClient } from "./his-client";
export type { HisFailureReason, HisIdentity, HisLoginResult } from "./types";

// เลือก HIS จริงหรือจำลองตาม AUTH_MODE
export function getHisClient(): HisClient {
  const env = getEnv();

  if (env.AUTH_MODE === "mock") {
    // ตัวกันชั้นที่สอง (ชั้นแรกอยู่ใน env.ts): production ห้ามใช้ HIS จำลองเด็ดขาด
    if (env.NODE_ENV === "production") {
      throw new Error("AUTH_MODE=mock ใช้ใน production ไม่ได้");
    }
    return createHisClient(mockTransport, env.HIS_TIMEOUT_MS);
  }

  if (!env.HIS_LOGIN_URL) {
    throw new Error("HIS_LOGIN_URL: ไม่ได้ตั้งค่า");
  }
  return createHisClient(
    createHttpTransport(env.HIS_LOGIN_URL),
    env.HIS_TIMEOUT_MS,
  );
}
