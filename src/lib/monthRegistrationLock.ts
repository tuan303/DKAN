// Khóa đăng ký suất ăn theo tháng — luật dùng chung cho trang Đăng ký và test.
//
// Quản trị khóa một tháng bằng hai cài đặt trong `settings`:
//   - monthlyConfig[MM]  = true/false  (nút bật/tắt tháng trên trang Cấu hình)
//   - monthlyExpiry[MM]  = 'YYYY-MM-DDTHH:mm' (ô "Tự động khóa lúc", giờ Việt Nam)
// Tháng chỉ mở khi nút bật VÀ chưa tới giờ khóa. Giờ khóa sai dạng thì coi như đã khóa:
// trước đây `new Date(giá trị sai)` ra Invalid Date, phép so sánh luôn sai và tháng
// bị coi là đang mở không hạn.
//
// Đây chỉ là lớp kiểm tra trên trình duyệt. Firestore rules (`monthOpenForRegistration`
// trong firestore.rules) kiểm tra lại đúng luật này bằng giờ máy chủ, nên trang cũ, máy
// sai giờ hay đọc cấu hình hỏng cũng không ghi được đơn vào tháng đã khóa.

export type MonthLockReason = 'not_open' | 'expired' | 'bad_expiry';

const VN_OFFSET_MINUTES = 7 * 60;

/** Giờ khóa 'YYYY-MM-DDTHH:mm[:ss]' (giờ Việt Nam) → mốc ms; sai dạng hoặc ngày không có thật → null. */
export function vnLocalDeadlineMs(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  // Không trim: giá trị có khoảng trắng là sai dạng, giống rules và máy chủ Mini App.
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?$/.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute, second = 0] = match.slice(1).map(part => (part === undefined ? 0 : Number(part)));
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) return null;
  const ms = Date.UTC(year, month - 1, day, hour, minute, second) - VN_OFFSET_MINUTES * 60_000;
  // Ngày tràn (31/11, 30/02...) bị Date.UTC đẩy sang tháng sau: không nhận.
  const check = new Date(ms + VN_OFFSET_MINUTES * 60_000);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return ms;
}

/**
 * Lý do tháng `monthKey` ('01'…'12') đang khóa đăng ký tại thời điểm `nowMs`, hoặc null nếu đang mở.
 * Giờ khóa trống / chưa đặt = không tự khóa (chỉ theo nút bật/tắt). Đúng giờ khóa là đã khóa.
 */
export function monthRegistrationLock(
  status: Record<string, unknown> | null | undefined,
  expiry: Record<string, unknown> | null | undefined,
  monthKey: string,
  nowMs: number,
): MonthLockReason | null {
  if (status?.[monthKey] !== true) return 'not_open';
  const raw = expiry?.[monthKey];
  if (raw === undefined || raw === null || raw === '') return null;
  const deadline = vnLocalDeadlineMs(raw);
  if (deadline === null) return 'bad_expiry';
  return nowMs >= deadline ? 'expired' : null;
}
