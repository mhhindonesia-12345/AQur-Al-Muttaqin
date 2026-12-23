import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, UserPlus, Pencil, Scale, History, Check, X, Loader2, Coins, Printer } from 'lucide-react';
import type {
  AppSettings,
  DepositRecord,
  LivestockRecord,
  MemberRecord,
  MemberUsageRecord,
  ShahibulRecord,
  ShahibulStatus,
} from '../types';
import { LIVESTOCK_IMAGES } from '../types';
import { computeAllMemberBalances, isDeductingStatus } from '../lib/balances';
import { formatRupiah, getHijriLabel, SHAHIBUL_STATUS_LABELS } from '../lib/format';

interface Props {
  settings: AppSettings;
  livestock: LivestockRecord[];
  shahibul: ShahibulRecord[];
  members: MemberRecord[];
  deposits: DepositRecord[];
  memberUsages: MemberUsageRecord[];
  isAdmin: boolean;
  focusYear?: number | null;
  onAddLivestock: () => void;
  onEditLivestock: (animal: LivestockRecord) => void;
  onDeleteLivestock: (animal: LivestockRecord) => void;
  onOpenAssign: (animalId?: string, memberId?: string) => void;
  onUpdateStatus: (id: string, status: ShahibulStatus) => void;
  onUpdateSharePrice: (record: ShahibulRecord, newPrice: number) => Promise<void>;
  onUpdateGroupIuran: (animal: LivestockRecord, iuranPerPerson: number) => Promise<void>;
  onRenameShahibul: (record: ShahibulRecord, newName: string) => Promise<void>;
  onDeleteAssignment: (record: ShahibulRecord) => void;
  onOpenReceipt: (record: ShahibulRecord) => void;
  onSeed2026: () => void;
  seeding2026: boolean;
}

type YearFilter = '2027' | '2026' | 'semua';

