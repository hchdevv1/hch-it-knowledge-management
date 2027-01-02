import { createServer, type AddressInfo, type Socket } from "node:net";
import { describe, expect, it } from "vitest";
import { createHisClient } from "@/shared/his/his-client";
import { buildHisUrl } from "@/shared/his/his-url";
import { createHttpTransport } from "@/shared/his/http-transport";
import { createPinnedAgent } from "@/shared/his/tls-pin";

// ทดสอบกับ HIS Login API จริงของโรงพยาบาล (P0-20: ไม่มี HIS จำลอง)
// ต้องตั้งใน .env.local: HIS_BASE_URL, HIS_LOGIN_PATH, HIS_TEST_USERCODE, HIS_TEST_PASSWORD (บัญชีทดสอบจากทีม HIS)
// และ HIS_TLS_PIN_SHA256 ถ้าใบรับรอง HIS ยังไม่ครบชุด (P5-05)
// ต้องอยู่ในเครือข่ายที่เรียก HIS ได้
//
// ไม่ทดสอบ "รหัสผิด" กับบัญชีทดสอบ เพื่อไม่ให้ HIS ล็อกบัญชีเมื่อรัน test บ่อย
// ใช้ usercode ที่ไม่มีอยู่จริงแทน

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name}: ไม่ได้ตั้งค่าใน .env.local (จำเป็นสำหรับ test HIS จริง)`);
  }
  return value;
}

const TIMEOUT_MS = 8000;

// สร้าง transport ไป Login API จริงแบบเดียวกับแอป (src/shared/his/index.ts)
function realLoginTransport(pinnedSha256 = process.env.HIS_TLS_PIN_SHA256) {
  const loginUrl = buildHisUrl(
    requireEnv("HIS_BASE_URL"),
    requireEnv("HIS_LOGIN_PATH"),
  );
  const dispatcher = pinnedSha256 ? createPinnedAgent(pinnedSha256) : undefined;
  return createHttpTransport(loginUrl, dispatcher);
}

describe("HIS Login API จริง", () => {
  it("บัญชีทดสอบ login ผ่าน และ usercode ตรงกับที่ส่งไป", async () => {
    const client = createHisClient(realLoginTransport(), TIMEOUT_MS);
    const usercode = requireEnv("HIS_TEST_USERCODE");
    const result = await client.login(
      usercode,
      requireEnv("HIS_TEST_PASSWORD"),
    );

    // ไม่พิมพ์ผลทั้งก้อน (มีชื่อและ location) — ตรวจเฉพาะที่จำเป็น
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.identity.usercode).toBe(usercode);
      expect(result.identity.rolecode).not.toBe("");
    }
  }, 15000);

  it("usercode ที่ไม่มีอยู่ → ไม่ผ่าน (REJECTED)", async () => {
    const client = createHisClient(realLoginTransport(), TIMEOUT_MS);
    const result = await client.login(
      "hchitkm-no-such-user-000",
      "not-a-password",
    );
    expect(result).toEqual({ ok: false, reason: "REJECTED" });
  }, 15000);

  it("เชื่อมต่อไม่ได้ → UNAVAILABLE", async () => {
    // พอร์ต 1 บน localhost ไม่มีบริการ → ถูกปฏิเสธทันที
    const client = createHisClient(
      createHttpTransport("http://127.0.0.1:1/"),
      TIMEOUT_MS,
    );
    expect(await client.login("anyone", "x")).toEqual({
      ok: false,
      reason: "UNAVAILABLE",
    });
  });

  it.runIf(process.env.HIS_TLS_PIN_SHA256)(
    "ใบรับรองไม่ตรงกับที่ตรึงไว้ → ไม่เชื่อมต่อ (UNAVAILABLE)",
    async () => {
      // ลายนิ้วมือปลอม: ระบบต้องตัดการเชื่อมต่อก่อนส่งข้อมูลใด ๆ
      // ใช้ usercode ที่ไม่มีอยู่จริง เผื่อกรณีที่การตรวจทำงานผิด ก็ไม่มีรหัสผ่านจริงหลุดไป
      const wrongPin = "00".repeat(32);
      const client = createHisClient(realLoginTransport(wrongPin), TIMEOUT_MS);
      expect(await client.login("hchitkm-no-such-user-000", "x")).toEqual({
        ok: false,
        reason: "UNAVAILABLE",
      });
    },
    15000,
  );

  it("ปลายทางไม่ตอบภายในเวลา → TIMEOUT", async () => {
    // เปิดเซิร์ฟเวอร์ TCP บนเครื่องที่ "รับสายแต่ไม่พูด" (ไม่ตอบอะไรเลย)
    // ไม่ใช่ HIS จำลอง: ไม่ส่งคำตอบแบบ HIS — ทดสอบแค่ว่า client ตัดสายเมื่อครบเวลา
    const openSockets = new Set<Socket>();
    const silentServer = createServer((socket) => openSockets.add(socket));
    await new Promise<void>((resolve) =>
      silentServer.listen(0, "127.0.0.1", resolve),
    );
    const { port } = silentServer.address() as AddressInfo;

    try {
      const client = createHisClient(
        createHttpTransport(`http://127.0.0.1:${port}/`),
        300,
      );
      expect(await client.login("anyone", "x")).toEqual({
        ok: false,
        reason: "TIMEOUT",
      });
    } finally {
      // ปิดทุกการเชื่อมต่อก่อนปิดเซิร์ฟเวอร์ ไม่ให้ค้างหลังทดสอบ
      openSockets.forEach((socket) => socket.destroy());
      await new Promise((resolve) => silentServer.close(resolve));
    }
  });
});
