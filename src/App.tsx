import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  LayoutDashboard,
  Users,
  Wallet,
  Award,
  FileText,
  Settings,
  LogOut,
  Plus,
  Loader2,
  CheckCircle2,
  RefreshCw,
  MailCheck,
} from 'lucide-react';
import {
  auth,
  refreshCurrentUserToken,
  sendCurrentUserVerificationEmail,
  testConnection,
} from './lib/firebase';
import {
  fetchCurrentAdminRole,
  fetchDeposits,
  fetchExpenses,
  fetchLivestock,
  fetchMemberPrivateContact,
  fetchMembers,
  fetchMemberUsages,
  fetchReportLogs,
  fetchSettings,
  fetchShahibul,
  removeDeposit,
  removeLivestock,
  removeMember,
  removeMemberUsage,
  removeShahibul,
  renameShahibulMember,
  saveSettings,
  seed2026ArchiveData,
  seedInitialMushallaData,
  syncPublicSummary,
  updateDepositStatus,
  updateGroupIuran,
  updateShahibulSharePrice,
  updateShahibulStatus,
} from './lib/dataService';
import { computeAllMemberBalances } from './lib/balances';
import { getQurbanSeasonYear } from './lib/format';
import {
  ADMIN_EMAIL,
  DEFAULT_SETTINGS,
  type AppSettings,
  type AppTab,
  type DepositRecord,
  type DepositStatus,
  type ExpenseRecord,
  type LivestockRecord,
  type MemberPrivateContact,
  type MemberRecord,
  type MemberUsageRecord,
  type PaymentMethod,
  type ReportLogRecord,
  type ShahibulRecord,
  type ShahibulStatus,
  type UserRole,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { DepositModal } from './components/DepositModal';
import { MemberModal } from './components/MemberModal';
import { LivestockModal } from './components/LivestockModal';
import { ShahibulModal } from './components/ShahibulModal';
import { BalanceAdjustModal } from './components/BalanceAdjustModal';
import { ReceiptModal, type ReceiptPayload } from './components/ReceiptModal';
import { DashboardView } from './views/DashboardView';
import { MembersView } from './views/MembersView';
import { DepositsView } from './views/DepositsView';
import { ShahibulView } from './views/ShahibulView';
import { ReportsView } from './views/ReportsView';
import { SettingsView } from './views/SettingsView';

const NAV_ITEMS: Array<{ id: AppTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'ringkasan', label: 'Ringkasan', shortLabel: 'Beranda', icon: LayoutDashboard },
  { id: 'anggota', label: 'Anggota & Saldo', shortLabel: 'Anggota', icon: Users },
  { id: 'setoran', label: 'Setoran & QRIS', shortLabel: 'Setoran', icon: Wallet },
  { id: 'shahibul', label: 'Panitia Qurban', shortLabel: 'Panitia', icon: Award },
  { id: 'laporan', label: 'Laporan & WA', shortLabel: 'Laporan', icon: FileText },
  { id: 'pengaturan', label: 'Pengaturan', shortLabel: 'Atur', icon: Settings },
];

function AQurApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('ringkasan');
  const [committeeFocusYear, setCommitteeFocusYear] = useState<number | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seeding2026, setSeeding2026] = useState(false);
  const [settingsExist, setSettingsExist] = useState(false);
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_SETTINGS, updatedByUid: '' });
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [contacts, setContacts] = useState<Record<string, MemberPrivateContact>>({});
  const [livestock, setLivestock] = useState<LivestockRecord[]>([]);
  const [shahibul, setShahibul] = useState<ShahibulRecord[]>([]);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [reportLogs, setReportLogs] = useState<ReportLogRecord[]>([]);
  const [memberUsages, setMemberUsages] = useState<MemberUsageRecord[]>([]);

  // Modal states
  const [depositModalOpen, setDepositModalOpen] = useState(false);
  const [depositInitialMember, setDepositInitialMember] = useState<string | undefined>(undefined);
  const [depositInitialMethod, setDepositInitialMethod] = useState<PaymentMethod>('qris');

  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberRecord | null>(null);

  const [livestockModalOpen, setLivestockModalOpen] = useState(false);
  const [editingLivestock, setEditingLivestock] = useState<LivestockRecord | null>(null);

  const [shahibulModalOpen, setShahibulModalOpen] = useState(false);
  const [initialAnimalId, setInitialAnimalId] = useState<string | undefined>(undefined);
  const [initialShahibulMemberId, setInitialShahibulMemberId] = useState<string | undefined>(undefined);

  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<{ member: MemberRecord; availableBalance: number } | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<ReceiptPayload | null>(null);

  // Confirm delete dialog
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; action: () => Promise<void> } | null>(null);

  // Toast & email verification state
  const [verifiedTick, setVerifiedTick] = useState(0);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const [currentRole, setCurrentRole] = useState<UserRole | null>(null);

  const isPrimarySuperAdmin = Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  );
  const isSuperAdmin = Boolean(
    isPrimarySuperAdmin || (user && user.emailVerified && currentRole === 'superadmin'),
  );
  const isAdmin = Boolean(
    isSuperAdmin ||
      (user &&
        user.emailVerified &&
        currentRole &&
        ['pengurus', 'ketua', 'bendahara', 'sekretaris'].includes(currentRole)),
  );

  const memberBalances = useMemo(
    () => computeAllMemberBalances(members, deposits, shahibul, memberUsages),
    [members, deposits, shahibul, memberUsages],
  );

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (current) => {
      setUser(current);
      if (current && current.emailVerified) {
        void fetchCurrentAdminRole(current.uid).then((rec) => {
          setCurrentRole(rec && rec.isActive !== false ? rec.role : null);
        });
      } else {
        setCurrentRole(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadAll = useCallback(async () => {
    if (!user || !user.emailVerified) return;
    setLoadingData(true);
    try {
      const [s, m, h, sh, dep, exp, logs, usages] = await Promise.all([
        fetchSettings(),
        fetchMembers(isAdmin),
        fetchLivestock(isAdmin),
        fetchShahibul(isAdmin),
        fetchDeposits(isAdmin, user.uid),
        fetchExpenses(isAdmin),
        fetchReportLogs(isAdmin),
        fetchMemberUsages(isAdmin),
      ]);
      let activeSettings: AppSettings;
      if (s) {
        const needsDefaultLocation = s.location === 'Beak Daya, Wanasaba, Lombok Timur, NTB';
        const needsDefaultManager = s.treasurerName === 'H. Ahmad Fauzi (Bendahara AQur)';
        if (isAdmin && (needsDefaultLocation || needsDefaultManager)) {
          const upgraded = {
            ...s,
            location: needsDefaultLocation ? DEFAULT_SETTINGS.location : s.location,
            treasurerName: needsDefaultManager ? DEFAULT_SETTINGS.treasurerName : s.treasurerName,
          };
          activeSettings = upgraded;
          void saveSettings(upgraded, user.uid, true);
        } else {
          activeSettings = s;
        }
        setSettings(activeSettings);
        setSettingsExist(true);
      } else {
        activeSettings = { ...DEFAULT_SETTINGS, updatedByUid: '' };
        setSettings(activeSettings);
        if (isAdmin) {
          void saveSettings(DEFAULT_SETTINGS, user.uid, false).then(() => setSettingsExist(true));
        } else {
          setSettingsExist(false);
        }
      }
      setMembers(m);
      setLivestock(h);
      setShahibul(sh);
      setDeposits(dep);
      setExpenses(exp);
      setReportLogs(logs);
      setMemberUsages(usages);

      if (isAdmin) {
        const targetYear = activeSettings.activeYear || 2027;
        const seasonCollected = dep
          .filter((d) => d.status === 'terverifikasi' && getQurbanSeasonYear(d.periodMonth) === targetYear)
          .reduce((acc, d) => acc + d.amount, 0);
        const seasonExpenses = exp
          .filter((e) => getQurbanSeasonYear(e.expenseDate) === targetYear)
          .reduce((acc, e) => acc + e.amount, 0);
        const upcomingShahibul = sh.filter((item) => item.year === targetYear);
        void syncPublicSummary(
          {
            settings: activeSettings,
            totalCollected: seasonCollected,
            netBalance: seasonCollected - seasonExpenses,
            upcomingShahibul,
          },
          user.uid,
        );
      }

      if (isAdmin && m.length > 0) {
        const entries = await Promise.all(
          m.map(async (member) => [member.id, await fetchMemberPrivateContact(member.id)] as const),
        );
        const contactMap: Record<string, MemberPrivateContact> = {};
        entries.forEach(([id, c]) => {
          if (c) contactMap[id] = c;
        });
        setContacts(contactMap);
      } else {
        setContacts({});
      }
    } catch (err) {
      console.error(err);
      showToast('Sebagian data gagal dimuat. Silakan coba segarkan.');
    } finally {
      setLoadingData(false);
    }
  }, [user, isAdmin, showToast]);

  useEffect(() => {
    if (authReady && user && user.emailVerified) {
      void loadAll();
    }
  }, [authReady, user, verifiedTick, loadAll]);

  const handleSeedData = async () => {
    if (!user || !isAdmin) return;
    setSeeding(true);
    try {
      await seedInitialMushallaData(user.uid);
      await loadAll();
      showToast('Data awal 2026 (1447 H) & 2027 (1448 H) berhasil dimuat.');
    } catch {
      showToast('Gagal memuat data awal.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSeed2026Data = async () => {
    if (!user || !isAdmin) return;
    setSeeding2026(true);
    try {
      await seed2026ArchiveData(user.uid);
      await loadAll();
      showToast('Arsip data Tahun 2026 (1447 H) berhasil ditambahkan.');
    } catch {
      showToast('Gagal memuat arsip Tahun 2026.');
    } finally {
      setSeeding2026(false);
    }
  };

  const handleVerifyDeposit = async (dep: DepositRecord, status: DepositStatus) => {
    if (!user || !isAdmin) return;
    try {
      await updateDepositStatus(dep, status, user.uid);
      await loadAll();
      showToast(
        status === 'terverifikasi'
          ? `Setoran ${dep.memberName} berhasil diverifikasi.`
          : `Setoran ${dep.memberName} ditandai ditolak.`,
      );
    } catch {
      showToast('Gagal memperbarui status setoran.');
    }
  };

  const handleUpdateShahibulStatus = async (id: string, status: ShahibulStatus) => {
    if (!isAdmin) return;
    try {
      await updateShahibulStatus(id, status);
      await loadAll();
      showToast(
        status === 'ditetapkan' || status === 'lunas'
          ? 'Status diperbarui. Saldo anggota otomatis terpotong sesuai iuran.'
          : 'Status kembali ke Rencana. Saldo anggota otomatis dipulihkan.',
      );
    } catch {
      showToast('Gagal memperbarui status pengurban.');
    }
  };

  const handleUpdateSharePrice = async (record: ShahibulRecord, newPrice: number) => {
    if (!isAdmin) return;
    try {
      await updateShahibulSharePrice(record.id, newPrice);
      await loadAll();
      showToast(`Iuran ${record.memberName} diperbarui menjadi Rp ${newPrice.toLocaleString('id-ID')}.`);
    } catch {
      showToast('Gagal memperbarui nominal iuran pengurban.');
    }
  };

  const handleUpdateGroupIuran = async (animal: LivestockRecord, iuranPerPerson: number) => {
    if (!isAdmin) return;
    try {
      await updateGroupIuran(animal, iuranPerPerson);
      await loadAll();
      showToast(
        `Iuran kelompok "${animal.name}" diubah menjadi Rp ${iuranPerPerson.toLocaleString('id-ID')}/pengurban.`,
      );
    } catch {
      showToast('Gagal memperbarui iuran kelompok.');
    }
  };

  const handleRenameShahibul = async (record: ShahibulRecord, newName: string) => {
    if (!isAdmin) return;
    try {
      await renameShahibulMember(record, newName);
      await loadAll();
      showToast(`Nama pengurban diubah menjadi "${newName}".`);
    } catch {
      showToast('Gagal mengganti nama pengurban.');
    }
  };

  const openAssignModal = (animalId?: string, memberId?: string) => {
    setInitialAnimalId(animalId);
    setInitialShahibulMemberId(memberId);
    setShahibulModalOpen(true);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F5] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-[#0F5132]">
          <Loader2 className="w-7 h-7 animate-spin" />
          <p className="text-sm font-medium text-[#526259]">Menyiapkan AQur...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  if (!user.emailVerified) {
    const handleSendVerify = async () => {
      setSendingVerify(true);
      setVerifyMessage('');
      try {
        await sendCurrentUserVerificationEmail();
        setVerifyMessage(
          `Tautan verifikasi sudah dikirim ke ${user.email}. Buka email tersebut, klik tautannya, lalu tekan tombol "Saya Sudah Verifikasi".`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('too-many-requests')) {
          setVerifyMessage(
            'Tautan verifikasi baru saja dikirim. Periksa kotak masuk atau folder Spam Anda.',
          );
        } else {
          setVerifyMessage('Gagal mengirim email verifikasi. Coba beberapa saat lagi.');
        }
      } finally {
        setSendingVerify(false);
      }
    };

    const handleCheckVerified = async () => {
      setCheckingVerify(true);
      setVerifyMessage('');
      try {
        const verified = await refreshCurrentUserToken();
        if (verified && auth.currentUser) {
          const rec = await fetchCurrentAdminRole(auth.currentUser.uid);
          setCurrentRole(rec && rec.isActive !== false ? rec.role : null);
          setVerifiedTick((prev) => prev + 1);
          showToast('Email berhasil diverifikasi. Selamat datang di AQur!');
        } else {
          setVerifyMessage(
            'Status email masih belum terverifikasi. Pastikan Anda sudah mengklik tautan di dalam email, lalu tekan tombol ini lagi.',
          );
        }
      } catch {
        setVerifyMessage('Gagal memeriksa status verifikasi. Silakan coba lagi.');
      } finally {
        setCheckingVerify(false);
      }
    };

    return (
      <div className="min-h-screen bg-[#F6F7F5] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#DFE4E0] rounded-2xl p-8 space-y-5">
          <div className="w-12 h-12 rounded-xl bg-[#E8F2EC] text-[#0F5132] flex items-center justify-center">
            <MailCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#0F5132]">Satu Langkah Lagi</p>
            <h1 className="mt-1 text-xl font-bold text-[#17211C] tracking-tight">
              Verifikasi Email Akun Anda
            </h1>
            <p className="mt-2 text-sm text-[#526259] leading-relaxed">
              Setelah menghubungkan kata sandi ke akun{' '}
              <strong className="text-[#17211C]">{user.email}</strong>, Firebase meminta verifikasi
              email satu kali sebelum membuka akses penuh database qurban.
            </p>
          </div>

          {verifyMessage ? (
            <p className="text-xs text-[#0F5132] bg-[#E8F2EC] border border-[#B8DEC6] rounded-lg px-3.5 py-2.5 leading-relaxed">
              {verifyMessage}
            </p>
          ) : null}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={sendingVerify}
              onClick={() => void handleSendVerify()}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
            >
              {sendingVerify ? <Loader2 className="w-4 h-4 animate-spin" /> : <MailCheck className="w-4 h-4" />}
              Kirim Email Verifikasi
            </button>
            <button
              type="button"
              disabled={checkingVerify}
              onClick={() => void handleCheckVerified()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0F5132] bg-[#E8F2EC] hover:bg-[#DCEBE1] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
            >
              {checkingVerify ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Saya Sudah Verifikasi
            </button>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="w-full py-2 text-xs font-medium text-[#526259] hover:text-[#B42318] transition-colors cursor-pointer"
            >
              Keluar & Kembali ke Halaman Awal
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab);

  const receiptMemberId = activeReceipt
    ? activeReceipt.kind === 'setoran'
      ? activeReceipt.deposit.memberId
      : activeReceipt.kind === 'pembayaran_shahibul'
        ? activeReceipt.shahibul.memberId
        : activeReceipt.usage.memberId
    : null;
  const receiptMember = receiptMemberId ? members.find((m) => m.id === receiptMemberId) ?? null : null;
  const receiptBalance = receiptMemberId ? memberBalances.get(receiptMemberId) ?? null : null;
  const receiptPhone = receiptMemberId ? contacts[receiptMemberId]?.phone : undefined;

  return (
    <>
    <div className="min-h-screen bg-[#F6F7F5] flex app-shell-root">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#DFE4E0] z-30 no-print">
        <div className="px-6 py-5 border-b border-[#DFE4E0]">
          <span className="text-xl font-bold tracking-tight text-[#0F5132] block">AQur</span>
          <span className="text-xs text-[#526259] block mt-0.5 truncate">{settings.organizationName}</span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'shahibul') setCommitteeFocusYear(settings.activeYear);
                  setActiveTab(item.id);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#E8F2EC] text-[#0F5132] font-semibold'
                    : 'text-[#526259] hover:bg-[#F6F7F5] hover:text-[#17211C]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#DFE4E0]">
          <div className="mb-3 px-2">
            <p className="text-xs font-semibold text-[#17211C] truncate">{user.displayName || 'Anggota AQur'}</p>
            <p className="text-[11px] text-[#526259] truncate">
              {isSuperAdmin
                ? 'Superadmin'
                : isAdmin
                  ? 'Pengurus'
                  : currentRole === 'pengawas'
                    ? 'Pengawas (Audit)'
                    : 'Anggota Keluarga'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#526259] hover:bg-[#FEF3F2] hover:text-[#B42318] rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Keluar Akun
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen w-full overflow-x-hidden">
        {/* Top Bar (compact <= 60px for 15% mobile sticky cap) */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur-sm border-b border-[#DFE4E0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden text-lg font-bold tracking-tight text-[#0F5132] whitespace-nowrap shrink-0">
              AQur
            </span>
            <span className="hidden lg:inline text-sm font-medium text-[#526259] whitespace-nowrap shrink-0">
              {settings.organizationName}
            </span>
            <span className="text-[#DFE4E0] hidden sm:inline">/</span>
            <span className="text-sm font-semibold text-[#17211C] truncate">{activeNav?.label}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loadingData}
              title="Segarkan data"
              className="p-2 text-[#526259] hover:bg-[#EDF1EE] rounded-lg transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                setDepositInitialMember(undefined);
                setDepositInitialMethod('qris');
                setDepositModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Catat Setoran</span>
              <span className="sm:hidden">Setor</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 max-w-[1280px] w-full mx-auto">
          {loadingData && members.length === 0 ? (
            <div className="space-y-4">
              <div className="h-44 rounded-2xl bg-[#E9EDE9] animate-pulse" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 rounded-xl bg-[#E9EDE9] animate-pulse" />
                ))}
              </div>
              <div className="h-72 rounded-xl bg-[#E9EDE9] animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'ringkasan' && (
                <DashboardView
                  settings={settings}
                  members={members}
                  deposits={deposits}
                  expenses={expenses}
                  livestock={livestock}
                  shahibul={shahibul}
                  memberUsages={memberUsages}
                  isAdmin={isAdmin}
                  onNavigate={(tab) => {
                    if (tab === 'shahibul') setCommitteeFocusYear(settings.activeYear);
                    setActiveTab(tab);
                  }}
                  onOpenDeposit={() => {
                    setDepositInitialMember(undefined);
                    setDepositInitialMethod('qris');
                    setDepositModalOpen(true);
                  }}
                  onSeedData={() => void handleSeedData()}
                  onSeed2026={() => void handleSeed2026Data()}
                  seeding={seeding}
                  seeding2026={seeding2026}
                />
              )}

              {activeTab === 'anggota' && (
                <MembersView
                  settings={settings}
                  members={members}
                  contacts={contacts}
                  deposits={deposits}
                  shahibul={shahibul}
                  memberUsages={memberUsages}
                  isAdmin={isAdmin}
                  onAddMember={() => {
                    setEditingMember(null);
                    setMemberModalOpen(true);
                  }}
                  onEditMember={(m) => {
                    setEditingMember(m);
                    setMemberModalOpen(true);
                  }}
                  onDeleteMember={(m) =>
                    setConfirmState({
                      title: 'Hapus Anggota',
                      message: `Hapus data anggota "${m.fullName}" beserta kontak privatnya?`,
                      action: async () => {
                        await removeMember(m.id);
                        await loadAll();
                        showToast(`Anggota ${m.fullName} dihapus.`);
                      },
                    })
                  }
                  onQuickDeposit={(memberId) => {
                    setDepositInitialMember(memberId);
                    setDepositInitialMethod('qris');
                    setDepositModalOpen(true);
                  }}
                  onAdjustBalance={(member, availableBalance) => {
                    setAdjustTarget({ member, availableBalance });
                    setAdjustModalOpen(true);
                  }}
                  onAssignShahibul={(memberId) => openAssignModal(undefined, memberId)}
                  onDeleteUsage={(u) =>
                    setConfirmState({
                      title: 'Hapus Pengurangan Dana',
                      message: `Hapus catatan pengurangan dana "${u.memberName}" sejumlah Rp ${u.amount.toLocaleString('id-ID')}? Saldo anggota akan otomatis bertambah kembali.`,
                      action: async () => {
                        await removeMemberUsage(u.id);
                        await loadAll();
                        showToast(`Pengurangan dana ${u.memberName} dibatalkan.`);
                      },
                    })
                  }
                  onOpenShahibulReceipt={(s) => setActiveReceipt({ kind: 'pembayaran_shahibul', shahibul: s })}
                  onOpenUsageReceipt={(u) => setActiveReceipt({ kind: 'pembayaran_usage', usage: u })}
                />
              )}

              {activeTab === 'setoran' && (
                <DepositsView
                  settings={settings}
                  deposits={deposits}
                  isAdmin={isAdmin}
                  onOpenDeposit={(method) => {
                    setDepositInitialMember(undefined);
                    setDepositInitialMethod(method ?? 'qris');
                    setDepositModalOpen(true);
                  }}
                  onVerify={(dep, st) => void handleVerifyDeposit(dep, st)}
                  onDelete={(dep) =>
                    setConfirmState({
                      title: 'Hapus Setoran',
                      message: `Hapus catatan setoran "${dep.memberName}" sejumlah Rp ${dep.amount.toLocaleString('id-ID')}?`,
                      action: async () => {
                        await removeDeposit(dep);
                        await loadAll();
                        showToast('Catatan setoran dihapus.');
                      },
                    })
                  }
                  onOpenReceipt={(dep) => setActiveReceipt({ kind: 'setoran', deposit: dep })}
                />
              )}

              {activeTab === 'shahibul' && (
                <ShahibulView
                  settings={settings}
                  livestock={livestock}
                  shahibul={shahibul}
                  members={members}
                  deposits={deposits}
                  memberUsages={memberUsages}
                  isAdmin={isAdmin}
                  focusYear={committeeFocusYear}
                  onAddLivestock={() => {
                    setEditingLivestock(null);
                    setLivestockModalOpen(true);
                  }}
                  onEditLivestock={(a) => {
                    setEditingLivestock(a);
                    setLivestockModalOpen(true);
                  }}
                  onDeleteLivestock={(a) =>
                    setConfirmState({
                      title: 'Hapus Kelompok Hewan Qurban',
                      message: `Hapus "${a.name}" dari daftar kelompok hewan qurban?`,
                      action: async () => {
                        await removeLivestock(a.id);
                        await loadAll();
                        showToast(`Kelompok ${a.name} dihapus.`);
                      },
                    })
                  }
                  onOpenAssign={(animalId, memberId) => openAssignModal(animalId, memberId)}
                  onUpdateStatus={(id, st) => void handleUpdateShahibulStatus(id, st)}
                  onUpdateSharePrice={handleUpdateSharePrice}
                  onUpdateGroupIuran={handleUpdateGroupIuran}
                  onRenameShahibul={handleRenameShahibul}
                  onDeleteAssignment={(s) =>
                    setConfirmState({
                      title: 'Batalkan Penetapan Pengurban',
                      message: `Batalkan penetapan "${s.memberName}" dari ${s.animalName}? Saldo anggota akan otomatis dikembalikan.`,
                      action: async () => {
                        await removeShahibul(s.id);
                        await loadAll();
                        showToast('Penetapan pengurban dibatalkan dan saldo dikembalikan.');
                      },
                    })
                  }
                  onOpenReceipt={(s) => setActiveReceipt({ kind: 'pembayaran_shahibul', shahibul: s })}
                  onSeed2026={() => void handleSeed2026Data()}
                  seeding2026={seeding2026}
                />
              )}

              {activeTab === 'laporan' && (
                <ReportsView
                  settings={settings}
                  members={members}
                  contacts={contacts}
                  deposits={deposits}
                  expenses={expenses}
                  shahibul={shahibul}
                  reportLogs={reportLogs}
                  isAdmin={isAdmin}
                  userUid={user.uid}
                  onRefresh={loadAll}
                  onToast={showToast}
                />
              )}

              {activeTab === 'pengaturan' && (
                <SettingsView
                  settings={settings}
                  settingsExist={settingsExist}
                  isAdmin={isAdmin}
                  isSuperAdmin={isSuperAdmin}
                  userUid={user.uid}
                  onSaved={loadAll}
                  onToast={showToast}
                />
              )}
            </>
          )}
        </main>

        {/* Mobile Bottom Navigation (compact 56px) */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 h-14 bg-white border-t border-[#DFE4E0] z-30 flex items-center justify-around px-1 no-print">
          {NAV_ITEMS.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'shahibul') setCommitteeFocusYear(settings.activeYear);
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[10px] font-medium transition-colors ${
                  isActive ? 'text-[#0F5132] font-semibold' : 'text-[#526259]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="truncate">{item.shortLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setActiveTab('pengaturan')}
            className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[10px] font-medium transition-colors ${
              activeTab === 'pengaturan' ? 'text-[#0F5132] font-semibold' : 'text-[#526259]'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Atur</span>
          </button>
        </nav>
      </div>

      {/* Modals */}
      <DepositModal
        open={depositModalOpen}
        onClose={() => setDepositModalOpen(false)}
        members={members}
        settings={settings}
        userUid={user.uid}
        isAdmin={isAdmin}
        initialMemberId={depositInitialMember}
        initialMethod={depositInitialMethod}
        onSuccess={(msg) => {
          showToast(msg);
          void loadAll();
        }}
      />

      <MemberModal
        open={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        editingMember={editingMember}
        editingContact={editingMember ? contacts[editingMember.id] ?? null : null}
        activeYear={settings.activeYear}
        defaultMonthlyTarget={settings.defaultMonthlyTarget}
        userUid={user.uid}
        onSuccess={(msg) => {
          showToast(msg);
          void loadAll();
        }}
      />

      <LivestockModal
        open={livestockModalOpen}
        onClose={() => setLivestockModalOpen(false)}
        editing={editingLivestock}
        activeYear={settings.activeYear}
        userUid={user.uid}
        onSuccess={(msg) => {
          showToast(msg);
          void loadAll();
        }}
      />

      <ShahibulModal
        open={shahibulModalOpen}
        onClose={() => setShahibulModalOpen(false)}
        livestock={livestock}
        members={members}
        memberBalances={memberBalances}
        existingAssignments={shahibul}
        activeYear={settings.activeYear}
        initialAnimalId={initialAnimalId}
        initialMemberId={initialShahibulMemberId}
        userUid={user.uid}
        onSuccess={(msg, shouldOpenCommittee, assignedYear) => {
          showToast(msg);
          if (shouldOpenCommittee) {
            setCommitteeFocusYear(assignedYear);
            setActiveTab('shahibul');
          }
          void loadAll();
        }}
      />

      <BalanceAdjustModal
        open={adjustModalOpen}
        onClose={() => setAdjustModalOpen(false)}
        member={adjustTarget?.member ?? null}
        availableBalance={adjustTarget?.availableBalance ?? 0}
        userUid={user.uid}
        onSuccess={(msg) => {
          showToast(msg);
          void loadAll();
        }}
      />

      {/* Custom Confirmation Dialog (no window.confirm) */}
      {confirmState ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17211C]/50 p-4">
          <div className="w-full max-w-sm bg-white border border-[#DFE4E0] rounded-2xl p-6">
            <h3 className="text-base font-bold text-[#17211C]">{confirmState.title}</h3>
            <p className="text-sm text-[#526259] mt-2 leading-relaxed">{confirmState.message}</p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 text-xs font-medium text-[#526259] hover:bg-[#EDF1EE] rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  const act = confirmState.action;
                  setConfirmState(null);
                  await act();
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#B42318] hover:bg-[#911C13] rounded-lg cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Toast Notification */}
      {toast ? (
        <div className="fixed bottom-18 lg:bottom-6 right-4 sm:right-6 z-50 flex items-center gap-2.5 bg-[#17211C] text-white px-4 py-3 rounded-xl text-xs font-medium max-w-sm shadow-lg no-print">
          <CheckCircle2 className="w-4 h-4 text-[#7CD4A1] shrink-0" />
          <span>{toast}</span>
        </div>
      ) : null}
    </div>

    <ReceiptModal
      receipt={activeReceipt}
      onClose={() => setActiveReceipt(null)}
      settings={settings}
      settingsExist={settingsExist}
      isAdmin={isAdmin}
      userUid={user.uid}
      member={receiptMember}
      memberPhone={receiptPhone}
      balance={receiptBalance}
      onManagerNameSaved={async (newName) => {
        await loadAll();
        showToast(`Nama pengelola/pengurus diperbarui menjadi "${newName}".`);
      }}
    />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AQurApp />
    </ErrorBoundary>
  );
}
