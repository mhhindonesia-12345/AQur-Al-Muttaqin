import React, { Fragment, useMemo, useState } from 'react';
import {
  Plus,
  Minus,
  Search,
  Pencil,
  Trash2,
  MessageSquare,
  ChevronDown,
  ChevronRight,
  Award,
  Printer,
} from 'lucide-react';
import type {
  AppSettings,
  DepositRecord,
  MemberPrivateContact,
  MemberRecord,
  MemberUsageCategory,
  MemberUsageRecord,
  ShahibulRecord,
} from '../types';
import { computeAllMemberBalances } from '../lib/balances';
import {
  buildWhatsAppLink,
  formatDateID,
  formatPeriodID,
  formatRupiah,
  getCurrentPeriod,
  getHijriLabel,
  isPeriodOverdue,
  SHAHIBUL_STATUS_LABELS,
} from '../lib/format';

interface Props {
  settings: AppSettings;
  members: MemberRecord[];
  contacts: Record<string, MemberPrivateContact>;
  deposits: DepositRecord[];
  shahibul: ShahibulRecord[];
  memberUsages: MemberUsageRecord[];
  isAdmin: boolean;
  onAddMember: () => void;
  onEditMember: (member: MemberRecord) => void;
  onDeleteMember: (member: MemberRecord) => void;
  onQuickDeposit: (memberId: string) => void;
  onAdjustBalance: (member: MemberRecord, availableBalance: number) => void;
  onAssignShahibul: (memberId: string) => void;
  onDeleteUsage: (usage: MemberUsageRecord) => void;
  onOpenShahibulReceipt: (record: ShahibulRecord) => void;
  onOpenUsageReceipt: (usage: MemberUsageRecord) => void;
}

type MemberFilter = 'semua' | 'prioritas' | 'sudah_qurban' | 'belum_setor';

const USAGE_CATEGORY_LABELS: Record<MemberUsageCategory, string> = {
  qurban: 'Qurban',
  penarikan: 'Penarikan',
  operasional: 'Operasional',
  koreksi: 'Koreksi',
};

