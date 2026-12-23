import {
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  limit,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { makeSafeId, getTodayISO, getCurrentPeriod } from './format';
import type {
  AdminUserRecord,
  AppSettings,
  DepositRecord,
  DepositStatus,
  ExpenseCategory,
  ExpenseRecord,
  LivestockImageKey,
  LivestockRecord,
  LivestockType,
  MemberPrivateContact,
  MemberRecord,
  MemberUsageCategory,
  MemberUsageRecord,
  PaymentMethod,
  PublicShahibulItem,
  PublicSummaryRecord,
  ReportChannel,
  ReportLogRecord,
  ReportType,
  ShahibulRecord,
  ShahibulStatus,
  UserRole,
} from '../types';
import { CHAIRMAN_NAME, DEFAULT_SETTINGS, INITIAL_ADMIN_ROSTER } from '../types';

function clampStr(val: string, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function cleanPhone(val: string): string {
  return String(val ?? '')
    .replace(/[^0-9+\- ]/g, '')
    .trim()
    .slice(0, 24);
}

// ---------- Settings ----------
export async function fetchSettings(): Promise<AppSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'general'));
    if (!snap.exists()) return null;
    return snap.data() as AppSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/general');
  }
}

export async function saveSettings(
  data: Omit<AppSettings, 'updatedByUid' | 'updatedAt'>,
  uid: string,
  existsAlready: boolean,
): Promise<void> {
  const payload = {
    organizationName: clampStr(data.organizationName, 120),
    location: clampStr(data.location, 160),
    activeYear: Math.min(2050, Math.max(2024, Math.round(Number(data.activeYear) || 2027))),
    hijriYear: clampStr(data.hijriYear, 20),
    idulAdhaDate: clampStr(data.idulAdhaDate, 10),
    dueDayOfMonth: Math.min(28, Math.max(1, Math.round(Number(data.dueDayOfMonth) || 10))),
    defaultMonthlyTarget: Math.min(100_000_000, Math.max(0, Math.round(Number(data.defaultMonthlyTarget) || 0))),
    targetTotalFund: Math.min(5_000_000_000, Math.max(0, Math.round(Number(data.targetTotalFund) || 0))),
    reportFrequency: data.reportFrequency,
    reportSendDay: Math.min(28, Math.max(1, Math.round(Number(data.reportSendDay) || 15))),
    autoReportEnabled: Boolean(data.autoReportEnabled),
    treasurerName: clampStr(data.treasurerName, 100),
    treasurerBank: clampStr(data.treasurerBank, 60),
    treasurerAccountNo: clampStr(data.treasurerAccountNo, 40),
    secondaryBank: clampStr(data.secondaryBank, 60),
    secondaryAccountNo: clampStr(data.secondaryAccountNo, 40),
    ewalletInfo: clampStr(data.ewalletInfo, 100),
    qrisMerchantName: clampStr(data.qrisMerchantName, 100),
    qrisNmid: clampStr(data.qrisNmid, 40),
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };

  try {
    if (existsAlready) {
      await updateDoc(doc(db, 'settings', 'general'), payload);
    } else {
      await setDoc(doc(db, 'settings', 'general'), payload);
    }
  } catch (error) {
    handleFirestoreError(error, existsAlready ? OperationType.UPDATE : OperationType.CREATE, 'settings/general');
  }
}

// ---------- Members ----------
export async function fetchMembers(isAdmin: boolean): Promise<MemberRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'members'), limit(150))
      : query(collection(db, 'members'), where('isActive', '==', true), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MemberRecord, 'id'>) }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'members');
  }
}

export async function fetchMemberPrivateContact(memberId: string): Promise<MemberPrivateContact | null> {
  try {
    const snap = await getDoc(doc(db, 'members', memberId, 'private', 'contact'));
    if (!snap.exists()) return null;
    return snap.data() as MemberPrivateContact;
  } catch {
    return null;
  }
}

export interface SaveMemberInput {
  id?: string;
  fullName: string;
  familyGroup: string;
  relationLabel: string;
  monthlyTarget: number;
  lastQurbanYear: number;
  hasQurbanLastYear: boolean;
  isActive: boolean;
  linkedUid?: string;
  phone: string;
  email: string;
  notes: string;
}

export async function saveMember(input: SaveMemberInput, uid: string, existingSavings = 0): Promise<string> {
  const memberId = input.id || makeSafeId('mbr');
  const isNew = !input.id;
  const memberRef = doc(db, 'members', memberId);
  const contactRef = doc(db, 'members', memberId, 'private', 'contact');

  const safeMember = {
    fullName: clampStr(input.fullName, 100),
    familyGroup: clampStr(input.familyGroup, 80),
    relationLabel: clampStr(input.relationLabel, 60),
    monthlyTarget: Math.min(50_000_000, Math.max(0, Math.round(Number(input.monthlyTarget) || 0))),
    lastQurbanYear: Math.min(2050, Math.max(0, Math.round(Number(input.lastQurbanYear) || 0))),
    hasQurbanLastYear: Boolean(input.hasQurbanLastYear),
    isActive: Boolean(input.isActive),
    linkedUid: clampStr(input.linkedUid || '', 128),
    updatedAt: serverTimestamp(),
  };

  const safeContact = {
    phone: cleanPhone(input.phone),
    email: clampStr(input.email, 120),
    notes: clampStr(input.notes, 300),
    linkedUid: clampStr(input.linkedUid || '', 128),
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    if (isNew) {
      batch.set(memberRef, {
        ...safeMember,
        totalVerifiedSavings: Math.max(0, Math.round(existingSavings)),
        createdByUid: uid,
        createdAt: serverTimestamp(),
      });
      batch.set(contactRef, safeContact);
    } else {
      batch.update(memberRef, safeMember);
      const existingContact = await getDoc(contactRef);
      if (existingContact.exists()) {
        batch.update(contactRef, safeContact);
      } else {
        batch.set(contactRef, safeContact);
      }
    }
    await batch.commit();
    return memberId;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `members/${memberId}`);
  }
}

