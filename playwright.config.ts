import { defineConfig, devices } from "@playwright/test";

// E2E: เปิด browser จริง (Chromium) กดใช้งานหน้าเว็บเหมือนผู้ใช้
// แอปรันด้วย next dev ที่พอร์ต 3100 และใช้ฐานข้อมูล hchit_km_test (npm run check สร้างให้)
const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // ขนาดจอต่ำสุดที่ระบบรองรับคือ 768 px (P1-13); ใช้จอคอมพิวเตอร์เป็นหลัก
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/health`,
    timeout: 120_000,
    reuseExistingServer: false,
    env: {
      // ค่าในนี้ทับ .env.local: E2E ต้องใช้ฐานข้อมูลทดสอบเท่านั้น
      DATABASE_URL: "postgres://hchit_km_app@localhost:5432/hchit_km_test",
      NEXT_DIST_DIR: ".next-e2e",
    },
  },
});
