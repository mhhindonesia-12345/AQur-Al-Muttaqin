import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { ArrowUpRight, BellRing, Database, MessageSquare, History } from 'lucide-react';
import type {
  AppSettings,
  AppTab,
  DepositRecord,
  ExpenseRecord,
  LivestockRecord,
  MemberRecord,
  MemberUsageRecord,
  ShahibulRecord,
} from '../types';
import { IdulAdhaHeader } from '../components/IdulAdhaHeader';
import { computeAllMemberBalances, isDeductingStatus } from '../lib/balances';
import {
  daysUntilDate,
  formatCompactRupiah,
  formatDateID,
  formatPeriodID,
  formatRupiah,
  getCurrentPeriod,
  getHijriLabel,
  getQurbanSeasonYear,
  getSeasonPeriods,
  isPeriodOverdue,
  PAYMENT_METHOD_LABELS,
  SHAHIBUL_STATUS_LABELS,
} from '../lib/format';

interface Props {
  settings: AppSettings;
  members: MemberRecord[];
  deposits: DepositRecord[];
  expenses: ExpenseRecord[];
  livestock: LivestockRecord[];
  shahibul: ShahibulRecord[];
  memberUsages: MemberUsageRecord[];
  isAdmin: boolean;
  onNavigate: (tab: AppTab) => void;
  onOpenDeposit: () => void;
  onSeedData: () => void;
  onSeed2026: () => void;
  seeding: boolean;
  seeding2026: boolean;
}