export async function removeMember(memberId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'members', memberId, 'private', 'contact')).catch(() => {});
    await deleteDoc(doc(db, 'members', memberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `members/${memberId}`);
  }
}

// ---------- Livestock ----------
export async function fetchLivestock(isAdmin: boolean): Promise<LivestockRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'livestock'), limit(50))
      : query(collection(db, 'livestock'), where('isAvailable', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<LivestockRecord, 'id'>) }))
      .sort((a, b) => a.price - b.price);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'livestock');
  }
}

export interface SaveLivestockInput {
  id?: string;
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
}

export async function saveLivestock(input: SaveLivestockInput, uid: string): Promise<string> {
  const id = input.id || makeSafeId('hwn');
  const isNew = !input.id;
  const payload = {
    name: clampStr(input.name, 100),
    type: input.type,
    breed: clampStr(input.breed, 80),
    weightKg: Math.min(2000, Math.max(1, Number(input.weightKg) || 25)),
    price: Math.min(500_000_000, Math.max(500_000, Math.round(Number(input.price) || 3_500_000))),
    slotCapacity: input.type === 'sapi' ? Math.min(7, Math.max(1, Math.round(Number(input.slotCapacity) || 7))) : 1,
    imageKey: input.imageKey,
    provider: clampStr(input.provider, 120),
    year: Math.min(2050, Math.max(2024, Math.round(Number(input.year) || 2027))),
    isAvailable: Boolean(input.isAvailable),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'livestock', id), {
        ...payload,
        createdByUid: uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'livestock', id), payload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `livestock/${id}`);
  }
}

export async function removeLivestock(animalId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'livestock', animalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `livestock/${animalId}`);
  }
}

// ---------- Shahibul Qurban ----------
export async function fetchShahibul(isAdmin: boolean): Promise<ShahibulRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'shahibul'), limit(150))
      : query(collection(db, 'shahibul'), where('isPublished', '==', true), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ShahibulRecord, 'id'>) }))
      .sort((a, b) => a.animalName.localeCompare(b.animalName, 'id') || a.slotNumber - b.slotNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'shahibul');
  }
}

export interface AssignShahibulInput {
  year: number;
  animal: LivestockRecord;
  member: MemberRecord;
  slotNumber: number;
  status: ShahibulStatus;
  sharePrice?: number;
  notes: string;
}

export async function createShahibulAssignment(input: AssignShahibulInput, uid: string): Promise<string> {
  const id = makeSafeId('shb');
  const defaultSharePrice = Math.round(input.animal.price / Math.max(1, input.animal.slotCapacity));
  const rawPrice = input.sharePrice !== undefined ? Math.round(Number(input.sharePrice)) : defaultSharePrice;
  const sharePrice = Math.min(500_000_000, Math.max(100_000, rawPrice || defaultSharePrice));
  try {
    await setDoc(doc(db, 'shahibul', id), {
      year: Math.min(2050, Math.max(2024, Math.round(input.year))),
      animalId: input.animal.id,
      animalName: clampStr(input.animal.name, 100),
      animalType: input.animal.type,
      sharePrice,
      memberId: input.member.id,
      memberName: clampStr(input.member.fullName, 100),
      slotNumber: Math.min(7, Math.max(1, Math.round(input.slotNumber))),
      priorYearQurban: Boolean(input.member.hasQurbanLastYear),
      status: input.status,
      notes: clampStr(input.notes, 240),
      isPublished: true,
      decidedByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `shahibul/${id}`);
  }
}

export async function updateShahibulStatus(id: string, status: ShahibulStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'shahibul', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shahibul/${id}`);
  }
}

export async function updateShahibulSharePrice(id: string, rawSharePrice: number): Promise<void> {
  const sharePrice = Math.min(500_000_000, Math.max(100_000, Math.round(Number(rawSharePrice) || 0)));
  try {
    await updateDoc(doc(db, 'shahibul', id), {
      sharePrice,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shahibul/${id}`);
  }
}

export async function updateGroupIuran(animal: LivestockRecord, rawIuranPerPerson: number): Promise<void> {
  const iuran = Math.min(500_000_000, Math.max(100_000, Math.round(Number(rawIuranPerPerson) || 0)));
  const totalPrice = Math.min(500_000_000, iuran * Math.max(1, animal.slotCapacity));
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'livestock', animal.id), {
      price: totalPrice,
      updatedAt: serverTimestamp(),
    });

    const shSnap = await getDocs(
      query(collection(db, 'shahibul'), where('animalId', '==', animal.id), limit(50)),
    );
    shSnap.docs.forEach((d) => {
      batch.update(d.ref, {
        sharePrice: iuran,
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `livestock/${animal.id}`);
  }
}

export async function removeShahibul(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'shahibul', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `shahibul/${id}`);
  }
}

// ---------- Deposits ----------
export async function fetchDeposits(isAdmin: boolean, uid: string): Promise<DepositRecord[]> {
  try {
    if (isAdmin) {
      const snap = await getDocs(query(collection(db, 'deposits'), limit(300)));
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<DepositRecord, 'id'>) }))
        .sort((a, b) => b.depositDate.localeCompare(a.depositDate));
    }

    const [verifiedSnap, ownSnap] = await Promise.all([
      getDocs(query(collection(db, 'deposits'), where('status', '==', 'terverifikasi'), limit(200))),
      getDocs(query(collection(db, 'deposits'), where('recordedByUid', '==', uid), limit(100))),
    ]);

    const map = new Map<string, DepositRecord>();
    verifiedSnap.docs.forEach((d) => map.set(d.id, { id: d.id, ...(d.data() as Omit<DepositRecord, 'id'>) }));
    ownSnap.docs.forEach((d) => map.set(d.id, { id: d.id, ...(d.data() as Omit<DepositRecord, 'id'>) }));

    return Array.from(map.values()).sort((a, b) => b.depositDate.localeCompare(a.depositDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'deposits');
  }
}

