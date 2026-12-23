import type { Timestamp } from 'firebase/firestore';

export type PaymentMethod =
  | 'qris'
  | 'transfer_bsi'
  | 'transfer_bri'
  | 'transfer_ntb'
  | 'ewallet'
  | 'tunai';

export type DepositStatus = 'menunggu' | 'terverifikasi' | 'ditolak';

export type LivestockType = 'sapi' | 'kambing' | 'domba';

export type LivestockImageKey = 'sapi_bali' | 'sapi_limosin' | 'kambing_etawa';

export type ShahibulStatus = 'direncanakan' | 'ditetapkan' | 'lunas';

export type ExpenseCategory = 'hewan' | 'operasional' | 'pemotongan' | 'distribusi' | 'lainnya';

export type ReportFrequency = 'mingguan' | 'dua_mingguan' | 'bulanan';

export type ReportType = 'laporan_berkala' | 'pengingat_jatuh_tempo';

export type ReportChannel = 'whatsapp_individu' | 'whatsapp_grup';

export interface AppSettings {
  organizationName: string;
  location: string;
  activeYear: number;
  hijriYear: string;
  idulAdhaDate: string;
  dueDayOfMonth: number;
  defaultMonthlyTarget: number;
  targetTotalFund: number;
  reportFrequency: ReportFrequency;
  reportSendDay: number;
  autoReportEnabled: boolean;
  treasurerName: string;
  treasurerBank: string;
  treasurerAccountNo: string;
  secondaryBank: string;
  secondaryAccountNo: string;
  ewalletInfo: string;
  qrisMerchantName: string;
  qrisNmid: string;
  updatedByUid: string;
  updatedAt?: Timestamp | null;
}

export interface MemberRecord {
  id: string;
  fullName: string;
  familyGroup: string;
  relationLabel: string;
  monthlyTarget: number;
  lastQurbanYear: number;
  hasQurbanLastYear: boolean;
  totalVerifiedSavings: number;
  isActive: boolean;
  linkedUid: string;
  createdByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MemberPrivateContact {
  phone: string;
  email: string;
  notes: string;
  linkedUid: string;
  updatedByUid: string;
  updatedAt?: Timestamp | null;
}

export interface LivestockRecord {
  id: string;
  name: string;
  type: LivestockType;
  breed: string;
  weightKg: number;
  price: number;
  slotCapacity: number;
  imageKey: LivestockImageKey;
  provider: string;
  year: number;
  isAvailable: boolean;
  createdByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ShahibulRecord {
  id: string;
  year: number;
  animalId: string;
  animalName: string;
  animalType: LivestockType;
  sharePrice: number;
  memberId: string;
  memberName: string;
  slotNumber: number;
  priorYearQurban: boolean;
  status: ShahibulStatus;
  notes: string;
  isPublished: boolean;
  decidedByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DepositRecord {
  id: string;
  memberId: string;
  memberName: string;
  amount: number;
  periodMonth: string;
  depositDate: string;
  method: PaymentMethod;
  referenceNo: string;
  note: string;
  status: DepositStatus;
  recordedByUid: string;
  verifiedByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  recipient: string;
  note: string;
  isPublished: boolean;
  recordedByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ReportLogRecord {
  id: string;
  reportType: ReportType;
  periodLabel: string;
  channel: ReportChannel;
  recipientCount: number;
  totalBalanceSnapshot: number;
  summaryText: string;
  isPublished: boolean;
  sentByUid: string;
  createdAt?: Timestamp | null;
}

export type MemberUsageCategory = 'qurban' | 'penarikan' | 'operasional' | 'koreksi';

export interface MemberUsageRecord {
  id: string;
  memberId: string;
  memberName: string;
  amount: number;
  usageDate: string;
  category: MemberUsageCategory;
  note: string;
  isPublished: boolean;
  recordedByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type AppTab = 'ringkasan' | 'anggota' | 'setoran' | 'shahibul' | 'laporan' | 'pengaturan';

export const ADMIN_EMAIL = 'mhhindonesia@gmail.com';

export const LIVESTOCK_IMAGES: Record<LivestockImageKey, string> = {
  sapi_bali: '/src/assets/images/qurban_sapi_bali_1798020010490.jpg',
  sapi_limosin: '/src/assets/images/qurban_sapi_limosin_1798020010235.jpg',
  kambing_etawa: '/src/assets/images/qurban_kambing_etawa_1798020010992.jpg',
};

export const HERO_BANNER_IMAGE = '/src/assets/images/qurban_sapi_bali_1798020010490.jpg';

export const DEFAULT_SETTINGS: Omit<AppSettings, 'updatedByUid' | 'updatedAt'> = {
  organizationName: 'Mushalla Al-Muttaqin',
  location: 'Beak Daya, Wanasaba, Lombok Timur, NTB',
  activeYear: 2027,
  hijriYear: '1448 H',
  idulAdhaDate: '2027-05-16',
  dueDayOfMonth: 10,
  defaultMonthlyTarget: 350000,
  targetTotalFund: 48000000,
  reportFrequency: 'bulanan',
  reportSendDay: 15,
  autoReportEnabled: true,
  treasurerName: 'H. Ahmad Fauzi (Bendahara AQur)',
  treasurerBank: 'Bank Syariah Indonesia (BSI)',
  treasurerAccountNo: '7189 4420 1185',
  secondaryBank: 'Bank NTB Syariah',
  secondaryAccountNo: '004 02 11904 22',
  ewalletInfo: 'DANA / GoPay / OVO: 0819-0712-3456',
  qrisMerchantName: 'AQUR MUSHALLA AL-MUTTAQIN',
  qrisNmid: 'ID1025398810294',
};
