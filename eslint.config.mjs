// ตั้งค่า ESLint (flat config) — รัน `npm run lint`
// กฎที่ใช้: Next.js + TypeScript + กฎขอบเขตการ import ตาม Phase 0 02 §2
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import prettierConfig from "eslint-config-prettier/flat";
import boundaries from "eslint-plugin-boundaries";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,

  // ---------- กฎขอบเขตการ import ----------
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { boundaries },
    settings: {
      "import/resolver": { typescript: { project: "./tsconfig.json" } },

      // จัดกลุ่มโฟลเดอร์เป็น "ชนิด" (ลำดับสำคัญ: ชนิดเฉพาะต้องมาก่อนชนิดกว้าง)
      "boundaries/elements": [
        { type: "app", pattern: "src/app" },
        { type: "workers", pattern: "src/workers" },
        { type: "shared-db", pattern: "src/shared/db" },
        { type: "shared-ui", pattern: "src/shared/ui" },
        { type: "shared-lib", pattern: "src/shared/lib" },
        { type: "shared", pattern: "src/shared" },
        { type: "module", pattern: "src/modules/*", capture: ["name"] },
      ],

      // ไฟล์ index.ts ของแต่ละ module = ประตูหน้า (public API) ที่เดียวที่ module อื่นเข้าได้
      "boundaries/files": [
        { pattern: "src/modules/*/index.ts", category: "public-api" },
        // ข้อยกเว้นเดียวของ src/app → shared/db: GET /health ต้องตรวจการเชื่อมต่อฐานข้อมูล (Phase 4 07 §2)
        { pattern: "src/app/health/route.ts", category: "health-route" },
        // รายการ entity ของแต่ละ module — ให้ shared/db/entities.ts ลงทะเบียนกับ DataSource (P5-08)
        { pattern: "src/modules/*/entities/index.ts", category: "entity-list" },
        { pattern: "src/shared/db/entities.ts", category: "entity-registry" },
      ],
    },
    rules: {
      "boundaries/dependencies": [
        2,
        {
          default: "disallow",
          policies: [
            // src/app → ประตูหน้าของ module, shared/ui, shared/lib เท่านั้น
            {
              from: { element: { type: "app" } },
              allow: {
                to: {
                  element: { types: ["app", "shared-ui", "shared-lib"] },
                },
              },
            },
            {
              from: { element: { type: "app" } },
              allow: {
                to: {
                  element: { type: "module" },
                  file: { categories: "public-api" },
                },
              },
            },

            {
              from: {
                element: { type: "app" },
                file: { categories: "health-route" },
              },
              allow: { to: { element: { type: "shared-db" } } },
            },

            // src/workers → ประตูหน้าของ module และ shared ทั้งหมด
            {
              from: { element: { type: "workers" } },
              allow: {
                to: {
                  element: {
                    types: [
                      "workers",
                      "shared",
                      "shared-db",
                      "shared-ui",
                      "shared-lib",
                    ],
                  },
                },
              },
            },
            {
              from: { element: { type: "workers" } },
              allow: {
                to: {
                  element: { type: "module" },
                  file: { categories: "public-api" },
                },
              },
            },

            // src/shared → shared ด้วยกันเท่านั้น (ห้ามรู้จัก module หรือ app)
            {
              from: {
                element: {
                  types: ["shared", "shared-db", "shared-ui", "shared-lib"],
                },
              },
              allow: {
                to: {
                  element: {
                    types: ["shared", "shared-db", "shared-ui", "shared-lib"],
                  },
                },
              },
            },

            // ข้อยกเว้นเดียวของ shared → modules: shared/db/entities.ts อ่านรายการ entity ของแต่ละ module
            // (TypeORM ต้องรู้จัก entity ทุกตัวตอนเชื่อมต่อ — P5-08)
            {
              from: {
                element: { type: "shared-db" },
                file: { categories: "entity-registry" },
              },
              allow: {
                to: {
                  element: { type: "module" },
                  file: { categories: "entity-list" },
                },
              },
            },

            // src/modules/X → ไฟล์ใน X เอง, shared ทั้งหมด, ประตูหน้าของ module อื่น
            {
              from: { element: { type: "module" } },
              allow: {
                to: {
                  element: {
                    types: ["shared", "shared-db", "shared-ui", "shared-lib"],
                  },
                },
              },
            },
            {
              from: { element: { type: "module" } },
              allow: {
                to: {
                  element: {
                    type: "module",
                    captured: { name: "{{ from.element.captured.name }}" },
                  },
                },
              },
            },
            {
              from: { element: { type: "module" } },
              allow: {
                to: {
                  element: { type: "module" },
                  file: { categories: "public-api" },
                },
              },
            },
          ],
        },
      ],
    },
  },

  // ปิดกฎจัดรูปแบบของ ESLint ที่ชนกับ Prettier (ต้องอยู่ท้ายสุด)
  prettierConfig,

  globalIgnores([
    ".next/**",
    // โฟลเดอร์ build และผลลัพธ์ของ Playwright E2E (ไฟล์ที่เครื่องสร้าง ไม่ต้องตรวจ)
    ".next-e2e/**",
    "test-results/**",
    "playwright-report/**",
    "node_modules/**",
    "next-env.d.ts",
    "coverage/**",
  ]),
]);
