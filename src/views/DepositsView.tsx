import React, { useMemo, useState } from 'react';
import { Plus, Search, CheckCircle2, XCircle, Trash2, Printer } from 'lucide-react';
import type { AppSettings, DepositRecord, DepositStatus, PaymentMethod } from '../types';
import {
  DEPOSIT_STATUS_LABELS,
  formatDateID,
  formatPeriodID,
  formatRupiah,
  PAYMENT_METHOD_LABELS,
} from '../lib/format';
import { QrisCard } from '../components/QrisCard';

interface Props {
  settings: AppSettings;
  deposits: DepositRecord[];
  isAdmin: boolean;
  onOpenDeposit: (method?: PaymentMethod) => void;
  onVerify: (deposit: DepositRecord, status: DepositStatus) => void;
  onDelete: (deposit: DepositRecord) => void;
  onOpenReceipt: (deposit: DepositRecord) => void;
}

export function DepositsView({
  settings,
  deposits,
  isAdmin,
  onOpenDeposit,
  onVerify,
  onDelete,
  onOpenReceipt,
}: Props) {
  const [subTab, setSubTab] = useState<'riwayat' | 'pembayaran'>('riwayat');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | DepositStatus>('semua');

  const pendingCount = useMemo(() => deposits.filter((d) => d.status === 'menunggu').length, [deposits]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deposits.filter((d) => {
      if (statusFilter !== 'semua' && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.memberName.toLowerCase().includes(q) ||
        d.referenceNo.toLowerCase().includes(q) ||
        PAYMENT_METHOD_LABELS[d.method].toLowerCase().includes(q)
      );
    });
  }, [deposits, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#17211C] tracking-tight">Setoran & Pembayaran Digital</h1>
          <p className="text-sm text-[#526259] mt-1">
            Catat setoran anggota, verifikasi transfer digital, dan akses kanal QRIS, Bank Syariah, maupun E-Wallet.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenDeposit('qris')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {isAdmin ? 'Catat Setoran' : 'Konfirmasi Setoran'}
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#EDF1EE] rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setSubTab('riwayat')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'riwayat' ? 'bg-white text-[#17211C] shadow-xs' : 'text-[#526259] hover:text-[#17211C]'
          }`}
        >
          Riwayat Setoran ({deposits.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('pembayaran')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'pembayaran' ? 'bg-white text-[#17211C] shadow-xs' : 'text-[#526259] hover:text-[#17211C]'
          }`}
        >
          Pembayaran Digital & QRIS
        </button>
      </div>

      {subTab === 'pembayaran' ? (
        <QrisCard
          settings={settings}
          suggestedAmount={settings.defaultMonthlyTarget}
          onQuickConfirm={(method) => onOpenDeposit(method)}
        />
      ) : (
        <div className="space-y-4">
          <div className="bg-white border border-[#DFE4E0] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F6F7F5] rounded-lg">
              {(
                [
                  ['semua', 'Semua'],
                  ['terverifikasi', 'Terverifikasi'],
                  ['menunggu', `Menunggu (${pendingCount})`],
                  ['ditolak', 'Ditolak'],
                ] as ['semua' | DepositStatus, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === key ? 'bg-white text-[#17211C] shadow-xs' : 'text-[#526259] hover:text-[#17211C]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#526259] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari anggota / no. referensi..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#F6F7F5] border border-[#DFE4E0] rounded-lg focus:outline-none focus:bg-white focus:border-[#0F5132]"
              />
            </div>
          </div>

          <div className="bg-white border border-[#DFE4E0] rounded-xl overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-12 text-center text-sm text-[#526259]">
                Belum ada catatan setoran pada filter ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[#F6F7F5] text-xs text-[#526259]">
                    <tr>
                      <th className="text-left font-medium px-6 py-3">Anggota & Catatan</th>
                      <th className="text-left font-medium px-4 py-3">Metode & Referensi</th>
                      <th className="text-left font-medium px-4 py-3">Periode</th>
                      <th className="text-left font-medium px-4 py-3">Status</th>
                      <th className="text-right font-medium px-4 py-3">Nominal</th>
                      <th className="text-right font-medium px-6 py-3">Kwitansi & Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFE4E0]">
                    {filtered.map((d) => (
                      <tr key={d.id} className="hover:bg-[#F6F7F5]/60 transition-colors">
                        <td className="px-6 py-3.5">
                          <p className="font-semibold text-[#17211C]">{d.memberName}</p>
                          <p className="text-xs text-[#526259] mt-0.5">
                            {formatDateID(d.depositDate)}
                            {d.note ? ` · ${d.note}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <p className="text-[#17211C]">{PAYMENT_METHOD_LABELS[d.method]}</p>
                          <p className="font-mono text-[#526259] mt-0.5">{d.referenceNo || '—'}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#526259] whitespace-nowrap">
                          {formatPeriodID(d.periodMonth)}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium whitespace-nowrap">
                          <span
                            className={
                              d.status === 'terverifikasi'
                                ? 'text-[#0F5132]'
                                : d.status === 'ditolak'
                                  ? 'text-[#B42318]'
                                  : 'text-[#9A6314]'
                            }
                          >
                            {DEPOSIT_STATUS_LABELS[d.status]}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#17211C] tabular-nums whitespace-nowrap">
                          {formatRupiah(d.amount)}
                        </td>
                        <td className="px-6 py-3.5">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenReceipt(d)}
                              title="Cetak Kwitansi Penyetoran"
                              className="p-1.5 text-[#0F5132] hover:bg-[#E8F2EC] rounded-lg transition-colors cursor-pointer"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            {isAdmin && d.status !== 'terverifikasi' ? (
                              <button
                                type="button"
                                onClick={() => onVerify(d, 'terverifikasi')}
                                title="Verifikasi Setoran"
                                className="p-1.5 text-[#0F5132] hover:bg-[#E8F2EC] rounded-lg transition-colors cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            ) : null}
                            {isAdmin && d.status === 'menunggu' ? (
                              <button
                                type="button"
                                onClick={() => onVerify(d, 'ditolak')}
                                title="Tolak Setoran"
                                className="p-1.5 text-[#9A6314] hover:bg-[#FAF2E1] rounded-lg transition-colors cursor-pointer"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            ) : null}
                            {isAdmin ? (
                              <button
                                type="button"
                                onClick={() => onDelete(d)}
                                title="Hapus Setoran"
                                className="p-1.5 text-[#B42318] hover:bg-[#FEF3F2] rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
