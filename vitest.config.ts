import { defineConfig } from "vitest/config";

// ฐานข้อมูลที่ test ใช้: hchit_km_test บนเครื่องตัวเอง (สร้างใหม่ทุกครั้งที่รัน npm run check)
// ห้ามชี้ไปที่ DB Server หรือ database hchit_km
const TEST_DATABASE = "postgres://hchit_km_app@localhost:5432/hchit_km_test";

export default defineConfig({
  resolve: {
    // ให้ import "@/shared/..." ใช้ได้ใน test เหมือนในแอป (อ่านจาก tsconfig.json)
    tsconfigPaths: true,
  },
  test: {
    include: ["src/**/*.test.ts", "tests/db/**/*.test.ts"],
    // test ฐานข้อมูลใช้ database เดียวกัน จึงรันทีละไฟล์ เพื่อไม่ให้ชนกัน
    fileParallelism: false,
    // ค่า env สำหรับ test เท่านั้น (ไม่มีค่าลับจริง)
    env: {
      NODE_ENV: "test",
      APP_BASE_URL: "http://localhost:3000",
      DATABASE_URL: TEST_DATABASE,
      DATABASE_SSL: "disable",
      AUTH_MODE: "mock",
      SESSION_COOKIE_NAME: "hchit_km_session",
      SESSION_TOKEN_PEPPER: "test-only-pepper-not-a-secret-000000",
      FILE_STORAGE_ROOT: "/tmp/hchit-km-test-files",
    },
  },
});