export function ShahibulView({
  settings,
  livestock,
  shahibul,
  members,
  deposits,
  memberUsages,
  isAdmin,
  focusYear,
  onAddLivestock,
  onEditLivestock,
  onDeleteLivestock,
  onOpenAssign,
  onUpdateStatus,
  onUpdateSharePrice,
  onUpdateGroupIuran,
  onRenameShahibul,
  onDeleteAssignment,
  onOpenReceipt,
  onSeed2026,
  seeding2026,
}: Props) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [yearFilter, setYearFilter] = useState<YearFilter>(
    String(focusYear ?? settings.activeYear) === '2026' ? '2026' : '2027',
  );

  // Sync default displayed year to settings.activeYear (or explicit focusYear after assignment)
  useEffect(() => {
    const targetYr = focusYear ?? settings.activeYear;
    if (targetYr === 2026) setYearFilter('2026');
    else if (targetYr === 2027) setYearFilter('2027');
  }, [focusYear, settings.activeYear]);

  // Inline rename state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [renaming, setRenaming] = useState(false);

  // Inline sharePrice edit state
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [draftPrice, setDraftPrice] = useState('');
  const [savingPrice, setSavingPrice] = useState(false);

  // Inline group iuran edit state
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [draftGroupIuran, setDraftGroupIuran] = useState('');
  const [savingGroup, setSavingGroup] = useState(false);

  const memberBalances = useMemo(
    () => computeAllMemberBalances(members, deposits, shahibul, memberUsages),
    [members, deposits, shahibul, memberUsages],
  );

  const filteredLivestock = useMemo(
    () => (yearFilter === 'semua' ? livestock : livestock.filter((h) => String(h.year) === yearFilter)),
    [livestock, yearFilter],
  );
  const filteredShahibul = useMemo(
    () =>
      (yearFilter === 'semua' ? shahibul : shahibul.filter((s) => String(s.year) === yearFilter)).sort(
        (a, b) => a.year - b.year || a.animalName.localeCompare(b.animalName, 'id') || a.slotNumber - b.slotNumber,
      ),
    [shahibul, yearFilter],
  );

  const shahibul2026 = shahibul.filter((s) => s.year === 2026);
  const shahibul2027 = shahibul.filter((s) => s.year === 2027);
  const isExact7x25 =
    shahibul2026.length === 7 && shahibul2026.every((s) => s.sharePrice === 2_500_000);

  const memberById = new Map(members.map((m) => [m.id, m]));
  const totalCommitted = filteredShahibul.reduce((acc, s) => acc + s.sharePrice, 0);
  const totalDeducted = filteredShahibul
    .filter((s) => isDeductingStatus(s.status))
    .reduce((acc, s) => acc + s.sharePrice, 0);

  const targetCandidateYear = yearFilter === '2026' ? 2026 : 2027;
  const priorityCandidates = members
    .filter(
      (m) =>
        m.isActive &&
        !m.hasQurbanLastYear &&
        !shahibul.some((s) => s.year === targetCandidateYear && s.memberId === m.id),
    )
    .sort((a, b) => {
      const balA = memberBalances.get(a.id)?.availableBalance ?? a.totalVerifiedSavings;
      const balB = memberBalances.get(b.id)?.availableBalance ?? b.totalVerifiedSavings;
      return balB - balA;
    });

  const activeTitleYear =
    yearFilter === 'semua' ? 'Semua Tahun' : `${yearFilter} (${getHijriLabel(Number(yearFilter))})`;

  const startRename = (record: ShahibulRecord) => {
    setEditingId(record.id);
    setDraftName(record.memberName);
  };

  const commitRename = async (record: ShahibulRecord) => {
    const trimmed = draftName.trim();
    if (trimmed.length < 2 || trimmed === record.memberName) {
      setEditingId(null);
      return;
    }
    setRenaming(true);
    try {
      await onRenameShahibul(record, trimmed);
      setEditingId(null);
      setDraftName('');
    } finally {
      setRenaming(false);
    }
  };

  const startEditPrice = (record: ShahibulRecord) => {
    setEditingPriceId(record.id);
    setDraftPrice(String(record.sharePrice));
  };

  const commitEditPrice = async (record: ShahibulRecord) => {
    const val = Math.round(Number(draftPrice) || 0);
    if (val < 100_000 || val === record.sharePrice) {
      setEditingPriceId(null);
      return;
    }
    setSavingPrice(true);
    try {
      await onUpdateSharePrice(record, val);
      setEditingPriceId(null);
    } finally {
      setSavingPrice(false);
    }
  };

  const startEditGroup = (animal: LivestockRecord) => {
    setEditingGroupId(animal.id);
    setDraftGroupIuran(String(Math.round(animal.price / Math.max(1, animal.slotCapacity))));
  };

  const commitEditGroup = async (animal: LivestockRecord) => {
    const val = Math.round(Number(draftGroupIuran) || 0);
    if (val < 100_000) {
      setEditingGroupId(null);
      return;
    }
    setSavingGroup(true);
    try {
      await onUpdateGroupIuran(animal, val);
      setEditingGroupId(null);
    } finally {
      setSavingGroup(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#17211C] tracking-tight">Panitia Qurban</h1>
          <p className="text-sm text-[#526259] mt-1">
            Menampilkan periode aktif <strong>{activeTitleYear}</strong>. Atur iuran per kelompok/pengurban —
            begitu anggota ditetapkan menjadi pengurban, saldo mereka otomatis berkurang dan langsung tampil di sini.
          </p>
        </div>
        {isAdmin ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onAddLivestock}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#17211C] bg-white border border-[#DFE4E0] hover:bg-[#EDF1EE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Kelompok
            </button>
            <button
              type="button"
              onClick={() => onOpenAssign()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Tetapkan Pengurban
            </button>
          </div>
        ) : null}
      </div>

      {/* Year Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EDF1EE] rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setYearFilter('2027')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              yearFilter === '2027' ? 'bg-white text-[#17211C] shadow-xs' : 'text-[#526259] hover:text-[#17211C]'
            }`}
          >
            2027 (1448 H) · {shahibul2027.length} pengurban
            {settings.activeYear === 2027 ? ' ★' : ''}
          </button>
          <button
            type="button"
            onClick={() => setYearFilter('2026')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              yearFilter === '2026' ? 'bg-white text-[#17211C] shadow-xs' : 'text-[#526259] hover:text-[#17211C]'
            }`}
          >
            2026 (1447 H) · {shahibul2026.length} pengurban
            {settings.activeYear === 2026 ? ' ★' : ''}
          </button>
          <button
            type="button"
            onClick={() => setYearFilter('semua')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              yearFilter === 'semua' ? 'bg-white text-[#17211C] shadow-xs' : 'text-[#526259] hover:text-[#17211C]'
            }`}
          >
            Semua Tahun
          </button>
        </div>

        <p className="text-xs text-[#526259] tabular-nums">
          Total saldo otomatis terpotong ({activeTitleYear}):{' '}
          <strong className="font-mono text-[#0F5132]">{formatRupiah(totalDeducted)}</strong>
        </p>
      </div>

      {/* Prompt to load / reset 2026 into 7 editable names x Rp 2.500.000 */}
      {yearFilter === '2026' && !isExact7x25 && isAdmin ? (
        <div className="bg-white border border-[#DFE4E0] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <History className="w-5 h-5 text-[#9A6314] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-[#17211C]">
                {shahibul2026.length === 0
                  ? 'Muat 7 Nama Pengurban 2026 (1447 H)'
                  : 'Sesuaikan Data 2026 Menjadi 7 Nama × Rp 2.500.000'}
              </h2>
              <p className="text-xs text-[#526259] mt-0.5">
                Menyiapkan 7 slot nama yang siap Anda ganti namanya langsung, masing-masing tercatat setoran
                Rp 2.500.000 dan berstatus <strong>Ditetapkan</strong> (saldo terpotong otomatis Rp 2.500.000).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSeed2026}
            disabled={seeding2026}
            className="px-4 py-2.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            {seeding2026
              ? 'Memproses...'
              : shahibul2026.length === 0
                ? 'Muat 7 Shahibul 2026'
                : 'Terapkan 7 Nama (Rp 2,5 jt)'}
          </button>
        </div>
      ) : null}

      {/* Penentuan Iuran per Kelompok / Pengurban */}
      <section className="bg-white border border-[#DFE4E0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DFE4E0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Coins className="w-4 h-4 text-[#0F5132]" />
            <div>
              <h2 className="text-base font-semibold text-[#17211C]">
                Penentuan Iuran Kelompok / Pengurban · {activeTitleYear}
              </h2>
              <p className="text-xs text-[#526259] mt-0.5">
                {isAdmin
                  ? 'Ubah iuran per pengurban pada suatu kelompok — otomatis memperbarui total harga kelompok dan potongan saldo seluruh pengurban di kelompok tersebut.'
                  : 'Besaran iuran resmi setiap kelompok hewan qurban pada periode ini.'}
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-[#526259] tabular-nums">{filteredLivestock.length} kelompok</span>
        </div>

        {filteredLivestock.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#526259]">
            Belum ada kelompok hewan qurban untuk periode {activeTitleYear}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F6F7F5] text-xs text-[#526259]">
                <tr>
                  <th className="text-left font-medium px-6 py-3">Kelompok / Hewan</th>
                  <th className="text-center font-medium px-4 py-3">Kuota Terisi</th>
                  <th className="text-right font-medium px-4 py-3">Iuran / Pengurban</th>
                  <th className="text-right font-medium px-4 py-3">Total Dana Kelompok</th>
                  <th className="text-right font-medium px-6 py-3">Teralokasi (Ditetapkan)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE4E0]">
                {filteredLivestock.map((animal) => {
                  const slots = shahibul.filter((s) => s.animalId === animal.id);
                  const activeSlots = slots.filter((s) => isDeductingStatus(s.status));
                  const allocatedSum = activeSlots.reduce((acc, s) => acc + s.sharePrice, 0);
                  const perShare = Math.round(animal.price / Math.max(1, animal.slotCapacity));
                  const isEditingThisGroup = editingGroupId === animal.id;

                  return (
                    <tr key={animal.id} className="hover:bg-[#F6F7F5]/60 transition-colors">
                      <td className="px-6 py-3.5">
                        <p className="font-semibold text-[#17211C]">{animal.name}</p>
                        <p className="text-xs text-[#526259] capitalize mt-0.5">
                          {animal.year} ({getHijriLabel(animal.year)}) · {animal.type} · ±{animal.weightKg} kg
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-center font-mono text-xs text-[#17211C] tabular-nums">
                        {slots.length}/{animal.slotCapacity}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {isEditingThisGroup ? (
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              autoFocus
                              min={100000}
                              step={50000}
                              value={draftGroupIuran}
                              onChange={(e) => setDraftGroupIuran(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void commitEditGroup(animal);
                                if (e.key === 'Escape') setEditingGroupId(null);
                              }}
                              className="w-32 px-2 py-1 text-right text-xs font-mono bg-white border border-[#0F5132] rounded-lg focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={savingGroup}
                              onClick={() => void commitEditGroup(animal)}
                              title="Simpan Iuran Kelompok"
                              className="p-1 text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded cursor-pointer"
                            >
                              {savingGroup ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingGroupId(null)}
                              className="p-1 text-[#526259] hover:bg-[#EDF1EE] rounded cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-[#0F5132] tabular-nums">
                              {formatRupiah(perShare)}
                            </span>
                            {isAdmin ? (
                              <button
                                type="button"
                                onClick={() => startEditGroup(animal)}
                                title="Ubah Iuran per Pengurban"
                                className="p-1 text-[#526259] hover:text-[#0F5132] hover:bg-[#E8F2EC] rounded cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs text-[#17211C] tabular-nums whitespace-nowrap">
                        {formatRupiah(animal.price)}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className="font-semibold text-[#17211C]">{formatRupiah(allocatedSum)}</span>
                        <span className="block text-[11px] text-[#526259] mt-0.5">
                          {activeSlots.length} pengurban aktif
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

      {/* Shahibul Decision Table */}
      <section className="bg-white border border-[#DFE4E0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DFE4E0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#17211C]">
              Daftar Pengurban (Shahibul) · {activeTitleYear}
            </h2>
            <p className="text-xs text-[#526259] mt-0.5">
              {isAdmin
                ? 'Status "Ditetapkan" atau "Lunas" otomatis memotong saldo anggota sesuai nominal iuran. Klik ikon pensil untuk ubah nama atau nominal iuran.'
                : 'Daftar resmi pengurban beserta potongan iuran dan sisa saldo tabungan masing-masing.'}
            </p>
          </div>
          <span className="text-xs font-mono text-[#526259] tabular-nums">{filteredShahibul.length} pengurban</span>
        </div>

        {filteredShahibul.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#526259]">
            Belum ada keputusan pengurban untuk {activeTitleYear}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F6F7F5] text-xs text-[#526259]">
                <tr>
                  <th className="text-left font-medium px-6 py-3">No & Nama Pengurban</th>
                  <th className="text-left font-medium px-4 py-3">Kelompok & Tahun</th>
                  <th className="text-right font-medium px-4 py-3">Iuran Ditetapkan</th>
                  <th className="text-right font-medium px-4 py-3">Sisa Saldo Anggota</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-6 py-3">Kwitansi & Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE4E0]">
                {filteredShahibul.map((s) => {
                  const member = memberById.get(s.memberId);
                  const bal = memberBalances.get(s.memberId);
                  const totalSaved = bal?.totalIn ?? member?.totalVerifiedSavings ?? 0;
                  const sisaSaldo = bal?.availableBalance ?? totalSaved - (isDeductingStatus(s.status) ? s.sharePrice : 0);
                  const isEditingThis = editingId === s.id;
                  const isEditingThisPrice = editingPriceId === s.id;
                  const isDeducted = isDeductingStatus(s.status);

                  return (
                    <tr key={s.id} className="hover:bg-[#F6F7F5]/60 transition-colors">
                      <td className="px-6 py-3.5">
                        {isEditingThis ? (
                          <div className="flex items-center gap-2 min-w-[220px]">
                            <input
                              type="text"
                              autoFocus
                              maxLength={100}
                              value={draftName}
                              onChange={(e) => setDraftName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void commitRename(s);
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              className="flex-1 px-2.5 py-1.5 text-sm font-medium bg-white border border-[#0F5132] rounded-lg focus:outline-none"
                              placeholder="Tulis nama shahibul..."
                            />
                            <button
                              type="button"
                              disabled={renaming}
                              onClick={() => void commitRename(s)}
                              title="Simpan Nama"
                              className="p-1.5 text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-lg cursor-pointer"
                            >
                              {renaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              title="Batal"
                              className="p-1.5 text-[#526259] hover:bg-[#EDF1EE] rounded-lg cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono text-[#526259] tabular-nums w-5 shrink-0">
                              {s.slotNumber}.
                            </span>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <p className="font-semibold text-[#17211C]">{s.memberName}</p>
                                {isAdmin ? (
                                  <button
                                    type="button"
                                    onClick={() => startRename(s)}
                                    title="Ganti Nama"
                                    className="p-1 text-[#0F5132] hover:bg-[#E8F2EC] rounded-md transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                ) : null}
                              </div>
                              <p className="text-xs text-[#526259] mt-0.5">
                                {s.priorYearQurban || s.year === 2026
                                  ? 'Sudah qurban 2026'
                                  : 'Prioritas (belum tahun lalu)'}
                                {s.notes ? ` · ${s.notes}` : ''}
                              </p>
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-medium text-[#17211C]">{s.animalName}</p>
                        <p className="text-[#526259] mt-0.5 capitalize">
                          {s.year} ({getHijriLabel(s.year)}) · {s.animalType} · Bagian #{s.slotNumber}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {isEditingThisPrice ? (
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              autoFocus
                              min={100000}
                              step={50000}
                              value={draftPrice}
                              onChange={(e) => setDraftPrice(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void commitEditPrice(s);
                                if (e.key === 'Escape') setEditingPriceId(null);
                              }}
                              className="w-28 px-2 py-1 text-right text-xs font-mono bg-white border border-[#0F5132] rounded-lg focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={savingPrice}
                              onClick={() => void commitEditPrice(s)}
                              className="p-1 text-white bg-[#0F5132] rounded cursor-pointer"
                            >
                              {savingPrice ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPriceId(null)}
                              className="p-1 text-[#526259] hover:bg-[#EDF1EE] rounded cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div>
                            <div className="inline-flex items-center gap-1">
                              <span
                                className={`font-mono font-semibold text-xs tabular-nums ${
                                  isDeducted ? 'text-[#B42318]' : 'text-[#526259]'
                                }`}
                              >
                                {isDeducted ? `-${formatRupiah(s.sharePrice)}` : formatRupiah(s.sharePrice)}
                              </span>
                              {isAdmin ? (
                                <button
                                  type="button"
                                  onClick={() => startEditPrice(s)}
                                  title="Ubah Iuran Pengurban Ini"
                                  className="p-1 text-[#526259] hover:text-[#0F5132] hover:bg-[#E8F2EC] rounded cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              ) : null}
                            </div>
                            <p className="text-[11px] text-[#526259] mt-0.5">
                              {isDeducted ? 'Otomatis terpotong' : 'Belum dipotong'}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <p className={`font-semibold ${sisaSaldo < 0 ? 'text-[#B42318]' : 'text-[#0F5132]'}`}>
                          {sisaSaldo < 0 ? `Kurang ${formatRupiah(Math.abs(sisaSaldo))}` : formatRupiah(sisaSaldo)}
                        </p>
                        <p className="text-[11px] font-sans text-[#526259] mt-0.5">
                          dari setoran {formatRupiah(totalSaved)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        {isAdmin ? (
                          <select
                            value={s.status}
                            onChange={(e) => onUpdateStatus(s.id, e.target.value as ShahibulStatus)}
                            className="text-xs font-medium px-2.5 py-1.5 bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
                          >
                            <option value="direncanakan">{SHAHIBUL_STATUS_LABELS.direncanakan}</option>
                            <option value="ditetapkan">{SHAHIBUL_STATUS_LABELS.ditetapkan}</option>
                            <option value="lunas">{SHAHIBUL_STATUS_LABELS.lunas}</option>
                          </select>
                        ) : (
                          <span
                            className={`text-xs font-semibold ${
                              s.status === 'lunas' || s.status === 'ditetapkan'
                                ? 'text-[#0F5132]'
                                : 'text-[#526259]'
                            }`}
                          >
                            {SHAHIBUL_STATUS_LABELS[s.status]}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(s)}
                            title="Cetak Kwitansi Pembayaran Qurban"
                            className="p-2 text-[#0F5132] hover:bg-[#E8F2EC] rounded-lg cursor-pointer"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {isAdmin && !isEditingThis ? (
                            <button
                              type="button"
                              onClick={() => startRename(s)}
                              title="Ganti Nama"
                              className="p-2 text-[#526259] hover:bg-[#EDF1EE] rounded-lg cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          ) : null}
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={() => onDeleteAssignment(s)}
                              title="Batalkan Penetapan (Kembalikan Saldo)"
                              className="p-2 text-[#B42318] hover:bg-[#FEF3F2] rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Livestock Catalog */}
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <h2 className="text-base font-semibold text-[#17211C]">Katalog Hewan Qurban · {activeTitleYear}</h2>
          <span className="text-xs text-[#526259] tabular-nums">
            Total nilai iuran ({activeTitleYear}):{' '}
            <strong className="font-mono text-[#17211C]">{formatRupiah(totalCommitted)}</strong>
          </span>
        </div>

        {filteredLivestock.length === 0 ? (
          <div className="bg-white border border-[#DFE4E0] rounded-xl p-10 text-center text-sm text-[#526259]">
            Belum ada data hewan qurban untuk periode {activeTitleYear}.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredLivestock.map((animal) => {
              const slots = shahibul.filter((s) => s.animalId === animal.id);
              const perShare = Math.round(animal.price / Math.max(1, animal.slotCapacity));
              const isFull = slots.length >= animal.slotCapacity;
              const imgUrl = LIVESTOCK_IMAGES[animal.imageKey];

              return (
                <div
                  key={animal.id}
                  className="bg-white border border-[#DFE4E0] rounded-xl overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-[4/3] bg-[#E8F2EC] overflow-hidden">
                    {!failedImages[animal.id] ? (
                      <img
                        src={imgUrl}
                        alt={`${animal.name} — ${animal.breed}`}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((prev) => ({ ...prev, [animal.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-[#0F5132]">
                        <Scale className="w-8 h-8 mb-2 opacity-60" />
                        <span className="text-xs font-medium">{animal.name}</span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between text-white">
                      <div>
                        <p className="text-xs text-white/85 capitalize">
                          {animal.year} ({getHijriLabel(animal.year)}) · ±{animal.weightKg} kg
                        </p>
                        <h3 className="text-base font-bold leading-tight">{animal.name}</h3>
                      </div>
                      <span className="text-xs font-mono font-semibold tabular-nums bg-black/45 px-2.5 py-1 rounded-md">
                        {slots.length}/{animal.slotCapacity}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[#DFE4E0]">
                        <div>
                          <p className="text-xs text-[#526259]">Total Kelompok</p>
                          <p className="text-lg font-mono font-semibold text-[#17211C] tabular-nums">
                            {formatRupiah(animal.price)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-[#526259]">
                            {animal.slotCapacity > 1 ? `Iuran (1/${animal.slotCapacity})` : 'Mandiri'}
                          </p>
                          <p className="text-sm font-mono font-semibold text-[#0F5132] tabular-nums">
                            {formatRupiah(perShare)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 text-xs text-[#526259] space-y-1">
                        <p>{animal.breed || animal.type}</p>
                        <p>{animal.provider || 'Peternak Lokal'}</p>
                      </div>

                      <div className="mt-4">
                        <div className="h-1.5 w-full bg-[#EDF1EE] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#0F5132] rounded-full transition-all"
                            style={{ width: `${Math.min(100, (slots.length / animal.slotCapacity) * 100)}%` }}
                          />
                        </div>
                        {slots.length > 0 ? (
                          <p className="mt-2 text-xs text-[#526259] line-clamp-2">
                            {slots.map((s) => s.memberName).join(', ')}
                          </p>
                        ) : (
                          <p className="mt-2 text-xs text-[#526259]">Belum ada pengurban ditetapkan.</p>
                        )}
                      </div>
                    </div>

                    {isAdmin ? (
                      <div className="mt-5 pt-3 border-t border-[#DFE4E0] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenAssign(animal.id)}
                          disabled={isFull}
                          className="flex-1 py-2 px-3 text-xs font-semibold text-[#0F5132] bg-[#E8F2EC] hover:bg-[#D7E9DE] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                        >
                          {isFull ? 'Kuota Penuh' : 'Pilih Pengurban'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditLivestock(animal)}
                          title="Ubah Kelompok"
                          className="p-2 text-[#526259] hover:bg-[#EDF1EE] rounded-lg cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteLivestock(animal)}
                          title="Hapus Kelompok"
                          className="p-2 text-[#B42318] hover:bg-[#FEF3F2] rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Priority Candidates Helper */}
      {yearFilter !== '2026' && priorityCandidates.length > 0 ? (
        <section className="bg-[#E8F2EC]/60 border border-[#C6DEC9] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-[#0F5132]">
            Kandidat Prioritas {targetCandidateYear} Belum Ditetapkan ({priorityCandidates.length} anggota)
          </h3>
          <p className="text-xs text-[#315540] mt-1">
            Anggota berikut belum berqurban tahun sebelumnya. Klik <strong>Tetapkan</strong> untuk langsung
            memasukkan ke Panitia Qurban & memotong saldo sesuai iuran kelompok:
          </p>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {priorityCandidates.slice(0, 6).map((m) => {
              const avail = memberBalances.get(m.id)?.availableBalance ?? m.totalVerifiedSavings;
              return (
                <div
                  key={m.id}
                  className="bg-white border border-[#DFE4E0] rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#17211C] truncate">{m.fullName}</p>
                    <p className="font-mono text-[#0F5132] tabular-nums">{formatRupiah(avail)}</p>
                  </div>
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => onOpenAssign(undefined, m.id)}
                      className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-md shrink-0 cursor-pointer"
                    >
                      Tetapkan
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
