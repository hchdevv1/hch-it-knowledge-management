import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

// ค่า production ที่ถูกต้องครบ — แต่ละ test เปลี่ยนทีละตัวเพื่อดูว่าถูกปฏิเสธหรือไม่
const validProductionEnv = {
  NODE_ENV: "production",
  APP_BASE_URL: "https://hchit-km.example",
  DATABASE_URL: "postgres://hchit_km_app:pw@db.example:5432/hchit_km",
  DATABASE_SSL: "require",
  AUTH_MODE: "his",
  HIS_LOGIN_URL: "https://his.example/login",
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
    ["AUTH_MODE", "mock", "production ห้ามตั้งเป็น mock"],
    ["HIS_LOGIN_URL", "http://his.example/login", "production ต้องเป็น https://"],
    ["DATABASE_SSL", "disable", "production ต้องเป็น require ขึ้นไป"],
    ["LOG_LEVEL", "debug", "production ห้ามใช้ debug"],
    ["FILE_STORAGE_ROOT", "files", "ต้องเป็น absolute path"],
    ["MAX_UPLOAD_MB", "25", "ค่าไม่ถูกต้อง"],
  ])("ปฏิเสธ %s=%s", (name, value, expectedText) => {
    const message = errorMessageOf({ ...validProductionEnv, [name]: value });
    expect(message).toContain(`${name}: `);
    expect(message).toContain(expectedText);
  });

  it("ต้องมี HIS_LOGIN_URL เมื่อ AUTH_MODE=his", () => {
    const message = errorMessageOf({
      ...validProductionEnv,
      HIS_LOGIN_URL: undefined,
    });
    expect(message).toContain("HIS_LOGIN_URL: ต้องระบุเมื่อ AUTH_MODE=his");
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
