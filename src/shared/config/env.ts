import { z } from "zod";

// ไฟล์นี้อ่านตัวแปร environment ทั้งหมดของระบบ และตรวจด้วย Zod
// กติกา (Phase 0 04 §3): ค่าไหนขาดหรือผิดรูปแบบ แอปต้องไม่ start
// และข้อความ error ต้องบอก "ชื่อตัวแปร" เท่านั้น ห้ามแสดง "ค่า" (อาจเป็นรหัสผ่าน)

// ---------- ตัวช่วยเล็ก ๆ ----------

// ค่า DATABASE_URL ต้องขึ้นต้นด้วย postgres:// หรือ postgresql://
const postgresUrl = z
  .string()
  .refine(
    (value) =>
      value.startsWith("postgres://") || value.startsWith("postgresql://"),
    { message: "ต้องขึ้นต้นด้วย postgres:// หรือ postgresql://" },
  );

// ---------- รายการตัวแปรทั้งหมด ----------

const baseEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
  APP_BASE_URL: z.url(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  DATABASE_URL: postgresUrl,
  // ใช้เฉพาะตอนรัน migration (ไฟล์ env แยกบน server) จึงไม่บังคับ
  DATABASE_MIGRATION_URL: postgresUrl.optional(),
  DATABASE_SSL: z.enum(["disable", "require", "verify-full"]),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),

  AUTH_MODE: z.enum(["his", "mock"]),
  HIS_LOGIN_URL: z.url().optional(),
  HIS_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(8000),

  SESSION_COOKIE_NAME: z.string().min(1),
  // pepper = ค่าลับสำหรับ HMAC token ก่อนเก็บใน DB ต้องยาวพอที่เดาไม่ได้
  SESSION_TOKEN_PEPPER: z.string().min(32),
  SESSION_ABSOLUTE_HOURS: z.coerce.number().int().min(1).max(72).default(8),
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(1).max(1440).default(60),

  FILE_STORAGE_ROOT: z.string().refine((value) => value.startsWith("/"), {
    message: "ต้องเป็น absolute path (ขึ้นต้นด้วย /)",
  }),
  // ต้องน้อยกว่าขีดจำกัดของ Nginx (25m)
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(24).default(20),

  DISPLAY_TIMEZONE: z.string().min(1).default("Asia/Bangkok"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

// ---------- กฎที่ต้องดูหลายตัวแปรพร้อมกัน ----------

const envSchema = baseEnvSchema.superRefine((env, context) => {
  const addProblem = (variableName: string, message: string) => {
    context.addIssue({ code: "custom", path: [variableName], message });
  };

  const isProduction = env.NODE_ENV === "production";

  // production ห้ามใช้ HIS จำลอง (ไม่งั้นใครก็ login ได้)
  if (isProduction && env.AUTH_MODE === "mock") {
    addProblem("AUTH_MODE", "production ห้ามตั้งเป็น mock");
  }

  // ใช้ HIS จริงต้องมี URL
  if (env.AUTH_MODE === "his" && !env.HIS_LOGIN_URL) {
    addProblem("HIS_LOGIN_URL", "ต้องระบุเมื่อ AUTH_MODE=his");
  }

  // production ต้องเรียก HIS ผ่าน https เพราะรหัสผ่านผู้ใช้วิ่งผ่านเส้นทางนี้
  if (
    isProduction &&
    env.HIS_LOGIN_URL &&
    !env.HIS_LOGIN_URL.startsWith("https://")
  ) {
    addProblem("HIS_LOGIN_URL", "production ต้องเป็น https://");
  }

  // production ต้องเข้ารหัสการเชื่อมต่อฐานข้อมูล
  if (isProduction && env.DATABASE_SSL === "disable") {
    addProblem("DATABASE_SSL", "production ต้องเป็น require ขึ้นไป");
  }

  // debug log อาจมีข้อมูลละเอียดอ่อน
  if (isProduction && env.LOG_LEVEL === "debug") {
    addProblem("LOG_LEVEL", "production ห้ามใช้ debug");
  }
});

export type Env = z.infer<typeof envSchema>;

// ---------- ฟังก์ชันที่ใช้จริง ----------

// ข้อความ error ที่ปลอดภัย: มีแค่ "ชื่อตัวแปร" กับเหตุผลที่เราเขียนเอง ไม่มีค่าของตัวแปร
// (ไม่ใช้ issue.message ของ Zod โดยตรง เพราะบางข้อความอาจพิมพ์ค่าที่ได้รับกลับมา)
function describeProblem(issue: z.core.$ZodIssue): string {
  const variableName = String(issue.path[0] ?? "(ไม่ทราบ)");

  if (issue.code === "custom") {
    return `${variableName}: ${issue.message}`;
  }
  if (issue.code === "invalid_type" && issue.input === undefined) {
    return `${variableName}: ไม่ได้ตั้งค่า`;
  }
  return `${variableName}: ค่าไม่ถูกต้อง`;
}

// ตรวจค่าจาก object ที่ส่งเข้ามา (ใช้ใน test ได้โดยไม่ต้องแตะ process.env จริง)
export function parseEnv(source: Record<string, string | undefined>): Env {
  // ตัวแปรที่เขียนไว้แต่เว้นว่าง (เช่น HIS_LOGIN_URL=) ให้ถือว่าไม่ได้ตั้งค่า
  const cleanedSource: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(source)) {
    cleanedSource[name] = value === "" ? undefined : value;
  }

  const result = envSchema.safeParse(cleanedSource);
  if (result.success) {
    return result.data;
  }

  const problems = result.error.issues.map(describeProblem);
  throw new Error(`ตั้งค่า environment ไม่ถูกต้อง:\n- ${problems.join("\n- ")}`);
}

// อ่านจาก process.env ครั้งแรกที่เรียก แล้วจำผลไว้
// (ไม่ตรวจตอน import เพื่อไม่ให้ `next build` ล้มเมื่อเครื่อง build ไม่มี env ของ production)
let cachedEnv: Env | undefined;

export function getEnv(): Env {
  if (cachedEnv === undefined) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}
