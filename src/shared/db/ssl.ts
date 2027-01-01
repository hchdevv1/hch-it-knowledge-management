// แปลงค่า DATABASE_SSL (disable / require / verify-full) เป็นรูปแบบที่ไลบรารี pg เข้าใจ
// - disable:     ไม่เข้ารหัส (ใช้ได้เฉพาะเครื่องพัฒนา — env.ts ห้ามใช้ใน production)
// - require:     เข้ารหัส แต่ไม่ตรวจใบรับรองของ server
// - verify-full: เข้ารหัส และตรวจใบรับรองของ server ด้วย (ปลอดภัยที่สุด)
export type DatabaseSslMode = "disable" | "require" | "verify-full";

export function toPgSslOption(
  mode: DatabaseSslMode,
): false | { rejectUnauthorized: boolean } {
  if (mode === "disable") {
    return false;
  }
  if (mode === "require") {
    return { rejectUnauthorized: false };
  }
  return { rejectUnauthorized: true };
}
