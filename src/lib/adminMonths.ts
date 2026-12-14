// Tháng cho các ô "Chọn tháng" của trang Quản trị và nhãn năm trên thẻ cấu hình tháng.
//
// Trước 12/2026 các ô chọn tháng ghi cứng năm 2026 (Tháng 01/2026 … 12/2026): sang tháng
// 1/2027 quản trị không chọn xem được tháng của năm mới. Cấu hình mở / khóa đăng ký vẫn
// lưu theo tháng ('01'…'12', không có năm) và áp dụng cho LẦN SẮP TỚI của tháng đó, nên
// thẻ cấu hình ghi kèm năm để quản trị biết mình đang mở tháng nào.

type YearMonth = { year: number; month: number };

const parseMonth = (value: string): YearMonth => {
  const [year, month] = value.split('-').map(Number);
  return { year, month };
};

const formatMonth = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}`;

/** Cộng / trừ `delta` tháng vào 'YYYY-MM'. */
export function shiftMonth(value: string, delta: number): string {
  const { year, month } = parseMonth(value);
  const index = year * 12 + (month - 1) + delta;
  return formatMonth(Math.floor(index / 12), (index % 12) + 1);
}

/**
 * Các tháng 'YYYY-MM' cho ô chọn tháng: từ 12 tháng trước tới 2 tháng sau `currentMonth`
 * (cũ → mới). Tháng đang chọn nằm ngoài khoảng đó vẫn được giữ trong danh sách.
 */
export function adminMonthOptions(currentMonth: string, selected?: string | null): string[] {
  const options = Array.from({ length: 15 }, (_, index) => shiftMonth(currentMonth, index - 12));
  if (selected && /^\d{4}-(0[1-9]|1[0-2])$/.test(selected) && !options.includes(selected)) {
    options.push(selected);
    options.sort();
  }
  return options;
}

/** 'YYYY-MM' → 'Tháng MM/YYYY'. */
export function monthLabel(value: string): string {
  const { year, month } = parseMonth(value);
  return `Tháng ${String(month).padStart(2, '0')}/${year}`;
}

/**
 * Năm mà nút "Tháng MM" trên trang Cấu hình đang áp dụng: tháng hiện tại và các tháng sau
 * trong năm là năm nay; tháng đã qua là năm sau (vd. tháng 12/2026 thì "Tháng 01" là 01/2027).
 */
export function configMonthYear(monthKey: string, currentMonth: string): number {
  const { year, month } = parseMonth(currentMonth);
  return Number(monthKey) >= month ? year : year + 1;
}
