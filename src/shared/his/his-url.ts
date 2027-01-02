// ประกอบ URL ของ HIS จาก 3 ส่วน (P5-04):
//   HIS_BASE_URL  +  "/" + ชื่อ path ของ API  +  "/" + ส่วนเพิ่ม (เช่น usercode)
//
// ตัวอย่าง:
//   buildHisUrl("https://his.example/app", "userInfoKM", "0000001")
//   → "https://his.example/app/userInfoKM/0000001"
//
// ทุกส่วนผ่าน encodeURIComponent เพื่อไม่ให้ค่าที่มี / ? # หรือช่องว่าง
// ไปเปลี่ยนความหมายของ URL (เช่น usercode "a/../b")
export function buildHisUrl(
  baseUrl: string,
  apiPath: string,
  ...extraSegments: string[]
): string {
  const baseWithoutTrailingSlash = baseUrl.replace(/\/+$/, "");
  const encodedParts = [apiPath, ...extraSegments].map((part) =>
    encodeURIComponent(part),
  );
  return `${baseWithoutTrailingSlash}/${encodedParts.join("/")}`;
}
