// กันข้อมูลลับหลุดเข้า audit (BR-D1-03: ห้ามเก็บรหัสผ่านหรือ token ใน audit)
//
// ตรวจ "ชื่อ key" ทุกชั้นของ object ถ้าชื่อดูเหมือนข้อมูลลับ ให้ throw ทันที
// เลือก throw แทนการลบ key ทิ้งเงียบ ๆ เพราะถ้ามีคนส่งรหัสผ่านมา แปลว่าโค้ดตรงนั้นผิด ควรรู้ตั้งแต่ตอน test

const SECRET_KEY_PATTERN = /password|passwd|token|secret|pepper|cookie/i;

export function assertNoSecrets(value: unknown, path = "values"): void {
  if (value === null || typeof value !== "object") {
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (SECRET_KEY_PATTERN.test(key)) {
      throw new Error(`audit: ห้ามบันทึกข้อมูลลับ (${path}.${key})`);
    }
    assertNoSecrets(child, `${path}.${key}`);
  }
}
