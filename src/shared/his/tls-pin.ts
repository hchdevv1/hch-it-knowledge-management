import { isIP } from "node:net";
import { connect as connectTls } from "node:tls";
import { Agent } from "undici";

// การตรึงใบรับรอง (certificate pinning) สำหรับ HIS — มาตรการชั่วคราว (P5-05)
//
// ปัญหา: ใบรับรอง https ของ HIS ส่งมาไม่ครบชุด และออกให้ชื่อโดเมน แต่เราเรียกด้วย IP
//        Node.js จึงปฏิเสธการเชื่อมต่อตามปกติ
// วิธีแก้ชั่วคราว: ไม่ตรวจผู้ออกใบรับรอง แต่ตรวจว่า "ลายนิ้วมือ" (SHA-256) ของใบรับรอง
//        ตรงกับค่าที่จดไว้ใน HIS_TLS_PIN_SHA256 เท่านั้น
//        ผู้ที่ปลอมเป็น HIS ส่งใบรับรองตัวนี้ไม่ได้ถ้าไม่มีกุญแจลับของ HIS จึงยังกันการดักรหัสผ่านได้
//
// ใช้กับการเรียก HIS เท่านั้น — ไม่กระทบการเชื่อมต่ออื่น (เช่น ฐานข้อมูล)
// ห้ามใช้ NODE_TLS_REJECT_UNAUTHORIZED=0 แทนวิธีนี้ เพราะจะปิดการตรวจทั้งระบบ

// ทำให้ลายนิ้วมือเทียบกันได้: ตัด ":" และเป็นตัวพิมพ์ใหญ่
export function normalizeFingerprint(fingerprint: string): string {
  return fingerprint.replaceAll(":", "").toUpperCase();
}

// สร้าง "ตัวจัดการการเชื่อมต่อ" ของ undici ที่ยอมเฉพาะใบรับรองที่ลายนิ้วมือตรง
export function createPinnedAgent(pinnedSha256: string): Agent {
  const expectedFingerprint = normalizeFingerprint(pinnedSha256);

  // SHA-256 = 32 ไบต์ = ฐานสิบหก 64 ตัว — ค่าว่างหรือผิดรูปแบบให้ล้มทันทีพร้อมข้อความชัด
  // (ถ้าปล่อยผ่าน จะได้ error "ใบรับรองไม่ตรง" ซึ่งชวนให้เข้าใจผิดว่าเป็นปัญหาที่ HIS)
  if (!/^[0-9A-F]{64}$/.test(expectedFingerprint)) {
    throw new Error("HIS TLS: ค่าลายนิ้วมือที่ตรึงไว้ต้องเป็น SHA-256 ฐานสิบหก 64 ตัว");
  }

  return new Agent({
    connect: (options, callback) => {
      const socket = connectTls({
        host: options.hostname,
        port: Number(options.port) || 443,
        // servername ใช้กับชื่อโดเมนเท่านั้น (ใส่ IP แล้ว Node จะเตือน)
        servername: isIP(options.hostname) ? undefined : options.hostname,
        // ไม่ตรวจผู้ออกใบรับรอง — ตรวจลายนิ้วมือแทนด้านล่าง ก่อนส่งข้อมูลใด ๆ
        rejectUnauthorized: false,
      });

      // แจ้งผลให้ undici ได้ครั้งเดียว (error อาจมาหลังเชื่อมต่อสำเร็จแล้ว)
      let finished = false;
      const finishOnce = (error: Error | null) => {
        if (finished) return;
        finished = true;
        if (error) {
          socket.destroy();
          callback(error, null);
        } else {
          callback(null, socket);
        }
      };

      socket.once("secureConnect", () => {
        const actualFingerprint = normalizeFingerprint(
          socket.getPeerCertificate().fingerprint256 ?? "",
        );
        if (actualFingerprint !== expectedFingerprint) {
          finishOnce(new Error("HIS TLS: ใบรับรองไม่ตรงกับที่ตรึงไว้"));
          return;
        }
        // ตรงกัน → ส่งการเชื่อมต่อให้ undici ใช้ส่งคำขอต่อ
        finishOnce(null);
      });

      socket.once("error", (error) => finishOnce(error));
    },
  });
}
