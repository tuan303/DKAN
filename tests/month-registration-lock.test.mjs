// Khóa đăng ký tháng (src/lib/monthRegistrationLock.ts) và bản tính lại của nó trong
// firestore.rules. Ca 14/12/2026: tháng 12 đặt "Tự động khóa lúc" 14:40 03/12 nhưng
// vẫn có đơn ghi từ website lúc 09:57 14/12 vì trang chỉ khóa khi đọc được giờ khóa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
let lock;

test.before(async () => {
  const result = await build({
    entryPoints: [fileURLToPath(new URL('../src/lib/monthRegistrationLock.ts', import.meta.url))], bundle: true, write: false,
    platform: 'node', format: 'cjs', logLevel: 'silent',
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
  lock = module.exports;
});

// Giờ Việt Nam → mốc UTC.
const vn = (y, mo, d, h = 0, mi = 0, s = 0) => Date.UTC(y, mo - 1, d, h - 7, mi, s);

test('giờ khóa dạng ô datetime-local được hiểu là giờ Việt Nam, không theo múi giờ của máy', () => {
  assert.equal(lock.vnLocalDeadlineMs('2026-12-03T14:40'), vn(2026, 12, 3, 14, 40));
  assert.equal(lock.vnLocalDeadlineMs('2026-12-03T14:40:30'), vn(2026, 12, 3, 14, 40, 30));
  assert.equal(lock.vnLocalDeadlineMs('2026-12-03T14:40:30.250'), vn(2026, 12, 3, 14, 40, 30));
  assert.equal(lock.vnLocalDeadlineMs('2026-01-01T00:10'), vn(2026, 1, 1, 0, 10));
});

test('giờ khóa sai dạng hoặc ngày không có thật thì không đọc ra mốc', () => {
  for (const bad of ['', '2026-12-03', '2026-12-03 14:40', '03/12/2026 14:40', '2026-12-03T14:40Z', '2026-02-30T10:00',
    '2026-13-01T00:00', '2026-12-03T24:00', '2026-12-03T14:60', 20261203, null, undefined, {}]) {
    assert.equal(lock.vnLocalDeadlineMs(bad), null, JSON.stringify(bad));
  }
});

test('tháng chỉ mở khi nút tháng bật và chưa tới giờ khóa; đúng giờ khóa là đã khóa', () => {
  const at = vn(2026, 12, 2, 9, 0);
  assert.equal(lock.monthRegistrationLock({ 12: true }, {}, '12', at), null, 'chưa đặt giờ khóa: theo nút bật/tắt');
  assert.equal(lock.monthRegistrationLock({ 12: true }, { 12: '' }, '12', at), null, 'xoá giờ khóa: không tự khóa');
  assert.equal(lock.monthRegistrationLock({ 12: true }, { 12: '2026-12-03T14:40' }, '12', at), null);
  assert.equal(lock.monthRegistrationLock({ 12: true }, { 12: '2026-12-03T14:40' }, '12', vn(2026, 12, 3, 14, 40)), 'expired');
  assert.equal(lock.monthRegistrationLock({ 12: true }, { 12: '2026-12-03T14:40' }, '12', vn(2026, 12, 3, 14, 39, 59)), null);
  for (const status of [{}, { 12: false }, { 12: 'true' }, null, undefined]) {
    assert.equal(lock.monthRegistrationLock(status, {}, '12', at), 'not_open', JSON.stringify(status));
  }
  assert.equal(lock.monthRegistrationLock({ 12: true }, { 12: '2026-12-03 14:40' }, '12', at), 'bad_expiry',
    'giờ khóa sai dạng không được làm tháng thành mở không hạn');
  assert.equal(lock.monthRegistrationLock({ 12: true, 11: true }, { 11: '2026-11-02T21:09' }, '12', at), null,
    'giờ khóa của tháng khác không ảnh hưởng');
});

test('ca 14/12/2026: tháng 12 khóa lúc 14:40 03/12 thì 09:57 14/12 không đăng ký được', () => {
  const status = { 12: true }, expiry = { 12: '2026-12-03T14:40' };
  assert.equal(lock.monthRegistrationLock(status, expiry, '12', Date.parse('2026-12-14T02:57:16.775Z')), 'expired');
});

// firestore.rules tính lại giờ khóa bằng split/int/timestamp.date: chép đúng phép tính ấy
// sang JS để chắc nó ra cùng mốc với hàm của trang (không có trình giả lập rules).
test('phép tính giờ khóa trong firestore.rules ra cùng mốc với trang', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  const fn = rules.slice(rules.indexOf('function vnLocalTime('), rules.indexOf('function monthOpenForRegistration('));
  assert.match(fn, /let parts = value\.split\('T'\);/);
  assert.match(fn, /let d = parts\[0\]\.split\('-'\);/);
  assert.match(fn, /let t = parts\[1\]\.split\(':'\);/);
  assert.match(fn, /timestamp\.date\(int\(d\[0\]\), int\(d\[1\]\), int\(d\[2\]\)\)\s*- duration\.value\(420, 'm'\)\s*\+ duration\.value\(int\(t\[0\]\) \* 60 \+ int\(t\[1\]\), 'm'\)/);
  const rulesVnLocalTime = value => {
    const parts = value.split('T'), d = parts[0].split('-'), t = parts[1].split(':');
    return Date.UTC(+d[0], +d[1] - 1, +d[2]) - 420 * 60_000 + (+t[0] * 60 + +t[1]) * 60_000;
  };
  for (const value of ['2026-12-03T14:40', '2026-01-01T00:10', '2026-05-19T10:50', '2026-11-02T21:09', '2026-12-31T23:59:59']) {
    assert.equal(rulesVnLocalTime(value), Math.floor(lock.vnLocalDeadlineMs(value) / 60_000) * 60_000, value);
  }
});
