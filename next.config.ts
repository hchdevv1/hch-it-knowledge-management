import type { NextConfig } from "next";

// ตั้งค่า Next.js — เพิ่มทีละข้อเมื่อมีเหตุผล
const nextConfig: NextConfig = {
  // E2E ใช้โฟลเดอร์ build แยก (.next-e2e) เพื่อให้รันคู่กับ `npm run dev` ที่เปิดค้างไว้ได้
  // (Next.js ยอมให้มี dev server ได้ตัวเดียวต่อโฟลเดอร์ build)
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
};

export default nextConfig;
