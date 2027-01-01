import localFont from "next/font/local";

// ฟอนต์ทั้งหมดเก็บในโปรเจกต์ (P3-06) ไม่โหลดจากอินเทอร์เน็ต เพราะเครือข่ายอาจปิดการเชื่อมต่อภายนอก (P2-11)
// licence: SIL Open Font License 1.1 (ไฟล์ LICENSE-*.txt ในโฟลเดอร์ fonts/)
//
// แยกฟอนต์ละตินกับไทยเป็นคนละชื่อ แล้วเรียงต่อกันใน token (--font-body ฯลฯ)
// browser จะใช้ตัวแรกที่มีอักษรนั้น: อักษรอังกฤษได้ฟอนต์ละติน อักษรไทยได้ฟอนต์ไทย

const inter = localFont({
  src: "./fonts/inter-latin-wght.woff2",
  weight: "400 800",
  variable: "--font-inter",
  display: "swap",
});

const notoSansThai = localFont({
  src: "./fonts/noto-sans-thai-thai-wght.woff2",
  weight: "400 800",
  variable: "--font-noto-sans-thai",
  display: "swap",
});

const spaceGrotesk = localFont({
  src: "./fonts/space-grotesk-latin-wght.woff2",
  weight: "400 700",
  variable: "--font-space-grotesk",
  display: "swap",
});

// Kanit ไม่มีแบบ variable จึงใช้ไฟล์แยกตามน้ำหนัก (400, 500, 600, 700, 800)
const kanitLatin = localFont({
  src: [
    { path: "./fonts/kanit-latin-400.woff2", weight: "400" },
    { path: "./fonts/kanit-latin-500.woff2", weight: "500" },
    { path: "./fonts/kanit-latin-600.woff2", weight: "600" },
    { path: "./fonts/kanit-latin-700.woff2", weight: "700" },
    { path: "./fonts/kanit-latin-800.woff2", weight: "800" },
  ],
  variable: "--font-kanit-latin",
  display: "swap",
});

const kanitThai = localFont({
  src: [
    { path: "./fonts/kanit-thai-400.woff2", weight: "400" },
    { path: "./fonts/kanit-thai-500.woff2", weight: "500" },
    { path: "./fonts/kanit-thai-600.woff2", weight: "600" },
    { path: "./fonts/kanit-thai-700.woff2", weight: "700" },
    { path: "./fonts/kanit-thai-800.woff2", weight: "800" },
  ],
  variable: "--font-kanit-thai",
  display: "swap",
});

// ใส่ที่ <html> เพื่อประกาศ CSS variable ของฟอนต์ทุกตัว (tokens.css นำไปใช้ต่อ)
export const fontVariableClassNames = [
  inter.variable,
  notoSansThai.variable,
  spaceGrotesk.variable,
  kanitLatin.variable,
  kanitThai.variable,
].join(" ");
