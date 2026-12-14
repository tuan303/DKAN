// Ô chọn tháng của trang Quản trị và nhãn năm trên thẻ cấu hình tháng (src/lib/adminMonths.ts).
// Trước 12/2026 các ô chọn tháng ghi cứng năm 2026: sang 1/2027 không chọn được tháng năm mới.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
let months;

test.before(async () => {
  const result = await build({
    entryPoints: [fileURLToPath(new URL('../src/lib/adminMonths.ts', import.meta.url))], bundle: true, write: false,
    platform: 'node', format: 'cjs', logLevel: 'silent',
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
  months = module.exports;
});

test('cộng / trừ tháng qua ranh giới năm', () => {
  assert.equal(months.shiftMonth('2026-12', 1), '2027-01');
  assert.equal(months.shiftMonth('2027-01', -1), '2026-12');
  assert.equal(months.shiftMonth('2026-12', -12), '2025-12');
  assert.equal(months.shiftMonth('2026-03', 14), '2027-05');
});

test('ô chọn tháng có 12 tháng trước tới 2 tháng sau, gồm cả tháng của năm mới', () => {
  const dec = months.adminMonthOptions('2026-12');
  assert.equal(dec.length, 15);
  assert.equal(dec[0], '2025-12');
  assert.equal(dec.at(-1), '2027-02');
  assert.ok(dec.includes('2026-12') && dec.includes('2027-01'));
  assert.deepEqual([...dec].sort(), dec, 'cũ → mới');

  const jan = months.adminMonthOptions('2027-01');
  assert.ok(jan.includes('2026-12') && jan.includes('2027-01') && jan.includes('2027-03'), 'tháng 1/2027 vẫn xem được tháng 12/2026');

  // Tháng đang chọn nằm ngoài khoảng vẫn được giữ để ô chọn không bị trống.
  assert.ok(months.adminMonthOptions('2027-01', '2025-06').includes('2025-06'));
  assert.equal(months.adminMonthOptions('2027-01', 'abc').length, 15);
});

test('nhãn tháng và năm áp dụng của thẻ cấu hình tháng', () => {
  assert.equal(months.monthLabel('2027-01'), 'Tháng 01/2027');
  // Tháng 12/2026: "Tháng 12" là 12/2026, "Tháng 01" … "Tháng 11" là của năm 2027.
  assert.equal(months.configMonthYear('12', '2026-12'), 2026);
  assert.equal(months.configMonthYear('01', '2026-12'), 2027);
  assert.equal(months.configMonthYear('11', '2026-12'), 2027);
  // Tháng 1/2027: mọi tháng là năm 2027.
  assert.equal(months.configMonthYear('01', '2027-01'), 2027);
  assert.equal(months.configMonthYear('12', '2027-01'), 2027);
});

test('trang Quản trị không còn ghi cứng năm; tài khoản hiện trạng thái tháng theo cả giờ khóa', () => {
  const admin = read('../src/pages/Admin.tsx');
  assert.doesNotMatch(admin, /`2026-\$\{m\}`|Tháng \{m\}\/2026|Năm 2026/);
  assert.equal(admin.match(/adminMonthOptions\(currentMonthStr, selectedMonth\)\.map\(month => \(/g)?.length, 4);
  assert.match(admin, /Tháng \{month\}\/\{configMonthYear\(month, currentMonthStr\)\}/);
  assert.match(admin, /monthRegistrationLock\(\{ \[month\]: true \}, monthlyExpiry, month, Date\.now\(\)\) !== null/);

  const nav = read('../src/components/Navigation.tsx');
  assert.match(nav, /getDoc\(doc\(db, 'settings', 'monthlyExpiry'\)\)/);
  assert.match(nav, /isOpen: monthRegistrationLock\(monthlyStatus, monthlyExpiry, month, Date\.now\(\)\) === null/);
});
