// หน้าแรก (route "/") — Server Component โดยปริยาย: รันบน server เท่านั้น
// ตอนนี้เป็นหน้าเปล่า Module 0 จะเพิ่มหน้า health และตัวสลับธีมใน PR ถัดไป
export default function HomePage() {
  return (
    <main>
      <h1>HCH IT Knowledge Management</h1>
      <p>ระบบอยู่ระหว่างการตั้งโปรเจกต์ (Module 0)</p>
    </main>
  );
}
