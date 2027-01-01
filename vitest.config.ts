import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

// อ่าน .env.local (ถ้ามี) เพื่อให้ test ได้ค่า HIS_LOGIN_URL และบัญชีทดสอบ HIS
// ค่าฐานข้อมูลด้านล่างจะทับค่าใน .env.local เสมอ (test ใช้ hchit_km_test เท่านั้น)
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

// ฐานข้อมูลที่ test ใช้: hchit_km_test บนเครื่องตัวเอง (สร้างใหม่ทุกครั้งที่รัน npm run check)
// ห้ามชี้ไปที่ DB Server หรือ database hchit_km
const TEST_DATABASE = "postgres://hchit_km_app@localhost:5432/hchit_km_test";

export default defineConfig({
  resolve: {
    // ให้ import "@/shared/..." ใช้ได้ใน test เหมือนในแอป (อ่านจาก tsconfig.json)
    tsconfigPaths: true,
  },
  test: {
    include: [
      "src/**/*.test.ts",
      "tests/db/**/*.test.ts",
      "tests/his/**/*.test.ts",
    ],
    // test ฐานข้อมูลใช้ database เดียวกัน จึงรันทีละไฟล์ เพื่อไม่ให้ชนกัน
    fileParallelism: false,
    // ค่า env สำหรับ test (ไม่มีค่าลับจริง) — HIS_* มาจาก .env.local
    env: {
      NODE_ENV: "test",
      APP_BASE_URL: "http://localhost:3000",
      DATABASE_URL: TEST_DATABASE,
      DATABASE_SSL: "disable",
      SESSION_COOKIE_NAME: "hchit_km_session",
      SESSION_TOKEN_PEPPER: "test-only-pepper-not-a-secret-000000",
      FILE_STORAGE_ROOT: "/tmp/hchit-km-test-files",
    },
  },
});
