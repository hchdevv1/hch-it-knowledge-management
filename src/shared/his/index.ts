import { getEnv } from "@/shared/config/env";
import { createHisClient, type HisClient } from "./his-client";
import { createHttpTransport } from "./http-transport";

export type { HisClient } from "./his-client";
export type { HisFailureReason, HisIdentity, HisLoginResult } from "./types";

// ตัวเรียก HIS Login API ของโรงพยาบาล — ใช้ของจริงทุกสภาพแวดล้อม (P0-20)
export function getHisClient(): HisClient {
  const env = getEnv();
  return createHisClient(
    createHttpTransport(env.HIS_LOGIN_URL),
    env.HIS_TIMEOUT_MS,
  );
}
