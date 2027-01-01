#!/usr/bin/env bash
# สร้างฐานข้อมูลสำหรับพัฒนาบนเครื่องตัวเอง (PostgreSQL 17 ที่ localhost)
# ใช้ bootstrap.sql ตัวเดียวกับ production แต่เปลี่ยนชื่อ database เป็นชื่อที่ส่งเข้ามา
#
# วิธีใช้:   bash scripts/db/setup-local.sh hchit_km_dev
# ห้ามใช้:   กับ DB Server จริง หรือชื่อ hchit_km (สคริปต์จะปฏิเสธ)
set -euo pipefail

DATABASE_NAME="${1:-}"
PGHOST_LOCAL="localhost"
PGPORT_LOCAL="${PGPORT:-5432}"

# ---- กันใช้ผิดที่ ----
if [[ -z "$DATABASE_NAME" ]]; then
  echo "ต้องระบุชื่อ database เช่น: bash scripts/db/setup-local.sh hchit_km_dev" >&2
  exit 1
fi
if [[ "$DATABASE_NAME" == "hchit_km" ]]; then
  echo "ห้ามใช้ชื่อ hchit_km (เป็นชื่อของ production)" >&2
  exit 1
fi
if [[ ! "$DATABASE_NAME" =~ ^hchit_km_(dev|test)[a-z0-9_]*$ ]]; then
  echo "ชื่อ database ต้องขึ้นต้นด้วย hchit_km_dev หรือ hchit_km_test" >&2
  exit 1
fi

run_psql() {
  psql -h "$PGHOST_LOCAL" -p "$PGPORT_LOCAL" -v ON_ERROR_STOP=1 "$@"
}

# ---- 1) สร้าง role ถ้ายังไม่มี (role ใช้ร่วมกันทั้งเครื่อง จึงสร้างครั้งเดียว) ----
ROLE_COUNT=$(run_psql -d postgres -Atc \
  "SELECT count(*) FROM pg_roles WHERE rolname IN ('hchit_km_owner','hchit_km_app','hchit_km_readonly')")

# ---- 2) เตรียม bootstrap ฉบับเปลี่ยนชื่อ database ----
# เปลี่ยนเฉพาะชื่อ database (หลังคำว่า DATABASE และ \connect) ไม่แตะชื่อ schema hchit_km
TEMP_BOOTSTRAP=$(mktemp)
trap 'rm -f "$TEMP_BOOTSTRAP"' EXIT
sed -E \
  -e "s/(DATABASE) hchit_km( |;|$)/\1 ${DATABASE_NAME}\2/g" \
  -e "s/^\\\\connect hchit_km$/\\\\connect ${DATABASE_NAME}/" \
  scripts/db/bootstrap.sql > "$TEMP_BOOTSTRAP"

if [[ "$ROLE_COUNT" == "3" ]]; then
  echo "role hchit_km_* มีอยู่แล้ว — ข้ามขั้นสร้าง role"
  sed -i '' -E '/^CREATE ROLE hchit_km_/d' "$TEMP_BOOTSTRAP"
elif [[ "$ROLE_COUNT" != "0" ]]; then
  echo "พบ role hchit_km_* ไม่ครบ 3 ตัว ($ROLE_COUNT) — ตรวจด้วยมือก่อน" >&2
  exit 1
fi

# ---- 3) รัน ----
# macOS ใช้ locale en_US.UTF-8 (ตัดคำไทยให้ pg_trgm ได้); การเรียงไทยใช้ ICU th-TH เสมอ
run_psql -d postgres -v libc_locale="en_US.UTF-8" -f "$TEMP_BOOTSTRAP"

echo "สร้าง database ${DATABASE_NAME} เรียบร้อย — ขั้นต่อไป: npm run db:migrate"
