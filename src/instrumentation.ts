// ไฟล์พิเศษของ Next.js: register() ถูกเรียกครั้งเดียวตอนเซิร์ฟเวอร์เริ่ม
// และต้องทำเสร็จก่อนเซิร์ฟเวอร์รับ request แรก (ไม่ถูกเรียกตอน `next build`)
//
// ใช้ตรวจ env ทั้งหมดตั้งแต่ start (P5-06):
// ถ้าตั้งค่าผิด เซิร์ฟเวอร์ไม่ขึ้นเลย ดีกว่าขึ้นได้แล้วไปพังตอนผู้ใช้กด login
export async function register() {
  // โปรเจกต์นี้ใช้ Node.js runtime เท่านั้น (ห้าม Edge กับงานฐานข้อมูล)
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  // import ตอนใช้ (ไม่ใช่บนสุดของไฟล์) ตามที่ Next.js แนะนำ
  // เพื่อไม่ให้โค้ดฝั่ง Node ถูกรวมเข้าไปในส่วนของ Edge
  const { getEnv } = await import("@/shared/config/env");

  try {
    getEnv();
  } catch (error) {
    // ข้อความจาก getEnv มีแค่ชื่อตัวแปรกับเหตุผล ไม่มีค่าลับ จึงพิมพ์ได้
    console.error(error instanceof Error ? error.message : error);
    // ถ้าแค่ throw ต่อ Next.js จะพิมพ์ error แต่เซิร์ฟเวอร์ยังเปิดค้าง และตอบ 500 ทุก request
    // จึงออกจากโปรแกรมเลย ให้ตัวดูแลโปรเซส (เช่น systemd) เห็นว่าเริ่มไม่สำเร็จ
    process.exit(1);
  }
}
