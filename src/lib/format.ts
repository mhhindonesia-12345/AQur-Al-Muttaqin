import type { ExpenseCategory, PaymentMethod, ReportFrequency, ShahibulStatus, DepositStatus } from '../types';

const RUPIAH = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatRupiah(amount: number): string {
  return RUPIAH.format(Math.round(Number.isFinite(amount) ? amount : 0));
}

export function formatCompactRupiah(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)} rb`;
  }
  return formatRupiah(amount);
}

const ONES = [
  '',
  'satu',
  'dua',
  'tiga',
  'empat',
  'lima',
  'enam',
  'tujuh',
  'delapan',
  'sembilan',
  'sepuluh',
  'sebelas',
];

function wordsID(n: number): string {
  const x = Math.floor(Math.abs(n));
  if (x < 12) return ONES[x];
  if (x < 20) return `${wordsID(x - 10)} belas`;
  if (x < 100) return `${wordsID(Math.floor(x / 10))} puluh${x % 10 ? ` ${wordsID(x % 10)}` : ''}`;
  if (x < 200) return `seratus${x - 100 ? ` ${wordsID(x - 100)}` : ''}`;
  if (x < 1000) return `${wordsID(Math.floor(x / 100))} ratus${x % 100 ? ` ${wordsID(x % 100)}` : ''}`;
  if (x < 2000) return `seribu${x - 1000 ? ` ${wordsID(x - 1000)}` : ''}`;
  if (x < 1_000_000) return `${wordsID(Math.floor(x / 1000))} ribu${x % 1000 ? ` ${wordsID(x % 1000)}` : ''}`;
  if (x < 1_000_000_000) {
    return `${wordsID(Math.floor(x / 1_000_000))} juta${x % 1_000_000 ? ` ${wordsID(x % 1_000_000)}` : ''}`;
  }
  if (x < 1_000_000_000_000) {
    return `${wordsID(Math.floor(x / 1_000_000_000))} miliar${x % 1_000_000_000 ? ` ${wordsID(x % 1_000_000_000)}` : ''}`;
  }
  return String(x);
}

export function terbilangRupiah(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  if (rounded === 0) return 'Nol rupiah';
  const prefix = rounded < 0 ? 'Minus ' : '';
  const body = wordsID(rounded).trim();
  const sentence = `${prefix}${body} rupiah`;
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatPeriodID(periodMonth: string, short = false): string {
  const [y, m] = periodMonth.split('-');
  const idx = Number(m) - 1;
  if (!y || Number.isNaN(idx) || idx < 0 || idx > 11) return periodMonth;
  return `${short ? SHORT_MONTH_NAMES[idx] : MONTH_NAMES[idx]} ${y}`;
}

export function formatDateID(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  const idx = Number(m) - 1;
  if (!y || !d || Number.isNaN(idx) || idx < 0 || idx > 11) return isoDate;
  return `${Number(d)} ${SHORT_MONTH_NAMES[idx]} ${y}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentPeriod(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getRecentPeriods(count = 6): string[] {
  const now = new Date();
  const periods: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    periods.push(`${y}-${m}`);
  }
  return periods;
}

/**
 * Menentukan tahun siklus Qurban dari tanggal/periode (YYYY-MM atau YYYY-MM-DD).
 * Bulan Juli–Desember termasuk tabungan menuju Idul Adha tahun berikutnya.
 * Contoh: 2026-01..2026-06 -> 2026 (1447 H), 2026-07..2027-06 -> 2027 (1448 H).
 */
export function getQurbanSeasonYear(periodOrDate: string): number {
  const [yStr, mStr] = periodOrDate.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (Number.isNaN(y) || Number.isNaN(m)) return 2027;
  return m >= 7 ? y + 1 : y;
}

export function getSeasonPeriods(qurbanYear: number): string[] {
  if (qurbanYear === 2026) {
    return ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];
  }
  return getRecentPeriods(6);
}

export function getHijriLabel(qurbanYear: number): string {
  if (qurbanYear === 2026) return '1447 H';
  if (qurbanYear === 2027) return '1448 H';
  if (qurbanYear === 2025) return '1446 H';
  return `${qurbanYear - 579} H`;
}

export function daysUntilDate(targetISO: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${targetISO}T00:00:00`);
  if (Number.isNaN(target.getTime())) return 0;
  const diffMs = target.getTime() - today.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function isPeriodOverdue(dueDayOfMonth: number): boolean {
  return new Date().getDate() > dueDayOfMonth;
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  qris: 'QRIS Digital',
  transfer_bsi: 'Transfer BSI',
  transfer_bri: 'Transfer BRI',
  transfer_ntb: 'Bank NTB Syariah',
  ewallet: 'E-Wallet (DANA/GoPay/OVO)',
  tunai: 'Tunai ke Bendahara',
};

export const DEPOSIT_STATUS_LABELS: Record<DepositStatus, string> = {
  terverifikasi: 'Terverifikasi',
  menunggu: 'Menunggu Verifikasi',
  ditolak: 'Ditolak',
};

export const SHAHIBUL_STATUS_LABELS: Record<ShahibulStatus, string> = {
  direncanakan: 'Direncanakan',
  ditetapkan: 'Ditetapkan',
  lunas: 'Lunas',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  hewan: 'Pembelian Hewan',
  operasional: 'Operasional',
  pemotongan: 'Jasa Pemotongan',
  distribusi: 'Distribusi Daging',
  lainnya: 'Lainnya',
};

export const REPORT_FREQUENCY_LABELS: Record<ReportFrequency, string> = {
  mingguan: 'Setiap Minggu',
  dua_mingguan: 'Setiap 2 Minggu',
  bulanan: 'Setiap Bulan',
};

export function sanitizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const cleaned = sanitizePhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(message);
  if (!cleaned) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${cleaned}?text=${encoded}`;
}

export function generateReferenceNo(method: PaymentMethod): string {
  const prefixMap: Record<PaymentMethod, string> = {
    qris: 'QRIS',
    transfer_bsi: 'BSI',
    transfer_bri: 'BRI',
    transfer_ntb: 'NTB',
    ewallet: 'EWL',
    tunai: 'TNI',
  };
  const now = new Date();
  const stamp = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefixMap[method]}-${stamp}-${rand}`;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function downloadCSV(filename: string, rows: string[][]): void {
  const escapeCell = (cell: string) => `"${String(cell).replace(/"/g, '""')}"`;
  const csv = rows.map((row) => row.map(escapeCell).join(',')).join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
