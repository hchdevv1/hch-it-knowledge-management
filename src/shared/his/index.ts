import type { Dispatcher } from "undici";
import { getEnv } from "@/shared/config/env";
import { createHisClient, type HisClient } from "./his-client";
import { buildHisUrl } from "./his-url";
import { createHttpTransport } from "./http-transport";
import { createPinnedAgent } from "./tls-pin";

export type { HisClient } from "./his-client";
export type { HisFailureReason, HisIdentity, HisLoginResult } from "./types";

// ตัวจัดการการเชื่อมต่อของ HIS: ถ้าตั้ง HIS_TLS_PIN_SHA256 ใช้แบบตรึงใบรับรอง (P5-05)
// สร้างครั้งเดียวแล้วใช้ซ้ำ เพื่อให้ใช้การเชื่อมต่อร่วมกันได้
let hisDispatcher: Dispatcher | undefined;

function getHisDispatcher(): Dispatcher | undefined {
  const pinnedSha256 = getEnv().HIS_TLS_PIN_SHA256;
  if (pinnedSha256 === undefined) {
    return undefined; // ตรวจใบรับรองตามปกติของ Node.js
  }
  hisDispatcher ??= createPinnedAgent(pinnedSha256);
  return hisDispatcher;
}

// ตัวเรียก HIS Login API ของโรงพยาบาล — ใช้ของจริงทุกสภาพแวดล้อม (P0-20)
export function getHisClient(): HisClient {
  const env = getEnv();
  const loginUrl = buildHisUrl(env.HIS_BASE_URL, env.HIS_LOGIN_PATH);
  return createHisClient(
    createHttpTransport(loginUrl, getHisDispatcher()),
    env.HIS_TIMEOUT_MS,
  );
}