export function MembersView({
  settings,
  members,
  contacts,
  deposits,
  shahibul,
  memberUsages,
  isAdmin,
  onAddMember,
  onEditMember,
  onDeleteMember,
  onQuickDeposit,
  onAdjustBalance,
  onAssignShahibul,
  onDeleteUsage,
  onOpenShahibulReceipt,
  onOpenUsageReceipt,
}: Props) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<MemberFilter>('semua');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const currentPeriod = getCurrentPeriod();
  const overdue = isPeriodOverdue(settings.dueDayOfMonth);

  const paidThisMonthIds = useMemo(() => {
    const s = new Set<string>();
    deposits.forEach((d) => {
      if (d.status === 'terverifikasi' && d.periodMonth === currentPeriod) {
        s.add(d.memberId);
      }
    });
    return s;
  }, [deposits, currentPeriod]);

  const memberBalances = useMemo(
    () => computeAllMemberBalances(members, deposits, shahibul, memberUsages),
    [members, deposits, shahibul, memberUsages],
  );

  const totals = useMemo(() => {
    let totalIn = 0;
    let totalUsed = 0;
    let totalAvailable = 0;
    memberBalances.forEach((b) => {
      totalIn += b.totalIn;
      totalUsed += b.totalUsed;
      totalAvailable += b.availableBalance;
    });
    return { totalIn, totalUsed, totalAvailable };
  }, [memberBalances]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members
      .filter((m) => {
        if (filter === 'prioritas' && m.hasQurbanLastYear) return false;
        if (filter === 'sudah_qurban' && !m.hasQurbanLastYear) return false;
        if (filter === 'belum_setor' && paidThisMonthIds.has(m.id)) return false;
        if (!q) return true;
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.familyGroup.toLowerCase().includes(q) ||
          m.relationLabel.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.hasQurbanLastYear !== b.hasQurbanLastYear) return a.hasQurbanLastYear ? 1 : -1;
        return a.fullName.localeCompare(b.fullName, 'id');
      });
  }, [members, filter, search, paidThisMonthIds]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const buildReminderHref = (m: MemberRecord) => {
    const phone = contacts[m.id]?.phone || '';
    const bal = memberBalances.get(m.id);
    const avail = bal?.availableBalance ?? m.totalVerifiedSavings;
    const msg = [
      `Assalamu'alaikum Wr. Wb. ${m.fullName},`,
      '',
      `Pengingat lembut setoran Tabungan Qurban AQur ${settings.organizationName} untuk periode *${formatPeriodID(currentPeriod)}*.`,
      `Target iuran bulan ini: *${formatRupiah(m.monthlyTarget || settings.defaultMonthlyTarget)}*`,
      `Jatuh tempo: tanggal ${settings.dueDayOfMonth} setiap bulan.`,
      `Total setoran Anda: *${formatRupiah(bal?.totalIn ?? m.totalVerifiedSavings)}*`,
      `Dana digunakan (Qurban/lainnya): *${formatRupiah(bal?.totalUsed ?? 0)}*`,
      `Saldo sisa tersedia: *${formatRupiah(avail)}*`,
      '',
      `Pembayaran digital:`,
      `• ${settings.treasurerBank}: ${settings.treasurerAccountNo} (a.n. ${settings.treasurerName})`,
      `• QRIS: ${settings.qrisMerchantName}`,
      '',
      `Jazakallah khairan katsiran. Semoga Allah mudahkan niat qurban keluarga kita.`,
    ].join('\n');
    return buildWhatsAppLink(phone, msg);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#17211C] tracking-tight">Anggota Keluarga & Saldo</h1>
          <p className="text-sm text-[#526259] mt-1">
            Dana anggota bertambah saat setoran diverifikasi (<strong className="text-[#0F5132]">+</strong>) dan
            berkurang otomatis saat ditetapkan sebagai pengurban di <strong>Panitia Qurban</strong> atau melalui
            penarikan manual (<strong className="text-[#B42318]">−</strong>).
          </p>
        </div>
        {isAdmin ? (
          <button
            type="button"
            onClick={onAddMember}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Anggota
          </button>
        ) : null}
      </div>

      {/* 3-Card Balance Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
          <p className="text-xs text-[#526259]">Total Setoran Anggota (+)</p>
          <p className="mt-1.5 text-xl font-mono font-semibold text-[#0F5132] tabular-nums">
            {formatRupiah(totals.totalIn)}
          </p>
          <p className="mt-1 text-xs text-[#526259]">{members.length} anggota terdaftar</p>
        </div>
        <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
          <p className="text-xs text-[#526259]">Total Dana Digunakan (−)</p>
          <p className="mt-1.5 text-xl font-mono font-semibold text-[#B42318] tabular-nums">
            {formatRupiah(totals.totalUsed)}
          </p>
          <p className="mt-1 text-xs text-[#526259]">Penetapan pengurban & penarikan manual</p>
        </div>
        <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
          <p className="text-xs text-[#526259]">Total Saldo Bersih Tersedia</p>
          <p
            className={`mt-1.5 text-xl font-mono font-semibold tabular-nums ${
              totals.totalAvailable < 0 ? 'text-[#B42318]' : 'text-[#17211C]'
            }`}
          >
            {totals.totalAvailable < 0
              ? `Kurang ${formatRupiah(Math.abs(totals.totalAvailable))}`
              : formatRupiah(totals.totalAvailable)}
          </p>
          <p className="mt-1 text-xs text-[#526259]">Setoran masuk dikurangi dana digunakan</p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-[#DFE4E0] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F6F7F5] rounded-lg">
          {(
            [
              ['semua', `Semua (${members.length})`],
              ['prioritas', `Prioritas (${members.filter((m) => !m.hasQurbanLastYear).length})`],
              [
                'sudah_qurban',
                `Sudah Qurban ${settings.activeYear - 1} (${members.filter((m) => m.hasQurbanLastYear).length})`,
              ],
              ['belum_setor', `Belum Setor (${members.filter((m) => !paidThisMonthIds.has(m.id)).length})`],
            ] as [MemberFilter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filter === key ? 'bg-white text-[#17211C] shadow-xs' : 'text-[#526259] hover:text-[#17211C]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="w-4 h-4 text-[#526259] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau RT..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#F6F7F5] border border-[#DFE4E0] rounded-lg focus:outline-none focus:bg-white focus:border-[#0F5132]"
          />
        </div>
      </div>

      {/* Members Table */}
      <div className="bg-white border border-[#DFE4E0] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-[#526259]">Tidak ada anggota yang sesuai dengan pencarian atau filter.</p>
            {isAdmin && members.length === 0 ? (
              <button
                type="button"
                onClick={onAddMember}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F5132] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Anggota Pertama
              </button>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F6F7F5] text-xs text-[#526259]">
                <tr>
                  <th className="text-left font-medium px-6 py-3">Nama & Kelompok</th>
                  <th className="text-left font-medium px-4 py-3">Prioritas Qurban</th>
                  <th className="text-right font-medium px-4 py-3">Setoran Masuk (+)</th>
                  <th className="text-right font-medium px-4 py-3">Dana Digunakan (−)</th>
                  <th className="text-right font-medium px-4 py-3">Saldo Sisa</th>
                  <th className="text-right font-medium px-6 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE4E0]">
                {filtered.map((m) => {
                  const hasPaid = paidThisMonthIds.has(m.id);
                  const bal = memberBalances.get(m.id)!;
                  const hasDetails = bal.activeAssignments.length > 0 || bal.manualUsages.length > 0;
                  const isExpanded = Boolean(expandedIds[m.id]);

                  return (
                    <Fragment key={m.id}>
                      <tr className="hover:bg-[#F6F7F5]/60 transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex items-start gap-2">
                            {hasDetails ? (
                              <button
                                type="button"
                                onClick={() => toggleExpand(m.id)}
                                title={isExpanded ? 'Tutup rincian penggunaan' : 'Lihat rincian penggunaan dana'}
                                className="mt-0.5 p-0.5 text-[#526259] hover:text-[#17211C] hover:bg-[#EDF1EE] rounded cursor-pointer"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-4 h-4" />
                                ) : (
                                  <ChevronRight className="w-4 h-4" />
                                )}
                              </button>
                            ) : (
                              <span className="w-5 shrink-0" />
                            )}
                            <div>
                              <p className="font-semibold text-[#17211C]">{m.fullName}</p>
                              <p className="text-xs text-[#526259] mt-0.5">
                                {m.relationLabel || 'Anggota'} · {m.familyGroup || 'Keluarga Besar'}
                                {isAdmin && contacts[m.id]?.phone ? ` · ${contacts[m.id].phone}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          {m.hasQurbanLastYear ? (
                            <div className="text-xs">
                              <span className="font-semibold text-[#9A6314]">
                                Sudah Qurban {settings.activeYear - 1}
                              </span>
                              <span className="block text-[#526259] mt-0.5">Giliran berikutnya</span>
                            </div>
                          ) : (
                            <div className="text-xs">
                              <span className="font-semibold text-[#0F5132]">Prioritas {settings.activeYear}</span>
                              <span className="block text-[#526259] mt-0.5">
                                {m.lastQurbanYear > 0
                                  ? `Terakhir ${m.lastQurbanYear}`
                                  : 'Belum pernah berqurban'}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-4 text-right whitespace-nowrap">
                          <p className="font-mono font-semibold text-[#0F5132] tabular-nums">
                            {formatRupiah(bal.totalIn)}
                          </p>
                          <p
                            className={`text-xs mt-0.5 ${
                              hasPaid ? 'text-[#526259]' : overdue ? 'text-[#B42318]' : 'text-[#9A6314]'
                            }`}
                          >
                            {hasPaid
                              ? `${formatPeriodID(currentPeriod, true)} lunas`
                              : overdue
                                ? 'Terlambat setor'
                                : 'Belum setor bln ini'}
                          </p>
                        </td>
                        <td className="px-4 py-4 text-right whitespace-nowrap">
                          <p
                            className={`font-mono font-semibold tabular-nums ${
                              bal.totalUsed > 0 ? 'text-[#B42318]' : 'text-[#526259]'
                            }`}
                          >
                            {bal.totalUsed > 0 ? `-${formatRupiah(bal.totalUsed)}` : formatRupiah(0)}
                          </p>
                          {bal.totalUsed > 0 ? (
                            <p className="text-[11px] text-[#526259] mt-0.5">
                              {bal.qurbanUsed > 0 ? `Qurban ${formatRupiah(bal.qurbanUsed)}` : ''}
                              {bal.qurbanUsed > 0 && bal.manualUsed > 0 ? ' · ' : ''}
                              {bal.manualUsed > 0 ? `Lain ${formatRupiah(bal.manualUsed)}` : ''}
                            </p>
                          ) : (
                            <p className="text-[11px] text-[#526259] mt-0.5">Belum terpakai</p>
                          )}
                        </td>
                        <td className="px-4 py-4 text-right whitespace-nowrap">
                          <p
                            className={`font-mono font-bold tabular-nums ${
                              bal.availableBalance < 0 ? 'text-[#B42318]' : 'text-[#17211C]'
                            }`}
                          >
                            {bal.availableBalance < 0
                              ? `Kurang ${formatRupiah(Math.abs(bal.availableBalance))}`
                              : formatRupiah(bal.availableBalance)}
                          </p>
                          <p className="text-[11px] text-[#526259] mt-0.5">
                            {bal.availableBalance < 0
                              ? 'Perlu pelunasan'
                              : bal.qurbanUsed > 0 && bal.availableBalance === 0
                                ? 'Terpakai penuh'
                                : 'Tersedia'}
                          </p>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onQuickDeposit(m.id)}
                              title="Tambah Setoran (+)"
                              className="p-1.5 text-[#0F5132] hover:bg-[#E8F2EC] rounded-lg transition-colors cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                            {isAdmin ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onAdjustBalance(m, bal.availableBalance)}
                                  title="Kurangi / Gunakan Dana (−)"
                                  className="p-1.5 text-[#B42318] hover:bg-[#FEF3F2] rounded-lg transition-colors cursor-pointer"
                                >
                                  <Minus className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onAssignShahibul(m.id)}
                                  title="Tetapkan Sebagai Pengurban (Potong Saldo & Masuk Panitia)"
                                  className="p-1.5 text-[#9A6314] hover:bg-[#FAF2E1] rounded-lg transition-colors cursor-pointer"
                                >
                                  <Award className="w-4 h-4" />
                                </button>
                              </>
                            ) : null}
                            {isAdmin && !hasPaid ? (
                              <a
                                href={buildReminderHref(m)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Kirim Pengingat WhatsApp"
                                className="p-1.5 text-[#0F5132] hover:bg-[#E8F2EC] rounded-lg transition-colors"
                              >
                                <MessageSquare className="w-4 h-4" />
                              </a>
                            ) : null}
                            {isAdmin ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onEditMember(m)}
                                  title="Ubah Anggota"
                                  className="p-1.5 text-[#526259] hover:bg-[#EDF1EE] rounded-lg transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteMember(m)}
                                  title="Hapus Anggota"
                                  className="p-1.5 text-[#B42318] hover:bg-[#FEF3F2] rounded-lg transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && hasDetails ? (
                        <tr className="bg-[#F6F7F5]/70">
                          <td colSpan={6} className="px-6 sm:px-12 py-3.5">
                            <div className="space-y-2 text-xs">
                              <p className="font-semibold text-[#17211C]">
                                Rincian Penggunaan Dana · {m.fullName}
                              </p>
                              {bal.activeAssignments.map((s) => (
                                <div
                                  key={s.id}
                                  className="flex items-center justify-between gap-4 bg-white border border-[#DFE4E0] rounded-lg px-3.5 py-2"
                                >
                                  <div>
                                    <p className="font-medium text-[#17211C]">
                                      Otomatis · Qurban {s.year} ({getHijriLabel(s.year)}) — {s.animalName}
                                    </p>
                                    <p className="text-[#526259] mt-0.5">
                                      Status: {SHAHIBUL_STATUS_LABELS[s.status]} · Bagian #{s.slotNumber}
                                      {s.notes ? ` · ${s.notes}` : ''}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="font-mono font-semibold text-[#B42318] tabular-nums whitespace-nowrap">
                                      -{formatRupiah(s.sharePrice)}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => onOpenShahibulReceipt(s)}
                                      title="Cetak Kwitansi Pembayaran Qurban"
                                      className="p-1 text-[#0F5132] hover:bg-[#E8F2EC] rounded cursor-pointer"
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                              {bal.manualUsages.map((u) => (
                                <div
                                  key={u.id}
                                  className="flex items-center justify-between gap-4 bg-white border border-[#DFE4E0] rounded-lg px-3.5 py-2"
                                >
                                  <div>
                                    <p className="font-medium text-[#17211C]">
                                      {USAGE_CATEGORY_LABELS[u.category]} · {formatDateID(u.usageDate)}
                                    </p>
                                    <p className="text-[#526259] mt-0.5">{u.note || 'Pengurangan dana anggota'}</p>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="font-mono font-semibold text-[#B42318] tabular-nums whitespace-nowrap">
                                      -{formatRupiah(u.amount)}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => onOpenUsageReceipt(u)}
                                      title="Cetak Kwitansi Penggunaan Dana"
                                      className="p-1 text-[#0F5132] hover:bg-[#E8F2EC] rounded cursor-pointer"
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                    </button>
                                    {isAdmin ? (
                                      <button
                                        type="button"
                                        onClick={() => onDeleteUsage(u)}
                                        title="Hapus catatan pengurangan"
                                        className="p-1 text-[#B42318] hover:bg-[#FEF3F2] rounded cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    ) : null}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
