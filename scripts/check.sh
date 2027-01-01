#!/usr/bin/env bash
# npm run check — ตรวจทุกอย่างก่อนเปิด PR และก่อนสร้าง tag (Phase 2 03 §5: ไม่มี CI/CD)
# หยุดทันทีที่ขั้นใดล้ม และพิมพ์สรุปท้ายสคริปต์ให้คัดลอกไปแนบใน PR
set -euo pipefail

TEST_DATABASE="hchit_km_test"
TEST_MIGRATION_URL="postgres://hchit_km_owner@localhost:5432/${TEST_DATABASE}"
PASSED_STEPS=()

step() {
  echo ""
  echo "=== $1 ==="
}

done_step() {
  PASSED_STEPS+=("✓ $1")
}

# ---- 1) typecheck ----
step "1/6 typecheck"
npx tsc --noEmit
done_step "typecheck"

# ---- 2) lint + format ----
step "2/6 lint (0 error, 0 warning) + format"
npx eslint . --max-warnings 0
npx prettier --check . > /dev/null
done_step "lint + format"

# ---- 3) ฐานข้อมูลทดสอบใหม่ + migration up → down → up ----
step "3/6 สร้าง ${TEST_DATABASE} ใหม่ + migration up → down → up"
# ลบเฉพาะ database ทดสอบบนเครื่องตัวเอง (ชื่อคงที่ ห้ามแก้เป็นชื่ออื่น)
psql -h localhost -d postgres -v ON_ERROR_STOP=1 -q \
  -c "DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)"
bash scripts/db/setup-local.sh "${TEST_DATABASE}" > /dev/null

run_migrate() {
  DATABASE_MIGRATION_URL="$TEST_MIGRATION_URL" DATABASE_SSL=disable \
    npx tsx scripts/db/migrate.ts "$@"
}
run_migrate up
# ย้อนทีละตัวจนหมด แล้วตรวจว่าไม่มีของเหลือ
MIGRATION_COUNT=$(ls migrations/*.ts | grep -v index.ts | wc -l | tr -d ' ')
for _ in $(seq 1 "$MIGRATION_COUNT"); do
  ALLOW_DOWN=yes run_migrate down
done
LEFTOVER=$(psql -h localhost -d "$TEST_DATABASE" -Atc \
  "SELECT (SELECT count(*) FROM pg_tables WHERE schemaname = 'hchit_km' AND tablename <> 'typeorm_migrations')
        + (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'hchit_km')")
if [[ "$LEFTOVER" != "0" ]]; then
  echo "หลัง down ยังเหลือตาราง/ฟังก์ชัน ${LEFTOVER} รายการ (ต้องเป็น 0)" >&2
  exit 1
fi
run_migrate up
done_step "migration up → down → up (${MIGRATION_COUNT} ตัว, หลัง down เหลือ 0)"

# ---- 4) unit + integration + DB test ----
step "4/6 Vitest"
VITEST_OUTPUT=$(npx vitest run 2>&1) || { echo "$VITEST_OUTPUT"; exit 1; }
echo "$VITEST_OUTPUT" | tail -6
TEST_SUMMARY=$(echo "$VITEST_OUTPUT" | grep -E "^\s+Tests" | sed -E 's/^[[:space:]]+//')
done_step "Vitest: ${TEST_SUMMARY}"

# ---- 5) build ----
step "5/6 next build"
npx next build > /dev/null
done_step "next build"

# ---- 6) E2E ----
step "6/6 Playwright E2E (ทั้ง 2 ธีม + axe-core)"
# ใช้ฐานข้อมูล hchit_km_test ที่สร้างในขั้น 3 และโฟลเดอร์ build แยก (.next-e2e)
E2E_OUTPUT=$(npx playwright test 2>&1) || { echo "$E2E_OUTPUT"; exit 1; }
echo "$E2E_OUTPUT" | tail -3
E2E_SUMMARY=$(echo "$E2E_OUTPUT" | grep -E "^[[:space:]]+[0-9]+ passed" | sed -E 's/^[[:space:]]+//')
done_step "E2E: ${E2E_SUMMARY}"

echo ""
echo "=== สรุปผล npm run check (commit $(git rev-parse --short HEAD)) ==="
printf '%s\n' "${PASSED_STEPS[@]}"
