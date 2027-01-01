import type { ReactNode } from "react";
import { cookies } from "next/headers";
import {
  fontVariableClassNames,
  parseTheme,
  THEME_COOKIE_NAME,
} from "@/shared/ui";
import "@/shared/ui/tokens.css";
import "@/shared/ui/base.css";

export const metadata = {
  title: "HCH IT Knowledge Management",
};

// Layout = กรอบที่ทุกหน้าใช้ร่วมกัน ต้องมี <html> และ <body> เพียงที่นี่ที่เดียว
// อ่านธีมจาก cookie บน server แล้วใส่ data-theme ตั้งแต่ HTML แรก จึงไม่กระพริบเปลี่ยนธีมหลังโหลด
export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();
  const theme = parseTheme(cookieStore.get(THEME_COOKIE_NAME)?.value);

  return (
    <html lang="th" data-theme={theme} className={fontVariableClassNames}>
      <body>{children}</body>
    </html>
  );
}