export interface CreateDepositInput {
  memberId: string;
  memberName: string;
  amount: number;
  periodMonth: string;
  depositDate: string;
  method: PaymentMethod;
  referenceNo: string;
  note: string;
  status: DepositStatus;
}

export async function createDeposit(input: CreateDepositInput, uid: string, isAdmin: boolean): Promise<string> {
  const id = makeSafeId('dep');
  const safeStatus: DepositStatus = isAdmin
    ? input.status === 'ditolak'
      ? 'menunggu'
      : input.status
    : 'menunggu';
  const safeAmount = Math.min(500_000_000, Math.max(1000, Math.round(Number(input.amount) || 0)));

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'deposits', id), {
      memberId: input.memberId,
      memberName: clampStr(input.memberName, 100),
      amount: safeAmount,
      periodMonth: clampStr(input.periodMonth, 7),
      depositDate: clampStr(input.depositDate, 10),
      method: input.method,
      referenceNo: clampStr(input.referenceNo, 64),
      note: clampStr(input.note, 240),
      status: safeStatus,
      recordedByUid: uid,
      verifiedByUid: safeStatus === 'terverifikasi' ? uid : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (safeStatus === 'terverifikasi' && isAdmin) {
      batch.update(doc(db, 'members', input.memberId), {
        totalVerifiedSavings: increment(safeAmount),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `deposits/${id}`);
  }
}

export async function updateDepositStatus(
  deposit: DepositRecord,
  newStatus: DepositStatus,
  adminUid: string,
): Promise<void> {
  if (deposit.status === newStatus) return;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'deposits', deposit.id), {
      status: newStatus,
      verifiedByUid: newStatus === 'terverifikasi' ? adminUid : '',
      updatedAt: serverTimestamp(),
    });

    const memberRef = doc(db, 'members', deposit.memberId);
    if (deposit.status !== 'terverifikasi' && newStatus === 'terverifikasi') {
      batch.update(memberRef, {
        totalVerifiedSavings: increment(deposit.amount),
        updatedAt: serverTimestamp(),
      });
    } else if (deposit.status === 'terverifikasi' && newStatus !== 'terverifikasi') {
      batch.update(memberRef, {
        totalVerifiedSavings: increment(-deposit.amount),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `deposits/${deposit.id}`);
  }
}

export async function removeDeposit(deposit: DepositRecord): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'deposits', deposit.id));
    if (deposit.status === 'terverifikasi') {
      batch.update(doc(db, 'members', deposit.memberId), {
        totalVerifiedSavings: increment(-deposit.amount),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `deposits/${deposit.id}`);
  }
}

// ---------- Expenses ----------
export async function fetchExpenses(isAdmin: boolean): Promise<ExpenseRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'expenses'), limit(150))
      : query(collection(db, 'expenses'), where('isPublished', '==', true), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ExpenseRecord, 'id'>) }))
      .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'expenses');
  }
}

export interface CreateExpenseInput {
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  recipient: string;
  note: string;
}

