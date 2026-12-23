import React, { useEffect, useState } from 'react';
import { X, Loader2 } from 'lucide-react';
import type { AppSettings, DepositStatus, MemberRecord, PaymentMethod } from '../types';
import { generateReferenceNo, getCurrentPeriod, getTodayISO, PAYMENT_METHOD_LABELS, formatRupiah } from '../lib/format';
import { createDeposit } from '../lib/dataService';

interface Props {
  open: boolean;
  onClose: () => void;
  members: MemberRecord[];
  settings: AppSettings;
  userUid: string;
  isAdmin: boolean;
  initialMemberId?: string;
  initialMethod?: PaymentMethod;
  onSuccess: (message: string) => void;
}

const PRESET_AMOUNTS = [100000, 250000, 350000, 500000, 1000000];

export function DepositModal({
  open,
  onClose,
  members,
  settings,
  userUid,
  isAdmin,
  initialMemberId,
  initialMethod = 'qris',
  onSuccess,
}: Props) {
  const [memberId, setMemberId] = useState(initialMemberId || members[0]?.id || '');
  const [amount, setAmount] = useState(String(settings.defaultMonthlyTarget || 350000));
  const [periodMonth, setPeriodMonth] = useState(getCurrentPeriod());
  const [depositDate, setDepositDate] = useState(getTodayISO());
  const [method, setMethod] = useState<PaymentMethod>(initialMethod);
  const [referenceNo, setReferenceNo] = useState(generateReferenceNo(initialMethod));
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<DepositStatus>(isAdmin ? 'terverifikasi' : 'menunggu');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      const nextMember = initialMemberId || members[0]?.id || '';
      setMemberId(nextMember);
      const selected = members.find((m) => m.id === nextMember);
      setAmount(String(selected?.monthlyTarget || settings.defaultMonthlyTarget || 350000));
      setPeriodMonth(getCurrentPeriod());
      setDepositDate(getTodayISO());
      setMethod(initialMethod);
      setReferenceNo(generateReferenceNo(initialMethod));
      setNote('');
      setStatus(isAdmin ? 'terverifikasi' : 'menunggu');
      setError('');
    }
  }, [open, initialMemberId, initialMethod, members, settings.defaultMonthlyTarget, isAdmin]);

  if (!open) return null;

  const handleMethodChange = (next: PaymentMethod) => {
    setMethod(next);
    setReferenceNo(generateReferenceNo(next));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const member = members.find((m) => m.id === memberId);
    const numAmount = Math.round(Number(amount));
    if (!member) {
      setError('Pilih anggota keluarga terlebih dahulu.');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount < 1000) {
      setError('Nominal setoran minimal Rp 1.000.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await createDeposit(
        {
          memberId: member.id,
          memberName: member.fullName,
          amount: numAmount,
          periodMonth,
          depositDate,
          method,
          referenceNo,
          note,
          status: isAdmin ? status : 'menunggu',
        },
        userUid,
        isAdmin,
      );
      onSuccess(
        isAdmin && status === 'terverifikasi'
          ? `Setoran ${member.fullName} sebesar ${formatRupiah(numAmount)} berhasil dicatat & diverifikasi.`
          : `Konfirmasi setoran ${member.fullName} sebesar ${formatRupiah(numAmount)} dikirim (menunggu verifikasi).`,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? 'Gagal menyimpan setoran. Periksa koneksi & data Anda.' : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17211C]/50 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-white border border-[#DFE4E0] rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DFE4E0] sticky top-0 bg-white">
          <div>
            <h2 className="text-base font-bold text-[#17211C]">
              {isAdmin ? 'Catat Setoran Qurban' : 'Konfirmasi Pembayaran Setoran'}
            </h2>
            <p className="text-xs text-[#526259] mt-0.5">Tabungan Qurban {settings.organizationName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#526259] hover:bg-[#EDF1EE] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {members.length === 0 ? (
            <p className="text-sm text-[#9A6314] bg-[#FAF2E1] rounded-lg p-3">
              Belum ada anggota keluarga terdaftar. Tambahkan anggota terlebih dahulu sebelum mencatat setoran.
            </p>
          ) : null}

          <div>
            <label className="block text-xs font-medium text-[#17211C] mb-1.5">Anggota Keluarga</label>
            <select
              value={memberId}
              onChange={(e) => {
                setMemberId(e.target.value);
                const m = members.find((item) => item.id === e.target.value);
                if (m && m.monthlyTarget > 0) setAmount(String(m.monthlyTarget));
              }}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              required
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} {m.familyGroup ? `(${m.familyGroup})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#17211C] mb-1.5">Nominal Setoran (Rp)</label>
            <input
              type="number"
              min={1000}
              step={1000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              required
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRESET_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(String(val))}
                  className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                    Number(amount) === val
                      ? 'border-[#0F5132] bg-[#E8F2EC] text-[#0F5132] font-semibold'
                      : 'border-[#DFE4E0] bg-white text-[#526259] hover:border-[#0F5132]/40'
                  }`}
                >
                  {val / 1000} rb
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Untuk Periode Bulan</label>
              <input
                type="month"
                value={periodMonth}
                onChange={(e) => setPeriodMonth(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Tanggal Setor</label>
              <input
                type="date"
                value={depositDate}
                onChange={(e) => setDepositDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Metode Pembayaran</label>
              <select
                value={method}
                onChange={(e) => handleMethodChange(e.target.value as PaymentMethod)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              >
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((key) => (
                  <option key={key} value={key}>
                    {PAYMENT_METHOD_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">No. Referensi / Bukti</label>
              <input
                type="text"
                maxLength={64}
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="Contoh: BSI-2612-XXXX"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>

          {method === 'transfer_bsi' || method === 'transfer_ntb' || method === 'qris' || method === 'ewallet' ? (
            <div className="bg-[#F6F7F5] border border-[#DFE4E0] rounded-lg px-4 py-3 text-xs text-[#526259] leading-relaxed">
              {method === 'qris' && (
                <span>
                  QRIS <strong className="text-[#17211C]">{settings.qrisMerchantName}</strong> · NMID{' '}
                  <span className="font-mono">{settings.qrisNmid}</span>
                </span>
              )}
              {method === 'transfer_bsi' && (
                <span>
                  {settings.treasurerBank}:{' '}
                  <strong className="font-mono text-[#17211C]">{settings.treasurerAccountNo}</strong> a.n.{' '}
                  {settings.treasurerName}
                </span>
              )}
              {method === 'transfer_ntb' && (
                <span>
                  {settings.secondaryBank}:{' '}
                  <strong className="font-mono text-[#17211C]">{settings.secondaryAccountNo}</strong> a.n.{' '}
                  {settings.treasurerName}
                </span>
              )}
              {method === 'ewallet' && (
                <span>
                  Dompet Digital: <strong className="font-mono text-[#17211C]">{settings.ewalletInfo}</strong>
                </span>
              )}
            </div>
          ) : null}

          {isAdmin ? (
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Status Verifikasi</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStatus('terverifikasi')}
                  className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    status === 'terverifikasi'
                      ? 'bg-[#E8F2EC] border-[#0F5132] text-[#0F5132]'
                      : 'bg-white border-[#DFE4E0] text-[#526259]'
                  }`}
                >
                  Langsung Terverifikasi
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('menunggu')}
                  className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    status === 'menunggu'
                      ? 'bg-[#FAF2E1] border-[#9A6314] text-[#9A6314]'
                      : 'bg-white border-[#DFE4E0] text-[#526259]'
                  }`}
                >
                  Menunggu Cek Mutasi
                </button>
              </div>
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-medium text-[#17211C] mb-1.5">Catatan (opsional)</label>
            <input
              type="text"
              maxLength={240}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Misal: titipan bulan depan / pelunasan"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
            />
          </div>

          {error ? (
            <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2">{error}</p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-[#526259] hover:bg-[#EDF1EE] rounded-lg transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || members.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {isAdmin ? 'Simpan Setoran' : 'Kirim Konfirmasi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
