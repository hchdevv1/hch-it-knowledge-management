// เวลา: เก็บเป็น UTC เสมอ แสดงเป็นเวลาไทย (BR-G-04)
// รูปแบบแสดงผล: 30/12/2026, 13:23 (ค.ศ., 24 ชั่วโมง) ตาม Phase 3 07 §5
// ถ้าต้องการเปลี่ยนเป็น พ.ศ. ให้แก้ที่ไฟล์นี้ที่เดียว

const DEFAULT_DISPLAY_TIMEZONE = "Asia/Bangkok";

// "en-GB" ให้ลำดับ วัน/เดือน/ปี และใช้ปี ค.ศ.
function createFormatter(
  options: Intl.DateTimeFormatOptions,
  timeZone: string,
): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hourCycle: "h23",
    ...options,
  });
}

// ตัวอย่าง: 2026-12-30T06:23:00Z → "30/12/2026, 13:23"
export function formatDateTime(
  date: Date,
  timeZone: string = DEFAULT_DISPLAY_TIMEZONE,
): string {
  return createFormatter(
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    },
    timeZone,
  ).format(date);
}

// ตัวอย่าง: 2026-12-30T06:23:00Z → "30/12/2026"
export function formatDate(
  date: Date,
  timeZone: string = DEFAULT_DISPLAY_TIMEZONE,
): string {
  return createFormatter(
    { day: "2-digit", month: "2-digit", year: "numeric" },
    timeZone,
  ).format(date);
}