export async function createExpense(input: CreateExpenseInput, uid: string): Promise<string> {
  const id = makeSafeId('exp');
  try {
    await setDoc(doc(db, 'expenses', id), {
      title: clampStr(input.title, 120),
      category: input.category,
      amount: Math.min(500_000_000, Math.max(1000, Math.round(Number(input.amount) || 0))),
      expenseDate: clampStr(input.expenseDate, 10),
      recipient: clampStr(input.recipient, 100),
      note: clampStr(input.note, 240),
      isPublished: true,
      recordedByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${id}`);
  }
}

export async function removeExpense(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'expenses', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `expenses/${id}`);
  }
}

// ---------- Report Logs ----------
export async function fetchReportLogs(isAdmin: boolean): Promise<ReportLogRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'reportLogs'), limit(50))
      : query(collection(db, 'reportLogs'), where('isPublished', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ReportLogRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reportLogs');
  }
}

export interface CreateReportLogInput {
  reportType: ReportType;
  periodLabel: string;
  channel: ReportChannel;
  recipientCount: number;
  totalBalanceSnapshot: number;
  summaryText: string;
}

export async function createReportLog(input: CreateReportLogInput, uid: string): Promise<string> {
  const id = makeSafeId('rpt');
  try {
    await setDoc(doc(db, 'reportLogs', id), {
      reportType: input.reportType,
      periodLabel: clampStr(input.periodLabel, 80),
      channel: input.channel,
      recipientCount: Math.min(500, Math.max(1, Math.round(input.recipientCount))),
      totalBalanceSnapshot: Math.round(input.totalBalanceSnapshot),
      summaryText: clampStr(input.summaryText, 1200),
      isPublished: true,
      sentByUid: uid,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reportLogs/${id}`);
  }
}

// ---------- Explicit One-Time Initial Seed (Admin Only) ----------
export async function seedInitialMushallaData(uid: string): Promise<void> {
  try {
    // 1. Settings
    await setDoc(doc(db, 'settings', 'general'), {
      ...DEFAULT_SETTINGS,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });

    const today = getTodayISO();
    const curPeriod = getCurrentPeriod();
    const dtPrev1 = new Date();
    dtPrev1.setMonth(dtPrev1.getMonth() - 1);
    const prevPeriod1 = `${dtPrev1.getFullYear()}-${String(dtPrev1.getMonth() + 1).padStart(2, '0')}`;
    const dtPrev2 = new Date();
    dtPrev2.setMonth(dtPrev2.getMonth() - 2);
    const prevPeriod2 = `${dtPrev2.getFullYear()}-${String(dtPrev2.getMonth() + 1).padStart(2, '0')}`;
    const dtPrev3 = new Date();
    dtPrev3.setMonth(dtPrev3.getMonth() - 3);
    const prevPeriod3 = `${dtPrev3.getFullYear()}-${String(dtPrev3.getMonth() + 1).padStart(2, '0')}`;

    // 2. Members + Isolated Contacts (8 realistic families from Beak Daya Wanasaba)
    const memberSeeds = [
      {
        id: 'mbr-ahmad-fauzi',
        fullName: 'H. Ahmad Fauzi',
        familyGroup: 'RT 01 Beak Daya',
        relationLabel: 'Kepala Keluarga',
        monthlyTarget: 400000,
        lastQurbanYear: 2026,
        hasQurbanLastYear: true,
        phone: '081907112201',
        email: 'ahmad.fauzi@example.com',
        notes: 'Bendahara panitia qurban',
      },
      {
        id: 'mbr-siti-rahma',
        fullName: 'Hj. Siti Rahmawati',
        familyGroup: 'RT 01 Beak Daya',
        relationLabel: 'Ibu Rumah Tangga',
        monthlyTarget: 350000,
        lastQurbanYear: 2024,
        hasQurbanLastYear: false,
        phone: '081907112202',
        email: '',
        notes: 'Prioritas 2027',
      },
      {
        id: 'mbr-lalu-hendra',
        fullName: 'Lalu Hendra Wijaya',
        familyGroup: 'RT 02 Wanasaba',
        relationLabel: 'Kepala Keluarga',
        monthlyTarget: 350000,
        lastQurbanYear: 0,
        hasQurbanLastYear: false,
        phone: '081907112203',
        email: '',
        notes: 'Anggota baru, belum pernah berqurban',
      },
      {
        id: 'mbr-muhammad-zaki',
        fullName: 'Ust. Muhammad Zaki',
        familyGroup: 'RT 01 Beak Daya',
        relationLabel: 'Pengurus Mushalla',
        monthlyTarget: 350000,
        lastQurbanYear: 2026,
        hasQurbanLastYear: true,
        phone: '081907112204',
        email: '',
        notes: 'Sudah berqurban 2026',
      },
      {
        id: 'mbr-baiq-nurul',
        fullName: 'Baiq Nurul Hidayah',
        familyGroup: 'RT 03 Beak Daya',
        relationLabel: 'Keluarga Besar',
        monthlyTarget: 350000,
        lastQurbanYear: 0,
        hasQurbanLastYear: false,
        phone: '081907112205',
        email: '',
        notes: 'Prioritas utama',
      },
      {
        id: 'mbr-ridwan-hakim',
        fullName: 'Ridwan Hakim',
        familyGroup: 'RT 02 Wanasaba',
        relationLabel: 'Kepala Keluarga',
        monthlyTarget: 350000,
        lastQurbanYear: 2023,
        hasQurbanLastYear: false,
        phone: '081907112206',
        email: '',
        notes: '',
      },
      {
        id: 'mbr-khairul-anwar',
        fullName: 'Khairul Anwar',
        familyGroup: 'RT 03 Beak Daya',
        relationLabel: 'Kepala Keluarga',
        monthlyTarget: 400000,
        lastQurbanYear: 0,
        hasQurbanLastYear: false,
        phone: '081907112207',
        email: '',
        notes: 'Berencana kambing mandiri',
      },
      {
        id: 'mbr-marhamah',
        fullName: 'Hj. Marhamah',
        familyGroup: 'RT 01 Beak Daya',
        relationLabel: 'Sesepuh Keluarga',
        monthlyTarget: 350000,
        lastQurbanYear: 2025,
        hasQurbanLastYear: false,
        phone: '081907112208',
        email: '',
        notes: '',
      },
    ];

    const depositsSeed: Array<{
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
    }> = [
      { id: 'dep-s1', memberId: 'mbr-siti-rahma', memberName: 'Hj. Siti Rahmawati', amount: 1050000, periodMonth: prevPeriod3, depositDate: `${prevPeriod3}-08`, method: 'transfer_bsi', referenceNo: 'BSI-SEED-001', note: 'Setoran awal 3 bulan', status: 'terverifikasi' },
      { id: 'dep-s2', memberId: 'mbr-lalu-hendra', memberName: 'Lalu Hendra Wijaya', amount: 1400000, periodMonth: prevPeriod3, depositDate: `${prevPeriod3}-09`, method: 'qris', referenceNo: 'QRIS-SEED-002', note: 'Setoran tabungan qurban', status: 'terverifikasi' },
      { id: 'dep-s3', memberId: 'mbr-ahmad-fauzi', memberName: 'H. Ahmad Fauzi', amount: 1600000, periodMonth: prevPeriod2, depositDate: `${prevPeriod2}-05`, method: 'transfer_bsi', referenceNo: 'BSI-SEED-003', note: 'Titipan tabungan keluarga', status: 'terverifikasi' },
      { id: 'dep-s4', memberId: 'mbr-baiq-nurul', memberName: 'Baiq Nurul Hidayah', amount: 1750000, periodMonth: prevPeriod2, depositDate: `${prevPeriod2}-07`, method: 'transfer_ntb', referenceNo: 'NTB-SEED-004', note: 'Transfer Bank NTB Syariah', status: 'terverifikasi' },
      { id: 'dep-s5', memberId: 'mbr-khairul-anwar', memberName: 'Khairul Anwar', amount: 2100000, periodMonth: prevPeriod1, depositDate: `${prevPeriod1}-06`, method: 'qris', referenceNo: 'QRIS-SEED-005', note: 'Cicilan kambing etawa', status: 'terverifikasi' },
      { id: 'dep-s6', memberId: 'mbr-ridwan-hakim', memberName: 'Ridwan Hakim', amount: 1400000, periodMonth: prevPeriod1, depositDate: `${prevPeriod1}-10`, method: 'ewallet', referenceNo: 'EWL-SEED-006', note: 'Setoran via DANA', status: 'terverifikasi' },
      { id: 'dep-s7', memberId: 'mbr-muhammad-zaki', memberName: 'Ust. Muhammad Zaki', amount: 1400000, periodMonth: prevPeriod1, depositDate: `${prevPeriod1}-09`, method: 'tunai', referenceNo: 'TNI-SEED-007', note: 'Disetor langsung ke bendahara', status: 'terverifikasi' },
      { id: 'dep-s8', memberId: 'mbr-marhamah', memberName: 'Hj. Marhamah', amount: 1750000, periodMonth: prevPeriod2, depositDate: `${prevPeriod2}-11`, method: 'tunai', referenceNo: 'TNI-SEED-008', note: 'Setoran tunai', status: 'terverifikasi' },
      { id: 'dep-s9', memberId: 'mbr-siti-rahma', memberName: 'Hj. Siti Rahmawati', amount: 700000, periodMonth: curPeriod, depositDate: today, method: 'qris', referenceNo: 'QRIS-SEED-009', note: 'Setoran bulan berjalan', status: 'terverifikasi' },
      { id: 'dep-s10', memberId: 'mbr-lalu-hendra', memberName: 'Lalu Hendra Wijaya', amount: 700000, periodMonth: curPeriod, depositDate: today, method: 'transfer_bsi', referenceNo: 'BSI-SEED-010', note: 'Transfer BSI bulan ini', status: 'terverifikasi' },
      { id: 'dep-s11', memberId: 'mbr-baiq-nurul', memberName: 'Baiq Nurul Hidayah', amount: 350000, periodMonth: curPeriod, depositDate: today, method: 'ewallet', referenceNo: 'EWL-SEED-011', note: 'Konfirmasi via GoPay', status: 'menunggu' },
    ];

    const savingsByMember = new Map<string, number>();
    depositsSeed.forEach((d) => {
      if (d.status === 'terverifikasi') {
        savingsByMember.set(d.memberId, (savingsByMember.get(d.memberId) ?? 0) + d.amount);
      }
    });

    const memberBatch = writeBatch(db);
    for (const m of memberSeeds) {
      memberBatch.set(doc(db, 'members', m.id), {
        fullName: m.fullName,
        familyGroup: m.familyGroup,
        relationLabel: m.relationLabel,
        monthlyTarget: m.monthlyTarget,
        lastQurbanYear: m.lastQurbanYear,
        hasQurbanLastYear: m.hasQurbanLastYear,
        totalVerifiedSavings: savingsByMember.get(m.id) ?? 0,
        isActive: true,
        linkedUid: '',
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      memberBatch.set(doc(db, 'members', m.id, 'private', 'contact'), {
        phone: m.phone,
        email: m.email,
        notes: m.notes,
        linkedUid: '',
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    }
    await memberBatch.commit();

    // 3. Livestock Catalog
    const livestockSeeds: Array<{
      id: string;
      name: string;
      type: LivestockType;
      breed: string;
      weightKg: number;
      price: number;
      slotCapacity: number;
      imageKey: LivestockImageKey;
      provider: string;
    }> = [
      {
        id: 'hwn-sapi-bali-1',
        name: 'Sapi Bali Kelompok A',
        type: 'sapi',
        breed: 'Sapi Bali Jantan Super',
        weightKg: 310,
        price: 21000000,
        slotCapacity: 7,
        imageKey: 'sapi_bali',
        provider: 'Peternak Lokal Wanasaba',
      },
      {
        id: 'hwn-sapi-limosin-1',
        name: 'Sapi Limosin Kelompok B',
        type: 'sapi',
        breed: 'Limousin Cross',
        weightKg: 420,
        price: 24500000,
        slotCapacity: 7,
        imageKey: 'sapi_limosin',
        provider: 'Kandang Barokah Pringgabaya',
      },
      {
        id: 'hwn-kambing-etawa-1',
        name: 'Kambing Etawa Jantan',
        type: 'kambing',
        breed: 'Peranakan Etawa',
        weightKg: 38,
        price: 3800000,
        slotCapacity: 1,
        imageKey: 'kambing_etawa',
        provider: 'Peternak Beak Daya',
      },
    ];

    const assetBatch = writeBatch(db);
    for (const h of livestockSeeds) {
      assetBatch.set(doc(db, 'livestock', h.id), {
        ...h,
        year: 2027,
        isAvailable: true,
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const d of depositsSeed) {
      assetBatch.set(doc(db, 'deposits', d.id), {
        ...d,
        recordedByUid: uid,
        verifiedByUid: d.status === 'terverifikasi' ? uid : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    assetBatch.set(doc(db, 'expenses', 'exp-seed-1'), {
      title: 'DP Pengikatan Sapi Bali Kelompok A',
      category: 'hewan',
      amount: 3000000,
      expenseDate: `${prevPeriod1}-18`,
      recipient: 'Peternak Lokal Wanasaba',
      note: 'Tanda jadi agar harga sapi tidak naik menjelang Idul Adha',
      isPublished: true,
      recordedByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await assetBatch.commit();

    // 4. Shahibul Qurban Assignments (prioritizing members who did NOT do Qurban last year)
    const shahibulBatch = writeBatch(db);
    const shahibulSeeds = [
      { id: 'shb-1', animalId: 'hwn-sapi-bali-1', animalName: 'Sapi Bali Kelompok A', animalType: 'sapi' as LivestockType, sharePrice: 3000000, memberId: 'mbr-siti-rahma', memberName: 'Hj. Siti Rahmawati', slotNumber: 1, priorYearQurban: false, status: 'ditetapkan' as ShahibulStatus, notes: 'Prioritas belum qurban tahun lalu' },
      { id: 'shb-2', animalId: 'hwn-sapi-bali-1', animalName: 'Sapi Bali Kelompok A', animalType: 'sapi' as LivestockType, sharePrice: 3000000, memberId: 'mbr-lalu-hendra', memberName: 'Lalu Hendra Wijaya', slotNumber: 2, priorYearQurban: false, status: 'ditetapkan' as ShahibulStatus, notes: 'Prioritas belum pernah berqurban' },
      { id: 'shb-3', animalId: 'hwn-sapi-bali-1', animalName: 'Sapi Bali Kelompok A', animalType: 'sapi' as LivestockType, sharePrice: 3000000, memberId: 'mbr-baiq-nurul', memberName: 'Baiq Nurul Hidayah', slotNumber: 3, priorYearQurban: false, status: 'direncanakan' as ShahibulStatus, notes: 'Prioritas belum qurban tahun lalu' },
      { id: 'shb-4', animalId: 'hwn-sapi-bali-1', animalName: 'Sapi Bali Kelompok A', animalType: 'sapi' as LivestockType, sharePrice: 3000000, memberId: 'mbr-ridwan-hakim', memberName: 'Ridwan Hakim', slotNumber: 4, priorYearQurban: false, status: 'direncanakan' as ShahibulStatus, notes: 'Terakhir berqurban 2023' },
      { id: 'shb-5', animalId: 'hwn-sapi-bali-1', animalName: 'Sapi Bali Kelompok A', animalType: 'sapi' as LivestockType, sharePrice: 3000000, memberId: 'mbr-marhamah', memberName: 'Hj. Marhamah', slotNumber: 5, priorYearQurban: false, status: 'ditetapkan' as ShahibulStatus, notes: 'Menunggu sisa pelunasan' },
      { id: 'shb-6', animalId: 'hwn-kambing-etawa-1', animalName: 'Kambing Etawa Jantan', animalType: 'kambing' as LivestockType, sharePrice: 3800000, memberId: 'mbr-khairul-anwar', memberName: 'Khairul Anwar', slotNumber: 1, priorYearQurban: false, status: 'direncanakan' as ShahibulStatus, notes: 'Qurban kambing perorangan' },
    ];
    for (const s of shahibulSeeds) {
      shahibulBatch.set(doc(db, 'shahibul', s.id), {
        ...s,
        year: 2027,
        isPublished: true,
        decidedByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    shahibulBatch.set(doc(db, 'reportLogs', 'rpt-seed-1'), {
      reportType: 'laporan_berkala',
      periodLabel: `Laporan Bulan ${prevPeriod1}`,
      channel: 'whatsapp_grup',
      recipientCount: 8,
      totalBalanceSnapshot: 8200000,
      summaryText: 'Rekapitulasi transparan tabungan Qurban keluarga besar Mushalla Al-Muttaqin telah dibagikan ke grup WhatsApp keluarga.',
      isPublished: true,
      sentByUid: uid,
      createdAt: serverTimestamp(),
    });
    await shahibulBatch.commit();

    // Also include historical Tahun 2026 (1447 H) records
    await seed2026ArchiveData(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedInitialMushallaData');
  }
}

// ---------- Historical Data: Tahun 2026 (1447 H) — 7 Nama Shahibul x Rp 2.500.000 ----------
export async function seed2026ArchiveData(uid: string): Promise<void> {
  try {
    // Clean up any older 2026 seed docs so only the 7 editable shahibul remain
    const oldIds: Array<[string, string]> = [
      ['livestock', 'hwn-2026-kambing-etawa'],
      ['shahibul', 'shb-2026-8'],
      ['deposits', 'dep-2026-8'],
      ['expenses', 'exp-2026-kambing'],
      ['expenses', 'exp-2026-ops'],
    ];
    for (const [col, id] of oldIds) {
      await deleteDoc(doc(db, col, id)).catch(() => {});
    }

    const sharePrice = 2_500_000;
    const totalPrice = sharePrice * 7; // 17.500.000

    // 1. 7 dedicated member records for 2026 so each name can be freely edited
    const memberBatch = writeBatch(db);
    const shahibulSlots = Array.from({ length: 7 }, (_, i) => {
      const slot = i + 1;
      return {
        memberId: `mbr-2026-${slot}`,
        depositId: `dep-2026-${slot}`,
        shahibulId: `shb-2026-${slot}`,
        slotNumber: slot,
        defaultName: `Shahibul ${slot} (2026)`,
      };
    });

    for (const item of shahibulSlots) {
      const mRef = doc(db, 'members', item.memberId);
      const existingM = await getDoc(mRef);
      if (!existingM.exists()) {
        memberBatch.set(mRef, {
          fullName: item.defaultName,
          familyGroup: 'Shahibul 2026 (1447 H)',
          relationLabel: `Peserta #${item.slotNumber}`,
          monthlyTarget: 0,
          lastQurbanYear: 2026,
          hasQurbanLastYear: true,
          totalVerifiedSavings: sharePrice,
          isActive: true,
          linkedUid: '',
          createdByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        memberBatch.set(doc(db, 'members', item.memberId, 'private', 'contact'), {
          phone: '',
          email: '',
          notes: `Shahibul Qurban 2026 (1447 H) · Bagian #${item.slotNumber} · Bisa diganti nama`,
          linkedUid: '',
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await memberBatch.commit();

    // 2. One Sapi 2026 animal holding 7 shahibul slots (7 x Rp 2.500.000 = Rp 17.500.000)
    await setDoc(doc(db, 'livestock', 'hwn-2026-sapi-bali'), {
      name: 'Sapi Qurban 2026 (1447 H)',
      type: 'sapi' as LivestockType,
      breed: 'Sapi Bali Jantan',
      weightKg: 290,
      price: totalPrice,
      slotCapacity: 7,
      imageKey: 'sapi_bali' as LivestockImageKey,
      provider: 'Peternak Lokal Wanasaba',
      year: 2026,
      isAvailable: true,
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 3. Verified deposit (Rp 2.500.000 each) + Shahibul assignment (status: ditetapkan)
    const recordBatch = writeBatch(db);
    for (const item of shahibulSlots) {
      const mSnap = await getDoc(doc(db, 'members', item.memberId));
      const currentName = mSnap.exists()
        ? String((mSnap.data() as { fullName?: string }).fullName || item.defaultName)
        : item.defaultName;

      recordBatch.set(doc(db, 'deposits', item.depositId), {
        memberId: item.memberId,
        memberName: currentName,
        amount: sharePrice,
        periodMonth: '2026-05',
        depositDate: `2026-05-0${item.slotNumber}`,
        method: 'tunai' as PaymentMethod,
        referenceNo: `AQUR-2026-0${item.slotNumber}`,
        note: 'Setoran penuh Shahibul Qurban 2026 (1447 H)',
        status: 'terverifikasi' as DepositStatus,
        recordedByUid: uid,
        verifiedByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      recordBatch.set(doc(db, 'shahibul', item.shahibulId), {
        year: 2026,
        animalId: 'hwn-2026-sapi-bali',
        animalName: 'Sapi Qurban 2026 (1447 H)',
        animalType: 'sapi' as LivestockType,
        sharePrice,
        memberId: item.memberId,
        memberName: currentName,
        slotNumber: item.slotNumber,
        priorYearQurban: false,
        status: 'ditetapkan' as ShahibulStatus,
        notes: 'Sudah setor Rp 2.500.000 · Bisa diganti nama',
        isPublished: true,
        decidedByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 4. Matching animal purchase expense (Rp 17.500.000)
    recordBatch.set(doc(db, 'expenses', 'exp-2026-sapi'), {
      title: 'Pembelian Sapi Qurban 2026 (7 Shahibul)',
      category: 'hewan' as ExpenseCategory,
      amount: totalPrice,
      expenseDate: '2026-05-20',
      recipient: 'Peternak Lokal Wanasaba',
      note: '7 shahibul × Rp 2.500.000 = Rp 17.500.000 (Idul Adha 1447 H)',
      isPublished: true,
      recordedByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 5. Summary Report Log for 2026
    recordBatch.set(doc(db, 'reportLogs', 'rpt-2026-final'), {
      reportType: 'laporan_berkala',
      periodLabel: 'Rekap Shahibul Qurban 2026 (1447 H)',
      channel: 'whatsapp_grup',
      recipientCount: 7,
      totalBalanceSnapshot: 0,
      summaryText: 'Data Tahun 2026 (1447 H): 7 nama shahibul qurban ditetapkan pada 1 ekor Sapi Qurban 2026 dengan setoran masing-masing Rp 2.500.000 (total Rp 17.500.000).',
      isPublished: true,
      sentByUid: uid,
      createdAt: serverTimestamp(),
    });

    await recordBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed2026ArchiveData');
  }
}

// Rename a Shahibul Qurban member everywhere (members, shahibul, and deposits) atomically
export async function renameShahibulMember(assignment: ShahibulRecord, rawNewName: string): Promise<void> {
  const newName = clampStr(rawNewName, 100);
  if (newName.length < 2) {
    throw new Error('Nama minimal 2 karakter.');
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'shahibul', assignment.id), {
      memberName: newName,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'members', assignment.memberId), {
      fullName: newName,
      updatedAt: serverTimestamp(),
    });

    // Sync memberName in related deposits & memberUsages
    const [depSnap, usageSnap] = await Promise.all([
      getDocs(query(collection(db, 'deposits'), where('memberId', '==', assignment.memberId), limit(50))),
      getDocs(query(collection(db, 'memberUsages'), where('memberId', '==', assignment.memberId), limit(50))),
    ]);
    depSnap.docs.forEach((d) => {
      batch.update(d.ref, {
        memberName: newName,
        updatedAt: serverTimestamp(),
      });
    });
    usageSnap.docs.forEach((u) => {
      batch.update(u.ref, {
        memberName: newName,
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shahibul/${assignment.id}`);
  }
}

// ---------- Member Usages / Balance Deductions ----------
export async function fetchMemberUsages(isAdmin: boolean): Promise<MemberUsageRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'memberUsages'), limit(200))
      : query(collection(db, 'memberUsages'), where('isPublished', '==', true), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MemberUsageRecord, 'id'>) }))
      .sort((a, b) => b.usageDate.localeCompare(a.usageDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'memberUsages');
  }
}

export interface CreateMemberUsageInput {
  memberId: string;
  memberName: string;
  amount: number;
  usageDate: string;
  category: MemberUsageCategory;
  note: string;
}

export async function createMemberUsage(input: CreateMemberUsageInput, uid: string): Promise<string> {
  const id = makeSafeId('usg');
  try {
    await setDoc(doc(db, 'memberUsages', id), {
      memberId: input.memberId,
      memberName: clampStr(input.memberName, 100),
      amount: Math.min(500_000_000, Math.max(1000, Math.round(Number(input.amount) || 0))),
      usageDate: clampStr(input.usageDate, 10),
      category: input.category,
      note: clampStr(input.note, 240),
      isPublished: true,
      recordedByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `memberUsages/${id}`);
  }
}

export async function removeMemberUsage(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'memberUsages', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `memberUsages/${id}`);
  }
}

// ---------- Public Landing Summary (Non-PII) ----------
function sanitizeEntryPart(val: string, maxLen: number): string {
  return String(val ?? '')
    .replace(/[|\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function serializePublicShahibulEntries(items: PublicShahibulItem[]): string {
  const lines: string[] = [];
  let totalLen = 0;
  for (const item of items) {
    const status: ShahibulStatus =
      item.status === 'lunas' || item.status === 'ditetapkan' ? item.status : 'direncanakan';
    const line = `${sanitizeEntryPart(item.name, 60)}|${sanitizeEntryPart(item.animalName, 60)}|${status}`;
    const nextLen = totalLen + (lines.length > 0 ? 1 : 0) + line.length;
    if (nextLen > 2950) break;
    lines.push(line);
    totalLen = nextLen;
  }
  return lines.join('\n');
}

export function parsePublicShahibulEntries(raw: string): PublicShahibulItem[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name = '', animalName = '', statusRaw = 'direncanakan'] = line.split('|');
      const status: ShahibulStatus =
        statusRaw === 'lunas' || statusRaw === 'ditetapkan' ? statusRaw : 'direncanakan';
      return { name: name.trim(), animalName: animalName.trim(), status };
    })
    .filter((item) => item.name.length > 0);
}

export async function fetchPublicSummary(): Promise<PublicSummaryRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'publicSummary', 'current'));
    if (!snap.exists()) return null;
    return snap.data() as PublicSummaryRecord;
  } catch {
    return null;
  }
}

export interface PublicTransparencyData {
  summary: PublicSummaryRecord | null;
  livestock: LivestockRecord[];
  shahibul: ShahibulRecord[];
  verifiedDeposits: DepositRecord[];
}

export async function fetchPublicTransparencyData(): Promise<PublicTransparencyData> {
  const [summaryRes, livestockRes, shahibulRes, depositsRes] = await Promise.allSettled([
    getDoc(doc(db, 'publicSummary', 'current')),
    getDocs(query(collection(db, 'livestock'), where('isAvailable', '==', true), limit(50))),
    getDocs(query(collection(db, 'shahibul'), where('isPublished', '==', true), limit(150))),
    getDocs(query(collection(db, 'deposits'), where('status', '==', 'terverifikasi'), limit(300))),
  ]);

  const summary =
    summaryRes.status === 'fulfilled' && summaryRes.value.exists()
      ? (summaryRes.value.data() as PublicSummaryRecord)
      : null;

  const livestock =
    livestockRes.status === 'fulfilled'
      ? livestockRes.value.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<LivestockRecord, 'id'>) }))
          .sort((a, b) => a.name.localeCompare(b.name, 'id'))
      : [];

  const shahibul =
    shahibulRes.status === 'fulfilled'
      ? shahibulRes.value.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ShahibulRecord, 'id'>) }))
          .sort(
            (a, b) =>
              a.animalName.localeCompare(b.animalName, 'id') || a.slotNumber - b.slotNumber,
          )
      : [];

  const verifiedDeposits =
    depositsRes.status === 'fulfilled'
      ? depositsRes.value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DepositRecord, 'id'>) }))
      : [];

  return { summary, livestock, shahibul, verifiedDeposits };
}

export interface SyncPublicSummaryInput {
  settings: AppSettings;
  totalCollected: number;
  netBalance: number;
  upcomingShahibul: ShahibulRecord[];
}

export async function syncPublicSummary(
  input: SyncPublicSummaryInput,
  uid: string,
): Promise<void> {
  const ref = doc(db, 'publicSummary', 'current');
  const published = input.upcomingShahibul
    .filter((s) => s.isPublished)
    .sort((a, b) => a.animalName.localeCompare(b.animalName, 'id') || a.slotNumber - b.slotNumber);

  const entries = serializePublicShahibulEntries(
    published.map((s) => ({
      name: s.memberName,
      animalName: s.animalName,
      status: s.status,
    })),
  );

  const payload = {
    organizationName: clampStr(input.settings.organizationName || DEFAULT_SETTINGS.organizationName, 120),
    location: clampStr(input.settings.location || DEFAULT_SETTINGS.location, 160),
    chairmanName: clampStr(CHAIRMAN_NAME, 100),
    activeYear: Math.min(2050, Math.max(2024, Math.round(Number(input.settings.activeYear) || 2027))),
    hijriYear: clampStr(input.settings.hijriYear || DEFAULT_SETTINGS.hijriYear, 20),
    totalCollected: Math.min(5_000_000_000, Math.max(0, Math.round(Number(input.totalCollected) || 0))),
    targetTotalFund: Math.min(5_000_000_000, Math.max(0, Math.round(Number(input.settings.targetTotalFund) || 0))),
    netBalance: Math.min(5_000_000_000, Math.max(-1_000_000_000, Math.round(Number(input.netBalance) || 0))),
    shahibulCount: Math.min(200, Math.max(0, published.length)),
    shahibulEntries: entries,
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    console.warn('Gagal menyinkronkan ringkasan publik:', error);
  }
}

// ---------- Admin / Pengurus / Pengawas User Management ----------
export async function fetchCurrentAdminRole(uid: string): Promise<AdminUserRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<AdminUserRecord, 'id'>) };
  } catch {
    return null;
  }
}

export async function fetchAdminUsers(): Promise<AdminUserRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AdminUserRecord, 'id'>) }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export interface SaveAdminUserInput {
  uid: string;
  displayName: string;
  username: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  isExisting: boolean;
}

export async function saveAdminUser(input: SaveAdminUserInput): Promise<void> {
  const safeUid = input.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeUid) throw new Error('UID pengguna tidak valid.');
  const safeUsername = input.username
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 32);

  try {
    if (input.isExisting) {
      await updateDoc(doc(db, 'admins', safeUid), {
        displayName: clampStr(input.displayName, 100),
        username: safeUsername,
        email: clampStr(input.email.toLowerCase(), 120),
        role: input.role,
        isActive: Boolean(input.isActive),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'admins', safeUid), {
        uid: safeUid,
        displayName: clampStr(input.displayName, 100),
        username: safeUsername,
        email: clampStr(input.email.toLowerCase(), 120),
        role: input.role,
        isActive: Boolean(input.isActive),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      input.isExisting ? OperationType.UPDATE : OperationType.CREATE,
      `admins/${safeUid}`,
    );
  }
}

export async function removeAdminUser(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${uid}`);
  }
}

export async function seedDefaultAdminRoster(): Promise<number> {
  let created = 0;
  for (const item of INITIAL_ADMIN_ROSTER) {
    const ref = doc(db, 'admins', item.uid);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          uid: item.uid,
          displayName: clampStr(item.displayName, 100),
          username: item.username,
          email: clampStr(item.email.toLowerCase(), 120),
          role: item.role,
          isActive: item.isActive,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        created += 1;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `admins/${item.uid}`);
    }
  }
  return created;
}
