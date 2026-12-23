import React, { useEffect, useMemo, useState } from 'react';
import { signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
import {
  ArrowRight,
  Award,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { fetchPublicTransparencyData } from '../lib/dataService';
import { isDeductingStatus } from '../lib/balances';
import {
  daysUntilDate,
  formatCompactRupiah,
  formatDateID,
  formatRupiah,
  getHijriLabel,
  getQurbanSeasonYear,
  SHAHIBUL_STATUS_LABELS,
} from '../lib/format';
import {
  ADMIN_EMAIL,
  CHAIRMAN_NAME,
  DEFAULT_SETTINGS,
  LIVESTOCK_IMAGES,
  type AppSettings,
  type DepositRecord,
  type LivestockRecord,
  type PublicSummaryRecord,
  type ShahibulRecord,
} from '../types';
import { IdulAdhaHeader } from './IdulAdhaHeader';

interface Props {
  onSignedIn?: () => void;
}

type LoginMode = 'google' | 'admin_username';

const ADMIN_USERNAME_ALIASES = new Set(['superadmin', 'admin', 'helmi', 'mhh']);

const LIVESTOCK_TYPE_LABELS: Record<LivestockRecord['type'], string> = {
  sapi: 'Sapi',
  kambing: 'Kambing',
  domba: 'Domba',
};

export function AuthGate({ onSignedIn }: Props) {
  const [loginOpen, setLoginOpen] = useState(false);
  const [mode, setMode] = useState<LoginMode>('admin_username');
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [error, setError] = useState('');

  const [identifierInput, setIdentifierInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loadingPublic, setLoadingPublic] = useState(true);
  const [summary, setSummary] = useState<PublicSummaryRecord | null>(null);
  const [livestock, setLivestock] = useState<LivestockRecord[]>([]);
  const [shahibul, setShahibul] = useState<ShahibulRecord[]>([]);
  const [verifiedDeposits, setVerifiedDeposits] = useState<DepositRecord[]>([]);
  const [selectedYear, setSelectedYear] = useState<number>(DEFAULT_SETTINGS.activeYear);

  useEffect(() => {
    let active = true;
    fetchPublicTransparencyData()
      .then((data) => {
        if (!active) return;
        setSummary(data.summary);
        setLivestock(data.livestock);
        setShahibul(data.shahibul);
        setVerifiedDeposits(data.verifiedDeposits);
        if (data.summary?.activeYear) {
          setSelectedYear(data.summary.activeYear);
        }
      })
      .finally(() => {
        if (active) setLoadingPublic(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const displaySettings: AppSettings = useMemo(
    () => ({
      ...DEFAULT_SETTINGS,
      organizationName: summary?.organizationName || DEFAULT_SETTINGS.organizationName,
      location: summary?.location || DEFAULT_SETTINGS.location,
      activeYear: summary?.activeYear || DEFAULT_SETTINGS.activeYear,
      hijriYear: summary?.hijriYear || DEFAULT_SETTINGS.hijriYear,
      targetTotalFund: summary?.targetTotalFund ?? DEFAULT_SETTINGS.targetTotalFund,
      updatedByUid: '',
    }),
    [summary],
  );

  const isArchive2026 = selectedYear === 2026;
  const daysLeft = daysUntilDate(displaySettings.idulAdhaDate);

  const seasonDeposits = useMemo(
    () => verifiedDeposits.filter((d) => getQurbanSeasonYear(d.periodMonth) === selectedYear),
    [verifiedDeposits, selectedYear],
  );

  const liveCollectedForYear = useMemo(
    () => seasonDeposits.reduce((acc, d) => acc + d.amount, 0),
    [seasonDeposits],
  );

  const totalCollected =
    liveCollectedForYear > 0
      ? liveCollectedForYear
      : summary && summary.activeYear === selectedYear
        ? summary.totalCollected
        : 0;

  const seasonTarget = isArchive2026 ? 17_500_000 : displaySettings.targetTotalFund;
  const progressPct =
    seasonTarget > 0 ? Math.min(100, Math.round((totalCollected / seasonTarget) * 100)) : 0;

  const seasonShahibul = useMemo(
    () =>
      shahibul
        .filter((s) => s.year === selectedYear)
        .sort(
          (a, b) =>
            a.animalName.localeCompare(b.animalName, 'id') || a.slotNumber - b.slotNumber,
        ),
    [shahibul, selectedYear],
  );

  const seasonLivestock = useMemo(
    () => livestock.filter((h) => h.year === selectedYear),
    [livestock, selectedYear],
  );

  const realizationRows = useMemo(
    () =>
      seasonLivestock.map((animal) => {
        const slots = seasonShahibul.filter((s) => s.animalId === animal.id);
        const activeSlots = slots.filter((s) => isDeductingStatus(s.status));
        const allocated = activeSlots.reduce((acc, s) => acc + s.sharePrice, 0);
        const pct =
          animal.price > 0 ? Math.min(100, Math.round((allocated / animal.price) * 100)) : 0;
        const perShare = Math.round(animal.price / Math.max(1, animal.slotCapacity));
        return {
          animal,
          slotCount: slots.length,
          activeCount: activeSlots.length,
          allocated,
          pct,
          perShare,
        };
      }),
    [seasonLivestock, seasonShahibul],
  );

  const confirmedCount = useMemo(
    () => seasonShahibul.filter((s) => isDeductingStatus(s.status)).length,
    [seasonShahibul],
  );

  const totalAllocated = useMemo(
    () =>
      seasonShahibul
        .filter((s) => isDeductingStatus(s.status))
        .reduce((acc, s) => acc + s.sharePrice, 0),
    [seasonShahibul],
  );

  const openLoginModal = (initialMode: LoginMode = 'admin_username') => {
    setError('');
    setMode(initialMode);
    setLoginOpen(true);
  };

  const handleGoogleLogin = async () => {
    setError('');
    setLoadingAuth(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setLoginOpen(false);
      onSignedIn?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setError('Jendela masuk ditutup sebelum selesai.');
      } else {
        setError('Gagal masuk dengan Google. Silakan coba kembali.');
      }
    } finally {
      setLoadingAuth(false);
    }
  };

  const handleAdminUsernameLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const rawIdentifier = identifierInput.trim().toLowerCase();
    if (!rawIdentifier) {
      setError('Masukkan username atau email admin.');
      return;
    }

    let resolvedEmail = '';
    if (rawIdentifier.includes('@')) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawIdentifier)) {
        setError('Format email admin tidak valid.');
        return;
      }
      resolvedEmail = rawIdentifier;
    } else {
      if (!/^[a-z0-9._-]{3,32}$/.test(rawIdentifier)) {
        setError('Username harus 3–32 karakter (huruf kecil, angka, titik, atau garis bawah).');
        return;
      }
      if (ADMIN_USERNAME_ALIASES.has(rawIdentifier)) {
        resolvedEmail = ADMIN_EMAIL;
      } else {
        setError(
          'Username atau kata sandi tidak cocok. Gunakan Akun Google terverifikasi bila belum terdaftar.',
        );
        return;
      }
    }

    if (passwordInput.length < 6) {
      setError('Kata sandi minimal 6 karakter.');
      return;
    }

    setLoadingAuth(true);
    try {
      await signInWithEmailAndPassword(auth, resolvedEmail, passwordInput);
      setLoginOpen(false);
      onSignedIn?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Login Username/Password belum diaktifkan di Firebase Console. Silakan masuk dengan tombol Akun Google untuk akses Superadmin.',
        );
      } else if (
        msg.includes('invalid-credential') ||
        msg.includes('wrong-password') ||
        msg.includes('user-not-found')
      ) {
        setError(
          'Username atau kata sandi tidak cocok. Pastikan kata sandi akun admin sudah diatur di Firebase Authentication, atau masuk dengan Akun Google.',
        );
      } else if (msg.includes('too-many-requests')) {
        setError('Terlalu banyak percobaan gagal. Tunggu beberapa saat lalu coba kembali.');
      } else {
        setError('Gagal masuk dengan username & kata sandi. Silakan gunakan Akun Google.');
      }
    } finally {
      setLoadingAuth(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F5] text-[#17211C] flex flex-col">
      {/* Top Sticky Public Navigation */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#DFE4E0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <span className="text-xl font-bold tracking-tight text-[#0F5132] whitespace-nowrap">
              AQur
            </span>
            <span className="hidden sm:inline text-xs text-[#526259] truncate">
              {displaySettings.organizationName} · RT 04 Beak Daya
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm text-[#526259]">
            <a href="#ringkasan-dana" className="hover:text-[#0F5132] transition-colors whitespace-nowrap">
              Dana Terkumpul
            </a>
            <a href="#daftar-shahibul" className="hover:text-[#0F5132] transition-colors whitespace-nowrap">
              Shahibul Qurban
            </a>
            <a href="#katalog-hewan" className="hover:text-[#0F5132] transition-colors whitespace-nowrap">
              Hewan Qurban
            </a>
          </nav>

          <button
            type="button"
            onClick={() => openLoginModal('admin_username')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            Masuk Pengurus
          </button>
        </div>
      </header>

      {/* Main Public Transparency Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
        {/* Animated Idul Adha Hero Banner */}
        <IdulAdhaHeader
          settings={displaySettings}
          selectedYear={selectedYear}
          onSelectYear={setSelectedYear}
          totalCollected={totalCollected}
          seasonTarget={seasonTarget}
          progressPct={progressPct}
          daysLeft={daysLeft}
          onOpenDeposit={() => openLoginModal('admin_username')}
          ctaLabel="Masuk Pengurus"
          hideCtaIcon
        />

        {/* 4-Column Live Metrics Strip */}
        <section
          id="ringkasan-dana"
          aria-label="Ringkasan Dana Qurban"
          className="grid grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
            <p className="text-xs text-[#526259]">Total Dana Terkumpul</p>
            {loadingPublic ? (
              <p className="mt-2 text-sm text-[#526259] flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F5132]" />
                Memuat...
              </p>
            ) : (
              <p className="mt-1.5 text-lg sm:text-xl font-mono font-bold text-[#0F5132] tabular-nums">
                {formatRupiah(totalCollected)}
              </p>
            )}
            <p className="mt-1 text-xs text-[#526259] tabular-nums">
              {seasonDeposits.length} setoran terverifikasi
            </p>
          </div>

          <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
            <p className="text-xs text-[#526259]">Target Dana {selectedYear}</p>
            <p className="mt-1.5 text-lg sm:text-xl font-mono font-semibold text-[#17211C] tabular-nums">
              {formatRupiah(seasonTarget)}
            </p>
            <p className="mt-1 text-xs text-[#9A6314] tabular-nums">
              Tercapai {progressPct}% · Kurang {formatCompactRupiah(Math.max(0, seasonTarget - totalCollected))}
            </p>
          </div>

          <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
            <p className="text-xs text-[#526259]">Shahibul Qurban {selectedYear}</p>
            <p className="mt-1.5 text-lg sm:text-xl font-mono font-semibold text-[#17211C] tabular-nums">
              {seasonShahibul.length}{' '}
              <span className="text-xs font-sans font-normal text-[#526259]">pengurban</span>
            </p>
            <p className="mt-1 text-xs text-[#0F5132] tabular-nums">
              {confirmedCount} ditetapkan / lunas
            </p>
          </div>

          <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
            <p className="text-xs text-[#526259]">Ketua Pengurus</p>
            <p className="mt-1.5 text-base sm:text-lg font-bold text-[#17211C] truncate">
              {summary?.chairmanName || CHAIRMAN_NAME}
            </p>
            <p className="mt-1 text-xs text-[#526259] truncate">
              RT 04 Beak Daya, Wanasaba
            </p>
          </div>
        </section>

        {/* Realisasi Tabungan & Shahibul Qurban Periode Mendatang */}
        <section
          id="daftar-shahibul"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          {/* Realisasi Dana & Kelompok */}
          <div className="lg:col-span-5 bg-white border border-[#DFE4E0] rounded-xl p-6 space-y-5">
            <div>
              <p className="text-xs font-medium text-[#0F5132]">Transparansi Dana</p>
              <div className="mt-1 flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-bold text-[#17211C]">
                  Realisasi Tabungan {selectedYear}
                </h2>
                <span className="font-mono text-sm font-bold text-[#0F5132] tabular-nums">
                  {progressPct}%
                </span>
              </div>
              <p className="text-xs text-[#526259] mt-0.5">
                {getHijriLabel(selectedYear)} · Terkumpul otomatis dari setoran terverifikasi
              </p>
            </div>

            <div className="h-2.5 w-full bg-[#EDF1EE] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0F5132] rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-[#F6F7F5] rounded-lg p-3.5">
                <p className="text-[#526259]">Dana Terkumpul</p>
                <p className="mt-1 font-mono font-bold text-[#0F5132] tabular-nums">
                  {formatRupiah(totalCollected)}
                </p>
              </div>
              <div className="bg-[#F6F7F5] rounded-lg p-3.5">
                <p className="text-[#526259]">Teralokasi Hewan</p>
                <p className="mt-1 font-mono font-semibold text-[#17211C] tabular-nums">
                  {formatRupiah(totalAllocated)}
                </p>
              </div>
            </div>

            {realizationRows.length > 0 ? (
              <div className="pt-4 border-t border-[#DFE4E0] space-y-3.5">
                <p className="text-xs font-semibold text-[#17211C]">Progres per Kelompok Hewan</p>
                {realizationRows.map((row) => (
                  <div key={row.animal.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#17211C] truncate">{row.animal.name}</span>
                      <span className="font-mono text-[#526259] tabular-nums whitespace-nowrap shrink-0">
                        {row.activeCount}/{row.animal.slotCapacity} ditetapkan · {row.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[#EDF1EE] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#C99B3B] rounded-full transition-all duration-300"
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#526259] font-mono tabular-nums">
                      Iuran {formatRupiah(row.perShare)}/pengurban · Target {formatRupiah(row.animal.price)}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="pt-4 border-t border-[#DFE4E0] flex items-start gap-2.5 text-xs text-[#526259]">
              <ShieldCheck className="w-4 h-4 text-[#0F5132] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Seluruh angka di atas bersifat terbuka bagi keluarga besar {displaySettings.organizationName}.
                Data kontak pribadi tetap terlindungi untuk pengurus.
              </p>
            </div>
          </div>

          {/* Daftar Shahibul Qurban */}
          <div className="lg:col-span-7 bg-white border border-[#DFE4E0] rounded-xl overflow-hidden">
            <div className="px-6 py-5 border-b border-[#DFE4E0] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#0F5132]" />
                  <h2 className="text-lg font-bold text-[#17211C]">
                    Shahibul Qurban {selectedYear} ({getHijriLabel(selectedYear)})
                  </h2>
                </div>
                <p className="text-xs text-[#526259] mt-0.5">
                  {isArchive2026
                    ? 'Arsip pelaksanaan qurban tahun lalu'
                    : `Daftar pengurban periode mendatang · Idul Adha ${formatDateID(displaySettings.idulAdhaDate)}`}
                </p>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-[#F6F7F5] rounded-lg">
                {[2027, 2026].map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedYear(yr)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      selectedYear === yr
                        ? 'bg-white text-[#17211C] shadow-xs'
                        : 'text-[#526259] hover:text-[#17211C]'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            </div>

            {loadingPublic ? (
              <div className="p-12 text-center text-sm text-[#526259] flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#0F5132]" />
                Memuat daftar shahibul qurban...
              </div>
            ) : seasonShahibul.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <p className="text-sm font-medium text-[#17211C]">
                  Belum ada shahibul qurban yang dipublikasikan untuk tahun {selectedYear}.
                </p>
                <p className="text-xs text-[#526259]">
                  Pengurus dapat menetapkan daftar pengurban melalui menu Panitia Qurban setelah masuk.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[#F6F7F5] text-xs text-[#526259]">
                    <tr>
                      <th className="text-left font-medium px-6 py-3">Nama Pengurban</th>
                      <th className="text-left font-medium px-4 py-3">Kelompok / Hewan</th>
                      <th className="text-right font-medium px-4 py-3">Iuran</th>
                      <th className="text-left font-medium px-6 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFE4E0]">
                    {seasonShahibul.map((s, idx) => {
                      const active = isDeductingStatus(s.status);
                      return (
                        <tr key={s.id} className="hover:bg-[#F6F7F5]/60 transition-colors">
                          <td className="px-6 py-3.5">
                            <span className="font-mono text-xs text-[#526259] mr-2 tabular-nums">
                              {idx + 1}.
                            </span>
                            <span className="font-semibold text-[#17211C]">{s.memberName}</span>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#526259]">
                            {s.animalName} · Slot {s.slotNumber}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-medium text-[#17211C] tabular-nums whitespace-nowrap">
                            {formatRupiah(s.sharePrice)}
                          </td>
                          <td className="px-6 py-3.5">
                            <span
                              className={`text-xs font-semibold whitespace-nowrap ${
                                active ? 'text-[#0F5132]' : 'text-[#9A6314]'
                              }`}
                            >
                              {SHAHIBUL_STATUS_LABELS[s.status]}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* Livestock Catalog Showcase */}
        {seasonLivestock.length > 0 ? (
          <section id="katalog-hewan" className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#17211C]">
                  Hewan Qurban {selectedYear} ({getHijriLabel(selectedYear)})
                </h2>
                <p className="text-xs text-[#526259] mt-0.5">
                  Pilihan kelompok sapi patungan dan kambing perorangan Mushalla Al-Muttaqin
                </p>
              </div>
              <span className="text-xs text-[#526259] tabular-nums">
                {seasonLivestock.length} kelompok tersedia
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {seasonLivestock.map((animal) => {
                const slotFilled = seasonShahibul.filter((s) => s.animalId === animal.id).length;
                const perShare = Math.round(animal.price / Math.max(1, animal.slotCapacity));
                const slotPct = Math.min(
                  100,
                  Math.round((slotFilled / Math.max(1, animal.slotCapacity)) * 100),
                );
                return (
                  <article
                    key={animal.id}
                    className="bg-white border border-[#DFE4E0] rounded-xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[16/10] bg-[#EDF1EE] overflow-hidden">
                      <img
                        src={LIVESTOCK_IMAGES[animal.imageKey]}
                        alt={animal.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <p className="text-xs text-[#526259]">
                          {LIVESTOCK_TYPE_LABELS[animal.type]} · {animal.breed || 'Pilihan Super'} · ±
                          {animal.weightKg} kg
                        </p>
                        <h3 className="mt-1 text-base font-bold text-[#17211C]">{animal.name}</h3>
                        <p className="mt-2 font-mono text-lg font-bold text-[#0F5132] tabular-nums">
                          {formatRupiah(perShare)}
                          <span className="text-xs font-sans font-normal text-[#526259]">
                            {' '}
                            / pengurban
                          </span>
                        </p>
                        <p className="text-[11px] text-[#526259] font-mono tabular-nums mt-0.5">
                          Total harga {formatRupiah(animal.price)} ({animal.slotCapacity} bagian)
                        </p>
                      </div>

                      <div className="space-y-1.5 pt-3 border-t border-[#EDF1EE]">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#526259]">Kuota Terisi</span>
                          <span className="font-mono font-semibold text-[#17211C] tabular-nums">
                            {slotFilled}/{animal.slotCapacity} slot
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-[#EDF1EE] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#0F5132] rounded-full transition-all duration-300"
                            style={{ width: `${slotPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* Gentle Callout for Pengurus & Keluarga */}
        <section className="bg-white border border-[#DFE4E0] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-[#E8F2EC] text-[#0F5132] flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#17211C]">
                Kelola Setoran, Kwitansi A4, dan Panitia Qurban
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#526259] leading-relaxed max-w-xl">
                Pengurus dapat mencatat setoran, mencetak kwitansi resmi PDF/Gambar ukuran A4,
                mengatur iuran kelompok, serta mengirim pengingat WhatsApp melalui panel admin.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openLoginModal('admin_username')}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Masuk Pengurus
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="bg-white border-t border-[#DFE4E0] mt-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#526259]">
          <div>
            <p className="font-semibold text-[#17211C]">
              AQur · {displaySettings.organizationName}
            </p>
            <p className="mt-0.5">
              {displaySettings.location} · Ketua Pengurus: {summary?.chairmanName || CHAIRMAN_NAME}
            </p>
          </div>
          <button
            type="button"
            onClick={() => openLoginModal('admin_username')}
            className="text-xs font-semibold text-[#0F5132] hover:underline self-start sm:self-auto cursor-pointer"
          >
            Portal Pengurus & Superadmin
          </button>
        </div>
      </footer>

      {/* Login Modal */}
      {loginOpen ? (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="login-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !loadingAuth) setLoginOpen(false);
          }}
        >
          <div className="w-full max-w-md bg-white border border-[#DFE4E0] rounded-2xl p-6 sm:p-8 shadow-xl relative">
            <button
              type="button"
              onClick={() => setLoginOpen(false)}
              aria-label="Tutup jendela masuk"
              className="absolute right-4 top-4 p-1.5 text-[#526259] hover:text-[#17211C] hover:bg-[#F6F7F5] rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="mb-6 pr-8">
              <p className="text-xs font-medium text-[#0F5132] mb-1">Portal Pengurus AQur</p>
              <h2 id="login-modal-title" className="text-2xl font-bold text-[#17211C] tracking-tight">
                Masuk ke Panel Kelola
              </h2>
              <p className="mt-1.5 text-xs text-[#526259] leading-relaxed">
                Khusus pencatatan setoran, kwitansi A4, penetapan shahibul, dan laporan WhatsApp.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F6F7F5] rounded-xl mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('admin_username');
                  setError('');
                }}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'admin_username'
                    ? 'bg-white text-[#17211C] shadow-xs'
                    : 'text-[#526259] hover:text-[#17211C]'
                }`}
              >
                Admin (Username)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('google');
                  setError('');
                }}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'google'
                    ? 'bg-white text-[#17211C] shadow-xs'
                    : 'text-[#526259] hover:text-[#17211C]'
                }`}
              >
                Akun Google
              </button>
            </div>

            {mode === 'admin_username' ? (
              <form onSubmit={handleAdminUsernameLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#17211C] mb-1.5">
                    Username atau Email Admin
                  </label>
                  <input
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={identifierInput}
                    onChange={(e) => setIdentifierInput(e.target.value)}
                    placeholder="Contoh: superadmin"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
                  />
                  <p className="mt-1 text-[11px] text-[#526259]">
                    Username Superadmin: <strong className="text-[#17211C]">superadmin</strong> (M. Helmi Hariadi).
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#17211C] mb-1.5">
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Masukkan kata sandi"
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#526259] hover:text-[#17211C] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loadingAuth}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                >
                  {loadingAuth ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                  Masuk sebagai Admin
                </button>

                <p className="text-[11px] text-[#526259] leading-relaxed">
                  Demi keamanan dana qurban, kata sandi tidak disimpan di dalam kode aplikasi dan
                  diverifikasi langsung oleh Firebase Authentication.
                </p>
              </form>
            ) : (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={loadingAuth}
                  className="w-full flex items-center justify-center gap-3 px-5 py-3.5 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                >
                  {loadingAuth ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Menghubungkan...
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#FFFFFF"
                          d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                        />
                      </svg>
                      Masuk dengan Google
                      <ArrowRight className="w-4 h-4 ml-1" />
                    </>
                  )}
                </button>
                <p className="text-xs text-[#526259] leading-relaxed">
                  Gunakan akun Google pengurus terverifikasi untuk akses Superadmin penuh secara
                  instan, atau akun Google keluarga.
                </p>
              </div>
            )}

            {error ? (
              <p className="mt-4 text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3.5 py-2.5 leading-relaxed">
                {error}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
