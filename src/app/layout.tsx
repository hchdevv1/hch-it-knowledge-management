import type { ReactNode } from "react";

export const metadata = {
  title: "HCH IT Knowledge Management",
};

// Layout = กรอบที่ทุกหน้าใช้ร่วมกัน ต้องมี <html> และ <body> เพียงที่นี่ที่เดียว
// {children} คือที่ที่ Next.js ใส่เนื้อหาของแต่ละหน้า (page.tsx)
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
