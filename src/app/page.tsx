import { cookies } from "next/headers";
import { parseTheme, THEME_COOKIE_NAME, ThemeSwitcher } from "@/shared/ui";
import styles from "./page.module.css";

// หน้าแรก (route "/") — Server Component: รันบน server แล้วส่ง HTML ให้ browser
// Module 0 มีแค่ตัวสลับธีมและตัวอย่าง token; หน้าแรกจริงมาใน Module 1
export default async function HomePage() {
  const cookieStore = await cookies();
  const theme = parseTheme(cookieStore.get(THEME_COOKIE_NAME)?.value);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1>HCH IT Knowledge Management</h1>
        {/* ThemeSwitcher เป็น Client Component เพราะต้องตอบสนองการคลิก */}
        <ThemeSwitcher initialTheme={theme} />
      </header>

      <section className={styles.card}>
        <h2>ระบบอยู่ระหว่างการตั้งโปรเจกต์ (Module 0)</h2>
        <p>
          ตัวอย่างข้อความภาษาไทยที่มีสระและวรรณยุกต์: ผู้ใช้ค้นหาความรู้ เรื่องเครื่องพิมพ์
          และเรียนรู้จากบทความที่ผ่านการอนุมัติแล้ว
        </p>
        <p className={styles.muted}>
          English sample text · 0123456789 · ธีมปัจจุบัน: {theme}
        </p>
        <button type="button" className={styles.button}>
          ปุ่มหลัก
        </button>
      </section>
    </main>
  );
}
