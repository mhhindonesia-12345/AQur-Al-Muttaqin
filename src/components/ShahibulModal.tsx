import React, { useEffect, useMemo, useState } from 'react';
import { X, Loader2, AlertCircle } from 'lucide-react';
import type { LivestockRecord, MemberRecord, ShahibulRecord, ShahibulStatus } from '../types';
import { createShahibulAssignment } from '../lib/dataService';
import { isDeductingStatus, type MemberBalance } from '../lib/balances';
import { formatRupiah, getHijriLabel } from '../lib/format';

interface Props {
  open: boolean;
  onClose: () => void;
  livestock: LivestockRecord[];
  members: MemberRecord[];
  memberBalances: Map<string, MemberBalance>;
  existingAssignments: ShahibulRecord[];
  activeYear: number;
  initialAnimalId?: string;
  initialMemberId?: string;
  userUid: string;
  onSuccess: (msg: string, shouldOpenCommittee: boolean, assignedYear: number) => void;
}

export function ShahibulModal({
  open,
  onClose,
  livestock,
  members,
  memberBalances,
  existingAssignments,
  activeYear,
  initialAnimalId,
  initialMemberId,
  userUid,
  onSuccess,
}: Props) {
  const [selectedYear, setSelectedYear] = useState<number>(activeYear);
  const [animalId, setAnimalId] = useState('');
  const [memberId, setMemberId] = useState('');
  const [sharePriceInput, setSharePriceInput] = useState('');
  const [status, setStatus] = useState<ShahibulStatus>('ditetapkan');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Prefer livestock for the active/selected year; fallback to all if none exist yet
  const yearLivestock = useMemo(() => {
    const matching = livestock.filter((h) => h.year === selectedYear);
    return matching.length > 0 ? matching : livestock;
  }, [livestock, selectedYear]);

  // Sort members so those who did NOT sacrifice last year appear first as priority
  const sortedMembers = useMemo(() => {
    return [...members]
      .filter((m) => m.isActive)
      .sort((a, b) => {
        if (a.hasQurbanLastYear !== b.hasQurbanLastYear) {
          return a.hasQurbanLastYear ? 1 : -1;
        }
        const balA = memberBalances.get(a.id)?.availableBalance ?? a.totalVerifiedSavings;
        const balB = memberBalances.get(b.id)?.availableBalance ?? b.totalVerifiedSavings;
        return balB - balA;
      });
  }, [members, memberBalances]);

  useEffect(() => {
    if (!open) return;
    const initAnimal = initialAnimalId ? livestock.find((h) => h.id === initialAnimalId) : undefined;
    const yr = initAnimal?.year ?? activeYear;
    setSelectedYear(yr);

    const matchingAnimals = livestock.filter((h) => h.year === yr);
    const pool = matchingAnimals.length > 0 ? matchingAnimals : livestock;
    const chosenAnimal = initAnimal ?? pool[0];
    setAnimalId(chosenAnimal?.id || '');
    setSharePriceInput(
      chosenAnimal ? String(Math.round(chosenAnimal.price / Math.max(1, chosenAnimal.slotCapacity))) : '0',
    );

    if (initialMemberId && sortedMembers.some((m) => m.id === initialMemberId)) {
      setMemberId(initialMemberId);
    } else {
      const assignedIds = new Set(existingAssignments.filter((a) => a.year === yr).map((a) => a.memberId));
      const firstPriority = sortedMembers.find((m) => !assignedIds.has(m.id)) || sortedMembers[0];
      setMemberId(firstPriority?.id || '');
    }

    setStatus('ditetapkan');
    setNotes('');
    setError('');
  }, [open, initialAnimalId, initialMemberId, activeYear, livestock, sortedMembers, existingAssignments]);

  if (!open) return null;

  const selectedAnimal = yearLivestock.find((h) => h.id === animalId) ?? livestock.find((h) => h.id === animalId);
  const selectedMember = sortedMembers.find((m) => m.id === memberId);
  const currentAnimalSlots = existingAssignments.filter((a) => a.animalId === animalId);
  const isFull = selectedAnimal ? currentAnimalSlots.length >= selectedAnimal.slotCapacity : false;
  const parsedSharePrice = Math.max(0, Math.round(Number(sharePriceInput) || 0));

  const currentMemberBal = selectedMember
    ? (memberBalances.get(selectedMember.id)?.availableBalance ?? selectedMember.totalVerifiedSavings)
    : 0;
  const willDeduct = isDeductingStatus(status);
  const deductionAmount = willDeduct ? parsedSharePrice : 0;
  const projectedBalance = currentMemberBal - deductionAmount;

  const handleAnimalChange = (nextAnimalId: string) => {
    setAnimalId(nextAnimalId);
    const next = livestock.find((h) => h.id === nextAnimalId);
    if (next) {
      setSharePriceInput(String(Math.round(next.price / Math.max(1, next.slotCapacity))));
      setSelectedYear(next.year);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAnimal || !selectedMember) {
      setError('Pilih kelompok hewan qurban dan anggota terlebih dahulu.');
      return;
    }
    if (isFull) {
      setError(
        `Kuota ${selectedAnimal.name} sudah penuh (${selectedAnimal.slotCapacity}/${selectedAnimal.slotCapacity}).`,
      );
      return;
    }
    if (parsedSharePrice < 100_000) {
      setError('Iuran pengurban minimal Rp 100.000.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const assignedYear = selectedAnimal.year || selectedYear;
      await createShahibulAssignment(
        {
          year: assignedYear,
          animal: selectedAnimal,
          member: selectedMember,
          slotNumber: currentAnimalSlots.length + 1,
          status,
          sharePrice: parsedSharePrice,
          notes,
        },
        userUid,
      );
      const msg = willDeduct
        ? `${selectedMember.fullName} ditetapkan sebagai pengurban ${assignedYear} (${selectedAnimal.name}). Saldo otomatis berkurang ${formatRupiah(parsedSharePrice)}.`
        : `${selectedMember.fullName} masuk daftar rencana pengurban ${assignedYear}. Saldo belum dipotong.`;
      onSuccess(msg, willDeduct, assignedYear);
      onClose();
    } catch {
      setError('Gagal menetapkan Shahibul Qurban.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17211C]/50 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-white border border-[#DFE4E0] rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DFE4E0]">
          <div>
            <h2 className="text-base font-bold text-[#17211C]">
              Tetapkan Pengurban {selectedYear} ({getHijriLabel(selectedYear)})
            </h2>
            <p className="text-xs text-[#526259] mt-0.5">
              Begitu ditetapkan, saldo anggota otomatis berkurang dan langsung masuk menu Panitia Qurban
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#526259] hover:bg-[#EDF1EE] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#17211C] mb-1.5">Kelompok / Hewan Qurban</label>
            <select
              value={animalId}
              onChange={(e) => handleAnimalChange(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
            >
              {yearLivestock.map((h) => {
                const used = existingAssignments.filter((a) => a.animalId === h.id).length;
                const perSlot = Math.round(h.price / Math.max(1, h.slotCapacity));
                return (
                  <option key={h.id} value={h.id}>
                    [{h.year}] {h.name} · {used}/{h.slotCapacity} terisi · Iuran {formatRupiah(perSlot)}
                  </option>
                );
              })}
            </select>
            {selectedAnimal ? (
              <p className="mt-1.5 text-xs text-[#526259]">
                Terisi {currentAnimalSlots.length} dari {selectedAnimal.slotCapacity} pengurban · Tahun{' '}
                {selectedAnimal.year} ({getHijriLabel(selectedAnimal.year)})
              </p>
            ) : null}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#17211C] mb-1.5">
              Pilih Anggota (Diurutkan Prioritas)
            </label>
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
            >
              {sortedMembers.map((m) => {
                const bal = memberBalances.get(m.id)?.availableBalance ?? m.totalVerifiedSavings;
                return (
                  <option key={m.id} value={m.id}>
                    {m.hasQurbanLastYear ? `[Sudah Qurban ${activeYear - 1}] ` : '[Prioritas] '}
                    {m.fullName} — Saldo Sisa {formatRupiah(bal)}
                  </option>
                );
              })}
            </select>
          </div>

          {selectedMember?.hasQurbanLastYear ? (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FAF2E1] border border-[#EAD4A3] text-xs text-[#7C4D0B]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Catatan Prioritas:</strong> {selectedMember.fullName} tercatat sudah berqurban pada tahun{' '}
                {activeYear - 1}. Pastikan sudah dimusyawarahkan dengan keluarga agar anggota yang belum pernah
                berqurban tetap diprioritaskan.
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">
                Iuran Pengurban Periode Ini (Rp)
              </label>
              <input
                type="number"
                required
                min={100000}
                step={50000}
                value={sharePriceInput}
                onChange={(e) => setSharePriceInput(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Status Keputusan</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ShahibulStatus)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              >
                <option value="ditetapkan">Ditetapkan (Langsung Potong Saldo)</option>
                <option value="lunas">Lunas (Langsung Potong Saldo)</option>
                <option value="direncanakan">Direncanakan (Belum Potong Saldo)</option>
              </select>
            </div>
          </div>

          {/* Live Balance Deduction Preview */}
          {selectedMember ? (
            <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#DFE4E0] text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[#526259]">Saldo Tersedia Saat Ini</span>
                <span className="font-mono font-semibold text-[#17211C] tabular-nums">
                  {formatRupiah(currentMemberBal)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#526259]">
                  {willDeduct ? 'Potongan Iuran Otomatis' : 'Potongan (Status Rencana)'}
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    willDeduct ? 'text-[#B42318]' : 'text-[#526259]'
                  }`}
                >
                  {willDeduct ? `-${formatRupiah(deductionAmount)}` : 'Rp 0'}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-[#DFE4E0]">
                <span className="font-medium text-[#17211C]">Sisa Saldo Setelah Disimpan</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    projectedBalance < 0 ? 'text-[#B42318]' : 'text-[#0F5132]'
                  }`}
                >
                  {projectedBalance < 0
                    ? `Kurang ${formatRupiah(Math.abs(projectedBalance))}`
                    : formatRupiah(projectedBalance)}
                </span>
              </div>
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-medium text-[#17211C] mb-1.5">Catatan Keputusan (opsional)</label>
            <input
              type="text"
              maxLength={240}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Misal: hasil musyawarah keluarga malam Jumat"
              className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
            />
          </div>

          {error ? (
            <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2">{error}</p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-[#526259] hover:bg-[#EDF1EE] rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || isFull || livestock.length === 0 || sortedMembers.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {willDeduct ? 'Tetapkan & Potong Saldo' : 'Simpan Rencana'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
