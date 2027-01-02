import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

// ค่า production ที่ถูกต้องครบ — แต่ละ test เปลี่ยนทีละตัวเพื่อดูว่าถูกปฏิเสธหรือไม่
const validProductionEnv = {
  NODE_ENV: "production",
  APP_BASE_URL: "https://hchit-km.example",
  DATABASE_URL: "postgres://hchit_km_app:pw@db.example:5432/hchit_km",
  DATABASE_SSL: "require",
  HIS_BASE_URL: "https://his.example/app",
  HIS_LOGIN_PATH: "loginKM",
  HIS_USER_INFO_PATH: "userInfoKM",
  SESSION_COOKIE_NAME: "hchit_km_session",
  SESSION_TOKEN_PEPPER: "x".repeat(40),
  FILE_STORAGE_ROOT: "/var/lib/hchit-km/files",
};

// ตัวช่วย: ดึงข้อความ error ออกมา (หรือ "" ถ้าไม่ error)
function errorMessageOf(source: Record<string, string | undefined>): string {
  try {
    parseEnv(source);
    return "";
  } catch (error) {
    return (error as Error).message;
  }
}

describe("parseEnv", () => {
  it("รับค่า production ที่ถูกต้อง และเติมค่าเริ่มต้นให้", () => {
    const env = parseEnv(validProductionEnv);
    expect(env.PORT).toBe(3000);
    expect(env.MAX_UPLOAD_MB).toBe(20);
    expect(env.DISPLAY_TIMEZONE).toBe("Asia/Bangkok");
  });

  it("ถือว่าค่าว่างคือไม่ได้ตั้งค่า", () => {
    const message = errorMessageOf({ ...validProductionEnv, DATABASE_URL: "" });
    expect(message).toContain("DATABASE_URL: ไม่ได้ตั้งค่า");
  });

  it.each([
    ["HIS_BASE_URL", "http://his.example/app", "production ต้องเป็น https://"],
    ["HIS_LOGIN_PATH", "a/b", "ค่าไม่ถูกต้อง"],
    ["HIS_TLS_PIN_SHA256", "not-a-fingerprint", "ค่าไม่ถูกต้อง"],
    ["DATABASE_SSL", "disable", "production ต้องเป็น require ขึ้นไป"],
    ["LOG_LEVEL", "debug", "production ห้ามใช้ debug"],
    ["FILE_STORAGE_ROOT", "files", "ต้องเป็น absolute path"],
    ["MAX_UPLOAD_MB", "25", "ค่าไม่ถูกต้อง"],
  ])("ปฏิเสธ %s=%s", (name, value, expectedText) => {
    const message = errorMessageOf({ ...validProductionEnv, [name]: value });
    expect(message).toContain(`${name}: `);
    expect(message).toContain(expectedText);
  });

  it("ต้องมี HIS_BASE_URL เสมอ (ใช้ HIS จริงทุกที่)", () => {
    const message = errorMessageOf({
      ...validProductionEnv,
      HIS_BASE_URL: undefined,
    });
    expect(message).toContain("HIS_BASE_URL: ไม่ได้ตั้งค่า");
  });

  it("รับลายนิ้วมือใบรับรองทั้งแบบมี : และไม่มี :", () => {
    const withColons = Array(32).fill("AB").join(":");
    const withoutColons = "ab".repeat(32);
    expect(
      errorMessageOf({ ...validProductionEnv, HIS_TLS_PIN_SHA256: withColons }),
    ).toBe("");
    expect(
      errorMessageOf({
        ...validProductionEnv,
        HIS_TLS_PIN_SHA256: withoutColons,
      }),
    ).toBe("");
  });

  it("ตรึงใบรับรองได้เฉพาะเมื่อ HIS เป็น https", () => {
    const message = errorMessageOf({
      ...validProductionEnv,
      NODE_ENV: "development",
      DATABASE_SSL: "disable",
      HIS_BASE_URL: "http://his.example/app",
      HIS_TLS_PIN_SHA256: "ab".repeat(32),
    });
    expect(message).toContain(
      "HIS_TLS_PIN_SHA256: ใช้ได้เฉพาะเมื่อ HIS_BASE_URL เป็น https://",
    );
  });

  it("ข้อความ error ไม่มีค่าลับ (บอกแค่ชื่อตัวแปร)", () => {
    const secretPepper = "short-secret-123";
    const secretPassword = "SuperSecretPw";
    const message = errorMessageOf({
      ...validProductionEnv,
      SESSION_TOKEN_PEPPER: secretPepper,
      DATABASE_URL: `mysql://user:${secretPassword}@host/db`,
    });
    expect(message).toContain("SESSION_TOKEN_PEPPER");
    expect(message).toContain("DATABASE_URL");
    expect(message).not.toContain(secretPepper);
    expect(message).not.toContain(secretPassword);
  });
});