export function DashboardView({
  settings,
  members,
  deposits,
  expenses,
  livestock,
  shahibul,
  memberUsages,
  isAdmin,
  onNavigate,
  onOpenDeposit,
  onSeedData,
  onSeed2026,
  seeding,
  seeding2026,
}: Props) {
  const [selectedYear, setSelectedYear] = useState<number>(settings.activeYear || 2027);

  useEffect(() => {
    if (settings.activeYear) {
      setSelectedYear(settings.activeYear);
    }
  }, [settings.activeYear]);

  const isArchive2026 = selectedYear === 2026;
  const currentPeriod = getCurrentPeriod();
  const overdue = isPeriodOverdue(settings.dueDayOfMonth);
  const daysLeft = daysUntilDate(settings.idulAdhaDate);

  const has2026Data = useMemo(
    () =>
      shahibul.some((s) => s.year === 2026) ||
      deposits.some((d) => getQurbanSeasonYear(d.periodMonth) === 2026),
    [shahibul, deposits],
  );

  const verifiedDepositsAll = useMemo(
    () => deposits.filter((d) => d.status === 'terverifikasi'),
    [deposits],
  );

  const seasonDeposits = useMemo(
    () => verifiedDepositsAll.filter((d) => getQurbanSeasonYear(d.periodMonth) === selectedYear),
    [verifiedDepositsAll, selectedYear],
  );

  const seasonExpenses = useMemo(
    () => expenses.filter((e) => getQurbanSeasonYear(e.expenseDate) === selectedYear),
    [expenses, selectedYear],
  );

  const seasonLivestock = useMemo(
    () => livestock.filter((h) => h.year === selectedYear),
    [livestock, selectedYear],
  );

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

  const totalAllocatedQurban = useMemo(
    () =>
      seasonShahibul
        .filter((s) => isDeductingStatus(s.status))
        .reduce((acc, s) => acc + s.sharePrice, 0),
    [seasonShahibul],
  );

  const assignedShahibulCount = useMemo(
    () => seasonShahibul.filter((s) => isDeductingStatus(s.status)).length,
    [seasonShahibul],
  );

  const realizationRows = useMemo(
    () =>
      seasonLivestock.map((animal) => {
        const slots = seasonShahibul.filter((s) => s.animalId === animal.id);
        const activeSlots = slots.filter((s) => isDeductingStatus(s.status));
        const allocated = activeSlots.reduce((acc, s) => acc + s.sharePrice, 0);
        const pct = animal.price > 0 ? Math.min(100, Math.round((allocated / animal.price) * 100)) : 0;
        const perShare = Math.round(animal.price / Math.max(1, animal.slotCapacity));
        return { animal, slotCount: slots.length, activeCount: activeSlots.length, allocated, pct, perShare };
      }),
    [seasonLivestock, seasonShahibul],
  );

  const pendingDeposits = useMemo(
    () => deposits.filter((d) => d.status === 'menunggu'),
    [deposits],
  );

  const totalCollected = useMemo(
    () => seasonDeposits.reduce((acc, d) => acc + d.amount, 0),
    [seasonDeposits],
  );
  const totalExpenses = useMemo(
    () => seasonExpenses.reduce((acc, e) => acc + e.amount, 0),
    [seasonExpenses],
  );
  const netBalance = totalCollected - totalExpenses;
  const seasonTarget = isArchive2026 ? 17_500_000 : settings.targetTotalFund;
  const progressPct = seasonTarget > 0 ? Math.min(100, Math.round((totalCollected / seasonTarget) * 100)) : 0;

  const paidThisMonthIds = useMemo(() => {
    const s = new Set<string>();
    verifiedDepositsAll.forEach((d) => {
      if (d.periodMonth === currentPeriod) s.add(d.memberId);
    });
    return s;
  }, [verifiedDepositsAll, currentPeriod]);

  const activeMembers = useMemo(() => members.filter((m) => m.isActive), [members]);
  const unpaidCount = activeMembers.filter((m) => !paidThisMonthIds.has(m.id)).length;
  const priorityCount = activeMembers.filter((m) => !m.hasQurbanLastYear).length;

  const memberBalances = useMemo(
    () => computeAllMemberBalances(activeMembers, deposits, shahibul, memberUsages),
    [activeMembers, deposits, shahibul, memberUsages],
  );

  const balanceRows = useMemo(
    () =>
      activeMembers
        .map((m) => ({
          member: m,
          balance: memberBalances.get(m.id)!,
        }))
        .sort((a, b) => b.balance.totalUsed - a.balance.totalUsed || b.balance.totalIn - a.balance.totalIn)
        .slice(0, 6),
    [activeMembers, memberBalances],
  );

  // Monthly & Cumulative chart series for selected Qurban season
  const chartData = useMemo(() => {
    const periods = getSeasonPeriods(selectedYear);
    const byPeriod = new Map<string, number>();
    let earlierTotal = 0;

    seasonDeposits.forEach((d) => {
      if (periods.includes(d.periodMonth)) {
        byPeriod.set(d.periodMonth, (byPeriod.get(d.periodMonth) ?? 0) + d.amount);
      } else if (d.periodMonth < periods[0]) {
        earlierTotal += d.amount;
      }
    });

    let running = earlierTotal;
    return periods.map((p) => {
      const monthly = byPeriod.get(p) ?? 0;
      running += monthly;
      return {
        period: p,
        label: formatPeriodID(p, true),
        setoran: monthly,
        akumulasi: running,
      };
    });
  }, [seasonDeposits, selectedYear]);

  const recentDeposits = seasonDeposits.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Empty Database One-Click Seed Banner (Admin Only) */}
      {isAdmin && members.length === 0 ? (
        <div className="bg-white border border-[#DFE4E0] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#E8F2EC] text-[#0F5132] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#17211C]">Data Awal Mushalla Al-Muttaqin Belum Dimuat</h2>
              <p className="text-xs text-[#526259] mt-1 leading-relaxed max-w-xl">
                Muat contoh data anggota keluarga RT 04 Beak Daya Wanasaba, katalog hewan qurban, penetapan shahibul
                prioritas, termasuk arsip pelaksanaan <strong>Tahun 2026 (1447 H)</strong> dan siklus berjalan{' '}
                <strong>Tahun 2027 (1448 H)</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSeedData}
            disabled={seeding}
            className="px-4 py-2.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {seeding ? 'Memuat Data...' : 'Muat Data Awal'}
          </button>
        </div>
      ) : null}

      {/* One-Click Add 2026 (1447 H) Archive Banner if DB already has 2027 data */}
      {isAdmin && members.length > 0 && !has2026Data ? (
        <div className="bg-white border border-[#DFE4E0] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#FAF2E1] text-[#9A6314] flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#17211C]">Data 7 Shahibul 2026 (1447 H) Belum Dimuat</h2>
              <p className="text-xs text-[#526259] mt-0.5 leading-relaxed">
                Tambahkan 7 nama shahibul qurban 2026 yang dapat langsung Anda ganti namanya, masing-masing tercatat
                setoran Rp 2.500.000 dan berstatus Ditetapkan (total Rp 17.500.000).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSeed2026}
            disabled={seeding2026}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {seeding2026 ? 'Memuat 2026...' : 'Muat 7 Shahibul 2026'}
          </button>
        </div>
      ) : null}

      {/* Animated Idul Adha & Walking Qurban Livestock Header */}
      <IdulAdhaHeader
        settings={settings}
        selectedYear={selectedYear}
        onSelectYear={setSelectedYear}
        totalCollected={totalCollected}
        seasonTarget={seasonTarget}
        progressPct={progressPct}
        daysLeft={daysLeft}
        onOpenDeposit={onOpenDeposit}
      />

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
          <p className="text-xs text-[#526259]">Dana Terkumpul {selectedYear}</p>
          <p className="mt-1.5 text-lg sm:text-xl font-mono font-semibold text-[#0F5132] tabular-nums">
            {formatRupiah(totalCollected)}
          </p>
          <p className="mt-1 text-xs text-[#526259] tabular-nums">
            Saldo kas {formatCompactRupiah(netBalance)} · Keluar {formatCompactRupiah(totalExpenses)}
          </p>
        </div>

        <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
          <p className="text-xs text-[#526259]">Anggota Keluarga</p>
          <p className="mt-1.5 text-lg sm:text-xl font-mono font-semibold text-[#17211C] tabular-nums">
            {activeMembers.length} <span className="text-xs font-sans font-normal text-[#526259]">aktif</span>
          </p>
          <p className="mt-1 text-xs text-[#0F5132] tabular-nums">
            {priorityCount} prioritas belum qurban
          </p>
        </div>

        <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
          <p className="text-xs text-[#526259]">Shahibul {selectedYear}</p>
          <p className="mt-1.5 text-lg sm:text-xl font-mono font-semibold text-[#17211C] tabular-nums">
            {seasonShahibul.length} <span className="text-xs font-sans font-normal text-[#526259]">bagian</span>
          </p>
          <button
            type="button"
            onClick={() => onNavigate('shahibul')}
            className="mt-1 text-xs font-medium text-[#0F5132] hover:underline cursor-pointer"
          >
            Kelola Panitia Qurban
          </button>
        </div>

        <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
          <p className="text-xs text-[#526259]">
            {isArchive2026 ? 'Setoran Tercatat 2026' : 'Belum Setor Bulan Ini'}
          </p>
          <p
            className={`mt-1.5 text-lg sm:text-xl font-mono font-semibold tabular-nums ${
              !isArchive2026 && unpaidCount > 0 && overdue ? 'text-[#B42318]' : 'text-[#17211C]'
            }`}
          >
            {isArchive2026 ? seasonDeposits.length : unpaidCount}{' '}
            <span className="text-xs font-sans font-normal text-[#526259]">
              {isArchive2026 ? 'transaksi' : 'anggota'}
            </span>
          </p>
          <p className="mt-1 text-xs text-[#526259]">
            {isArchive2026
              ? 'Periode Jan–Mei 2026'
              : `Jatuh tempo tgl ${settings.dueDayOfMonth}${pendingDeposits.length > 0 ? ` · ${pendingDeposits.length} menunggu cek` : ''}`}
          </p>
        </div>
      </div>

      {/* Due-date Reminder Banner (only for active 2027 cycle) */}
      {!isArchive2026 && unpaidCount > 0 ? (
        <div className="bg-[#FAF2E1] border border-[#EAD4A3] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <BellRing className="w-5 h-5 text-[#9A6314] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#17211C]">
                Pengingat Jatuh Tempo {formatPeriodID(currentPeriod)}
              </p>
              <p className="text-xs text-[#7C4D0B] mt-0.5 leading-relaxed">
                {unpaidCount} dari {activeMembers.length} anggota belum menyelesaikan setoran bulan berjalan
                (jadwal setiap tanggal {settings.dueDayOfMonth}
                {overdue ? ' — sudah melewati batas jatuh tempo' : ''}).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('laporan')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#17211C] bg-white border border-[#DEC07D] hover:bg-[#FDF9F0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#0F5132]" />
            Kirim Pengingat WA
          </button>
        </div>
      ) : null}

      {/* Realisasi Tabungan & Daftar Shahibul Qurban Tahun Berjalan */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Realisasi Tabungan */}
        <section className="lg:col-span-5 bg-white border border-[#DFE4E0] rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#17211C]">
                  Realisasi Tabungan {selectedYear} ({getHijriLabel(selectedYear)})
                </h2>
                <p className="text-xs text-[#526259] mt-0.5">
                  Perbandingan target dana, setoran masuk, dan alokasi hewan
                </p>
              </div>
              <span className="font-mono text-sm font-bold text-[#0F5132] tabular-nums shrink-0">
                {progressPct}%
              </span>
            </div>

            <div className="mt-4 h-2.5 w-full bg-[#EDF1EE] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0F5132] rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="bg-[#F6F7F5] rounded-lg p-3">
                <p className="text-[#526259]">Realisasi Setoran</p>
                <p className="mt-1 font-mono font-semibold text-[#0F5132] tabular-nums">
                  {formatRupiah(totalCollected)}
                </p>
              </div>
              <div className="bg-[#F6F7F5] rounded-lg p-3">
                <p className="text-[#526259]">Target Dana</p>
                <p className="mt-1 font-mono font-semibold text-[#17211C] tabular-nums">
                  {formatRupiah(seasonTarget)}
                </p>
              </div>
              <div className="bg-[#F6F7F5] rounded-lg p-3">
                <p className="text-[#526259]">Teralokasi Pengurban</p>
                <p className="mt-1 font-mono font-semibold text-[#17211C] tabular-nums">
                  {formatRupiah(totalAllocatedQurban)}
                </p>
              </div>
              <div className="bg-[#F6F7F5] rounded-lg p-3">
                <p className="text-[#526259]">Sisa Menuju Target</p>
                <p className="mt-1 font-mono font-semibold text-[#9A6314] tabular-nums">
                  {formatRupiah(Math.max(0, seasonTarget - totalCollected))}
                </p>
              </div>
            </div>

            {realizationRows.length > 0 ? (
              <div className="mt-5 pt-4 border-t border-[#DFE4E0] space-y-3">
                <p className="text-xs font-semibold text-[#17211C]">Realisasi per Kelompok Hewan</p>
                {realizationRows.map((row) => (
                  <div key={row.animal.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#17211C] truncate">
                        {row.animal.name}
                      </span>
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
                    <div className="flex items-center justify-between text-[11px] text-[#526259] font-mono tabular-nums">
                      <span>{formatRupiah(row.allocated)} terpotong</span>
                      <span>target {formatRupiah(row.animal.price)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>

        {/* Daftar Shahibul Qurban Tahun Berjalan */}
        <section className="lg:col-span-7 bg-white border border-[#DFE4E0] rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#DFE4E0] flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#17211C]">
                Shahibul Qurban {selectedYear} ({getHijriLabel(selectedYear)})
                {!isArchive2026 ? (
                  <span className="ml-2 text-xs font-medium text-[#0F5132]">· Periode Mendatang</span>
                ) : (
                  <span className="ml-2 text-xs font-medium text-[#526259]">· Arsip</span>
                )}
              </h2>
              <p className="text-xs text-[#526259] mt-0.5">
                {assignedShahibulCount} pengurban ditetapkan dari total {seasonShahibul.length} tercatat
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('shahibul')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] hover:underline whitespace-nowrap cursor-pointer"
            >
              Panitia Qurban
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {seasonShahibul.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#526259] flex-1 flex items-center justify-center">
              Belum ada shahibul qurban yang ditetapkan pada tahun {selectedYear} ({getHijriLabel(selectedYear)}).
            </div>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-sm">
                <thead className="bg-[#F6F7F5] text-xs text-[#526259]">
                  <tr>
                    <th className="text-left font-medium px-6 py-3">Nama Pengurban</th>
                    <th className="text-left font-medium px-4 py-3">Hewan / Kelompok</th>
                    <th className="text-right font-medium px-4 py-3">Iuran</th>
                    <th className="text-left font-medium px-6 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE4E0]">
                  {seasonShahibul.map((s) => {
                    const isDeducted = isDeductingStatus(s.status);
                    const bal = memberBalances.get(s.memberId);
                    const sisa = bal?.availableBalance;
                    return (
                      <tr key={s.id} className="hover:bg-[#F6F7F5]/60 transition-colors">
                        <td className="px-6 py-3">
                          <p className="font-semibold text-[#17211C]">
                            <span className="font-mono text-xs text-[#526259] mr-1.5 tabular-nums">
                              {s.slotNumber}.
                            </span>
                            {s.memberName}
                          </p>
                          {sisa !== undefined ? (
                            <p
                              className={`text-[11px] font-mono mt-0.5 tabular-nums ${
                                sisa < 0 ? 'text-[#B42318]' : 'text-[#526259]'
                              }`}
                            >
                              {sisa < 0
                                ? `Kurang ${formatRupiah(Math.abs(sisa))}`
                                : `Sisa saldo ${formatRupiah(sisa)}`}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#526259]">
                          <p className="font-medium text-[#17211C]">{s.animalName}</p>
                          <p className="capitalize mt-0.5">
                            {s.animalType} · Bagian #{s.slotNumber}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                          <span className={isDeducted ? 'text-[#0F5132]' : 'text-[#526259]'}>
                            {formatRupiah(s.sharePrice)}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-xs whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              s.status === 'ditetapkan' || s.status === 'lunas'
                                ? 'text-[#0F5132]'
                                : 'text-[#9A6314]'
                            }`}
                          >
                            {SHAHIBUL_STATUS_LABELS[s.status]}
                          </span>
                          <span className="block text-[11px] text-[#526259] mt-0.5">
                            {isDeducted ? 'Saldo terpotong' : 'Daftar rencana'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#DFE4E0] rounded-xl p-6">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#17211C]">
                Grafik Akumulasi Dana {selectedYear} ({getHijriLabel(selectedYear)})
              </h2>
              <p className="text-xs text-[#526259] mt-0.5">
                {isArchive2026 ? 'Perkembangan tabungan Januari–Juni 2026' : 'Total tabungan terverifikasi 6 periode terakhir'}
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#0F5132] tabular-nums shrink-0">
              {formatCompactRupiah(totalCollected)}
            </span>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="aqurGreenGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F5132" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0F5132" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EBE7" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#526259' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCompactRupiah(Number(v)).replace('Rp ', '')}
                  tick={{ fontSize: 11, fill: '#526259' }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(value: unknown) => [formatRupiah(Number(value)), 'Akumulasi']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #DFE4E0',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="akumulasi"
                  stroke="#0F5132"
                  strokeWidth={2.5}
                  fill="url(#aqurGreenGrad)"
                  activeDot={{ r: 5, fill: '#0F5132' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#DFE4E0] rounded-xl p-6">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-[#17211C]">Setoran per Periode ({selectedYear})</h2>
            <p className="text-xs text-[#526259] mt-0.5">Arus masuk terverifikasi setiap bulan</p>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EBE7" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#526259' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCompactRupiah(Number(v)).replace('Rp ', '')}
                  tick={{ fontSize: 11, fill: '#526259' }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                />
                <Tooltip
                  formatter={(value: unknown) => [formatRupiah(Number(value)), 'Setoran']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #DFE4E0',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="setoran" fill="#0F5132" radius={[6, 6, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Member Balances & Fund Usage Summary */}
      {balanceRows.length > 0 ? (
        <div className="bg-white border border-[#DFE4E0] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#DFE4E0] flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#17211C]">Saldo & Penggunaan Dana Anggota</h2>
              <p className="text-xs text-[#526259] mt-0.5">
                Otomatis dikurangi saat anggota ditetapkan menjadi pengurban di menu Panitia Qurban
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('anggota')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] hover:underline whitespace-nowrap cursor-pointer"
            >
              Kelola Saldo
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F6F7F5] text-xs text-[#526259]">
                <tr>
                  <th className="text-left font-medium px-6 py-3">Anggota</th>
                  <th className="text-right font-medium px-4 py-3">Setoran Masuk (+)</th>
                  <th className="text-right font-medium px-4 py-3">Dana Digunakan (−)</th>
                  <th className="text-right font-medium px-6 py-3">Saldo Sisa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE4E0]">
                {balanceRows.map(({ member, balance }) => (
                  <tr key={member.id} className="hover:bg-[#F6F7F5]/60 transition-colors">
                    <td className="px-6 py-3.5 font-medium text-[#17211C]">
                      <span>{member.fullName}</span>
                      <span className="block text-[11px] font-normal text-[#526259] mt-0.5">
                        {member.familyGroup || 'Keluarga Besar'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#0F5132] tabular-nums whitespace-nowrap">
                      {formatRupiah(balance.totalIn)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className={balance.totalUsed > 0 ? 'text-[#B42318]' : 'text-[#526259]'}>
                        {balance.totalUsed > 0 ? `-${formatRupiah(balance.totalUsed)}` : formatRupiah(0)}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                      <span className={balance.availableBalance < 0 ? 'text-[#B42318]' : 'text-[#17211C]'}>
                        {balance.availableBalance < 0
                          ? `Kurang ${formatRupiah(Math.abs(balance.availableBalance))}`
                          : formatRupiah(balance.availableBalance)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Recent Deposits Ledger */}
      <div className="bg-white border border-[#DFE4E0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DFE4E0] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#17211C]">
              Setoran Terverifikasi ({selectedYear} / {getHijriLabel(selectedYear)})
            </h2>
            <p className="text-xs text-[#526259] mt-0.5">Transparansi mutasi masuk untuk seluruh keluarga</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('setoran')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] hover:underline whitespace-nowrap cursor-pointer"
          >
            Semua Setoran
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentDeposits.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#526259]">
            {isArchive2026
              ? 'Belum ada data setoran Tahun 2026 (1447 H). Klik "Muat Data 2026 (1447 H)" di atas jika Anda pengurus.'
              : 'Belum ada setoran terverifikasi pada siklus ini.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F6F7F5] text-xs text-[#526259]">
                <tr>
                  <th className="text-left font-medium px-6 py-3">Anggota</th>
                  <th className="text-left font-medium px-4 py-3">Periode & Metode</th>
                  <th className="text-left font-medium px-4 py-3">Tanggal</th>
                  <th className="text-right font-medium px-6 py-3">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE4E0]">
                {recentDeposits.map((d) => (
                  <tr key={d.id} className="hover:bg-[#F6F7F5]/60 transition-colors">
                    <td className="px-6 py-3.5 font-medium text-[#17211C]">{d.memberName}</td>
                    <td className="px-4 py-3.5 text-xs text-[#526259]">
                      {formatPeriodID(d.periodMonth)} · {PAYMENT_METHOD_LABELS[d.method]}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#526259] tabular-nums">
                      {formatDateID(d.depositDate)}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono font-semibold text-[#0F5132] tabular-nums whitespace-nowrap">
                      {formatRupiah(d.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
