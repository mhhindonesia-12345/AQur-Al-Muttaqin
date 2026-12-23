import React, { useEffect, useState } from 'react';
import { X, Loader2, MinusCircle } from 'lucide-react';
import type { MemberRecord, MemberUsageCategory } from '../types';
import { createMemberUsage } from '../lib/dataService';
import { formatRupiah, getTodayISO } from '../lib/format';

interface Props {
  open: boolean;
  onClose: () => void;
  member: MemberRecord | null;
  availableBalance: number;
  userUid: string;
  onSuccess: (msg: string) => void;
}

const USAGE_LABELS: Record<MemberUsageCategory, string> = {
  qurban: 'Pembayaran / Alokasi Hewan Qurban',
  penarikan: 'Penarikan Dana Anggota',
  operasional: 'Biaya Operasional / Pemotongan',
  koreksi: 'Koreksi Saldo (Pengurangan)',
};

export function BalanceAdjustModal({ open, onClose, member, availableBalance, userUid, onSuccess }: Props) {
  const [amount, setAmount] = useState('500000');
  const [category, setCategory] = useState<MemberUsageCategory>('penarikan');
  const [usageDate, setUsageDate] = useState(getTodayISO());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setAmount('500000');
      setCategory('penarikan');
      setUsageDate(getTodayISO());
      setNote('');
      setError('');
    }
  }, [open]);

  if (!open || !member) return null;

  const numAmount = Math.round(Number(amount) || 0);
  const projectedBalance = availableBalance - numAmount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (numAmount < 1000) {
      setError('Nominal pengurangan minimal Rp 1.000.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await createMemberUsage(
        {
          memberId: member.id,
          memberName: member.fullName,
          amount: numAmount,
          usageDate,
          category,
          note: note.trim(),
        },
        userUid,
      );
      onSuccess(`Dana ${member.fullName} berkurang ${formatRupiah(numAmount)} (${USAGE_LABELS[category]}).`);
      onClose();
    } catch {
      setError('Gagal mencatat pengurangan dana anggota.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17211C]/50 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white border border-[#DFE4E0] rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DFE4E0]">
          <div className="flex items-center gap-2.5">
            <MinusCircle className="w-5 h-5 text-[#B42318]" />
            <div>
              <h2 className="text-base font-bold text-[#17211C]">Kurangi / Gunakan Dana Anggota</h2>
              <p className="text-xs text-[#526259]">{member.fullName}</p>
            </div>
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
          <div className="p-3.5 rounded-lg bg-[#F6F7F5] border border-[#DFE4E0] text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[#526259]">Saldo Tersedia Saat Ini</span>
              <span className="font-mono font-semibold text-[#17211C] tabular-nums">
                {formatRupiah(availableBalance)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-1.5 border-t border-[#DFE4E0]">
              <span className="text-[#526259]">Perkiraan Saldo Setelah Pengurangan</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  projectedBalance < 0 ? 'text-[#B42318]' : 'text-[#0F5132]'
                }`}
              >
                {formatRupiah(projectedBalance)}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#17211C] mb-1.5">Nominal Pengurangan (Rp)</label>
            <input
              type="number"
              required
              min={1000}
              step={1000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Jenis Penggunaan</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MemberUsageCategory)}
                className="w-full px-3 py-2.5 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              >
                {(Object.keys(USAGE_LABELS) as MemberUsageCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {USAGE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Tanggal</label>
              <input
                type="date"
                required
                value={usageDate}
                onChange={(e) => setUsageDate(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#17211C] mb-1.5">Keterangan / Alasan</label>
            <input
              type="text"
              maxLength={240}
              required
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Misal: ditarik untuk keperluan mendadak / tambahan biaya hewan"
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
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#B42318] hover:bg-[#911C13] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Catat Pengurangan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
