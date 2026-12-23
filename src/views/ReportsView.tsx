import React, { useMemo, useState } from 'react';
import {
  Download,
  Printer,
  Plus,
  Trash2,
  Copy,
  Check,
  MessageSquare,
  Send,
  CalendarClock,
  Loader2,
} from 'lucide-react';
import { CHAIRMAN_NAME } from '../types';
import type {
  AppSettings,
  DepositRecord,
  ExpenseCategory,
  ExpenseRecord,
  MemberPrivateContact,
  MemberRecord,
  ReportLogRecord,
  ShahibulRecord,
} from '../types';
import {
  buildWhatsAppLink,
  downloadCSV,
  EXPENSE_CATEGORY_LABELS,
  formatDateID,
  formatPeriodID,
  formatRupiah,
  getCurrentPeriod,
  getHijriLabel,
  getQurbanSeasonYear,
  getTodayISO,
  PAYMENT_METHOD_LABELS,
  REPORT_FREQUENCY_LABELS,
} from '../lib/format';
import { createExpense, createReportLog, removeExpense } from '../lib/dataService';

interface Props {
  settings: AppSettings;
  members: MemberRecord[];
  contacts: Record<string, MemberPrivateContact>;
  deposits: DepositRecord[];
  expenses: ExpenseRecord[];
  shahibul: ShahibulRecord[];
  reportLogs: ReportLogRecord[];
  isAdmin: boolean;
  userUid: string;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function ReportsView({
  settings,
  members,
  contacts,
  deposits,
  expenses,
  shahibul,
  reportLogs,
  isAdmin,
  userUid,
  onRefresh,
  onToast,
}: Props) {
  const [subTab, setSubTab] = useState<'keuangan' | 'whatsapp'>('keuangan');
  const [yearFilter, setYearFilter] = useState<'semua' | '2027' | '2026'>('semua');
  const [copied, setCopied] = useState(false);
  const [logging, setLogging] = useState(false);
  const [showExpenseForm, setShowExpenseForm] = useState(false);

  // Expense form state
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('hewan');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(getTodayISO());
  const [expRecipient, setExpRecipient] = useState('');
  const [expNote, setExpNote] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const currentPeriod = getCurrentPeriod();
  const verifiedDeposits = useMemo(
    () =>
      deposits.filter(
        (d) =>
          d.status === 'terverifikasi' &&
          (yearFilter === 'semua' || String(getQurbanSeasonYear(d.periodMonth)) === yearFilter),
      ),
    [deposits, yearFilter],
  );
  const filteredExpenses = useMemo(
    () =>
      expenses.filter(
        (e) => yearFilter === 'semua' || String(getQurbanSeasonYear(e.expenseDate)) === yearFilter,
      ),
    [expenses, yearFilter],
  );
  const filteredShahibul = useMemo(
    () => (yearFilter === 'semua' ? shahibul : shahibul.filter((s) => String(s.year) === yearFilter)),
    [shahibul, yearFilter],
  );
  const totalIncome = useMemo(() => verifiedDeposits.reduce((a, d) => a + d.amount, 0), [verifiedDeposits]);
  const totalExpense = useMemo(() => filteredExpenses.reduce((a, e) => a + e.amount, 0), [filteredExpenses]);
  const netBalance = totalIncome - totalExpense;
  const yearLabel = yearFilter === 'semua' ? 'Semua Tahun (2026–2027)' : `Tahun ${yearFilter} (${getHijriLabel(Number(yearFilter))})`;

  const activeMembers = useMemo(() => members.filter((m) => m.isActive), [members]);
  const paidThisMonthIds = useMemo(() => {
    const s = new Set<string>();
    deposits.forEach((d) => {
      if (d.status === 'terverifikasi' && d.periodMonth === currentPeriod) s.add(d.memberId);
    });
    return s;
  }, [deposits, currentPeriod]);

  const unpaidMembers = activeMembers.filter((m) => !paidThisMonthIds.has(m.id));
  const thisMonthTotal = deposits
    .filter((d) => d.status === 'terverifikasi' && d.periodMonth === currentPeriod)
    .reduce((a, d) => a + d.amount, 0);

  // Auto-generated WhatsApp periodic report message
  const periodicMessage = useMemo(() => {
    const progressPct = settings.targetTotalFund > 0
      ? Math.min(100, Math.round((totalIncome / settings.targetTotalFund) * 100))
      : 0;
    return [
      `Assalamu'alaikum Wr. Wb.`,
      `*LAPORAN KEUANGAN TABUNGAN QURBAN AQUR*`,
      `${settings.organizationName} — ${settings.location}`,
      `Cakupan: ${yearLabel}`,
      '',
      `Ringkasan Kas Transparan:`,
      `• Total Dana Masuk: *${formatRupiah(totalIncome)}*`,
      `• Total Pengeluaran: ${formatRupiah(totalExpense)}`,
      `• *Saldo Kas Bersih: ${formatRupiah(netBalance)}*`,
      `• Setoran Bulan Ini (${formatPeriodID(currentPeriod)}): ${formatRupiah(thisMonthTotal)}`,
      `• Capaian Target: ${progressPct}% dari ${formatRupiah(settings.targetTotalFund)}`,
      '',
      `Shahibul Qurban (${filteredShahibul.length} bagian):`,
      filteredShahibul.slice(0, 5).map((s) => `• ${s.memberName} (${s.animalName})`).join('\n') || '• Belum ada penetapan',
      '',
      `Info Pembayaran Digital:`,
      `• ${settings.treasurerBank}: ${settings.treasurerAccountNo}`,
      `• QRIS: ${settings.qrisMerchantName}`,
      `• Jatuh tempo iuran setiap tgl ${settings.dueDayOfMonth}.`,
      '',
      `Jazakallah khairan katsiran atas amanah & kebersamaan keluarga besar.`,
    ]
      .join('\n')
      .slice(0, 1180);
  }, [settings, yearLabel, currentPeriod, totalIncome, totalExpense, netBalance, thisMonthTotal, filteredShahibul]);

  const handleExportCSV = () => {
    const rows: string[][] = [
      ['Tipe', 'Tanggal', 'Periode', 'Nama / Judul', 'Metode / Kategori', 'Status', 'Nominal (Rp)', 'Catatan'],
    ];
    verifiedDeposits.forEach((d) => {
      rows.push([
        'Pemasukan',
        d.depositDate,
        d.periodMonth,
        d.memberName,
        PAYMENT_METHOD_LABELS[d.method],
        'Terverifikasi',
        String(d.amount),
        d.note,
      ]);
    });
    filteredExpenses.forEach((e) => {
      rows.push([
        'Pengeluaran',
        e.expenseDate,
        e.expenseDate.slice(0, 7),
        e.title,
        EXPENSE_CATEGORY_LABELS[e.category],
        'Tercatat',
        String(-e.amount),
        `${e.recipient} ${e.note}`.trim(),
      ]);
    });
    downloadCSV(`AQur-Laporan-${yearFilter}-${currentPeriod}.csv`, rows);
    onToast('Laporan CSV berhasil diunduh.');
  };

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(periodicMessage);
    } catch {
      // Fallback ignored
    }
    setCopied(true);
    onToast('Teks laporan keuangan disalin ke clipboard.');
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleLogGroupReport = () => {
    if (!isAdmin || logging) return;
    setLogging(true);
    void createReportLog(
      {
        reportType: 'laporan_berkala',
        periodLabel: formatPeriodID(currentPeriod),
        channel: 'whatsapp_grup',
        recipientCount: Math.max(1, activeMembers.length),
        totalBalanceSnapshot: netBalance,
        summaryText: periodicMessage,
      },
      userUid,
    )
      .then(async () => {
        await onRefresh();
        onToast('Riwayat laporan berkala WhatsApp berhasil dicatat.');
      })
      .catch(() => {
        onToast('Gagal mencatat log laporan.');
      })
      .finally(() => {
        setLogging(false);
      });
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.round(Number(expAmount));
    if (!expTitle.trim() || num < 1000) return;
    setSavingExp(true);
    try {
      await createExpense(
        {
          title: expTitle.trim(),
          category: expCategory,
          amount: num,
          expenseDate: expDate,
          recipient: expRecipient.trim(),
          note: expNote.trim(),
        },
        userUid,
      );
      setExpTitle('');
      setExpAmount('');
      setExpRecipient('');
      setExpNote('');
      setShowExpenseForm(false);
      await onRefresh();
      onToast('Pengeluaran kas berhasil dicatat secara transparan.');
    } catch {
      onToast('Gagal mencatat pengeluaran.');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async (exp: ExpenseRecord) => {
    try {
      await removeExpense(exp.id);
      await onRefresh();
      onToast(`Pengeluaran "${exp.title}" dihapus.`);
    } catch {
      onToast('Gagal menghapus pengeluaran.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-[#17211C] tracking-tight">Laporan Keuangan & WhatsApp</h1>
          <p className="text-sm text-[#526259] mt-1">
            Buku kas transparan untuk seluruh keluarga besar dan pengiriman laporan berkala otomatis via WhatsApp.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#17211C] bg-white border border-[#DFE4E0] hover:bg-[#EDF1EE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak PDF
          </button>
        </div>
      </div>

      {/* Sub Tabs & Year Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-1 p-1 bg-[#EDF1EE] rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setSubTab('keuangan')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'keuangan' ? 'bg-white text-[#17211C] shadow-xs' : 'text-[#526259] hover:text-[#17211C]'
            }`}
          >
            Laporan Kas Transparan
          </button>
          <button
            type="button"
            onClick={() => setSubTab('whatsapp')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'whatsapp' ? 'bg-white text-[#17211C] shadow-xs' : 'text-[#526259] hover:text-[#17211C]'
            }`}
          >
            Laporan Otomatis & Pengingat WA
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EDF1EE] rounded-lg w-fit">
          {([['semua', 'Semua'], ['2027', '2027 (1448 H)'], ['2026', '2026 (1447 H)']] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setYearFilter(key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                yearFilter === key ? 'bg-white text-[#17211C] shadow-xs' : 'text-[#526259] hover:text-[#17211C]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'keuangan' ? (
        <div className="space-y-6 print-container">
          {/* Print Header */}
          <div className="hidden print:block text-center pb-4 border-b border-black">
            <p className="text-xs font-bold tracking-[0.18em] mb-1 uppercase">TABUNGAN QURBAN</p>
            <h2 className="text-xl font-bold">LAPORAN KEUANGAN TABUNGAN QURBAN AQUR</h2>
            <p className="text-sm">{settings.organizationName} — {settings.location}</p>
            <p className="text-xs mt-1">Ketua Pengurus: {CHAIRMAN_NAME} · Cakupan: {yearLabel}</p>
          </div>

          {/* Financial Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
              <p className="text-xs text-[#526259]">Total Dana Masuk · {yearLabel}</p>
              <p className="mt-1.5 text-xl font-mono font-semibold text-[#0F5132] tabular-nums">
                {formatRupiah(totalIncome)}
              </p>
              <p className="mt-1 text-xs text-[#526259]">{verifiedDeposits.length} transaksi setoran</p>
            </div>
            <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
              <p className="text-xs text-[#526259]">Total Pengeluaran · {yearLabel}</p>
              <p className="mt-1.5 text-xl font-mono font-semibold text-[#B42318] tabular-nums">
                {formatRupiah(totalExpense)}
              </p>
              <p className="mt-1 text-xs text-[#526259]">{filteredExpenses.length} pos pengeluaran</p>
            </div>
            <div className="bg-white border border-[#DFE4E0] rounded-xl p-5">
              <p className="text-xs text-[#526259]">Saldo Kas Bersih</p>
              <p className="mt-1.5 text-xl font-mono font-semibold text-[#17211C] tabular-nums">
                {formatRupiah(netBalance)}
              </p>
              <p className="mt-1 text-xs text-[#526259]">
                Tersedia untuk pembelian hewan & operasional
              </p>
            </div>
          </div>

          {/* Outgoing Expenses Section */}
          <div className="bg-white border border-[#DFE4E0] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DFE4E0] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#17211C]">Buku Pengeluaran Kas Qurban</h2>
                <p className="text-xs text-[#526259] mt-0.5">
                  DP hewan, jasa penyembelihan, kantong daging, dan operasional mushalla
                </p>
              </div>
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => setShowExpenseForm((v) => !v)}
                  className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F5132] bg-[#E8F2EC] hover:bg-[#D7E9DE] rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Catat Pengeluaran
                </button>
              ) : null}
            </div>

            {showExpenseForm && isAdmin ? (
              <form onSubmit={handleAddExpense} className="p-6 bg-[#F6F7F5] border-b border-[#DFE4E0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 no-print">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-[#17211C] mb-1">Uraian Pengeluaran</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={expTitle}
                    onChange={(e) => setExpTitle(e.target.value)}
                    placeholder="Contoh: DP Pembelian Sapi Bali"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DFE4E0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#17211C] mb-1">Kategori</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DFE4E0] rounded-lg"
                  >
                    {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((k) => (
                      <option key={k} value={k}>
                        {EXPENSE_CATEGORY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#17211C] mb-1">Nominal (Rp)</label>
                  <input
                    type="number"
                    required
                    min={1000}
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="3000000"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DFE4E0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#17211C] mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DFE4E0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#17211C] mb-1">Penerima</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={expRecipient}
                    onChange={(e) => setExpRecipient(e.target.value)}
                    placeholder="Peternak Lokal Wanasaba"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DFE4E0] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#17211C] mb-1">Catatan</label>
                  <input
                    type="text"
                    maxLength={240}
                    value={expNote}
                    onChange={(e) => setExpNote(e.target.value)}
                    placeholder="Keterangan tambahan"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DFE4E0] rounded-lg"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <button
                    type="submit"
                    disabled={savingExp}
                    className="flex-1 py-2 px-4 text-xs font-semibold text-white bg-[#0F5132] rounded-lg cursor-pointer"
                  >
                    {savingExp ? 'Menyimpan...' : 'Simpan'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowExpenseForm(false)}
                    className="py-2 px-3 text-xs text-[#526259] hover:bg-[#DFE4E0] rounded-lg cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              </form>
            ) : null}

            {filteredExpenses.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#526259]">
                Belum ada pengeluaran kas yang tercatat untuk {yearLabel}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[#F6F7F5] text-xs text-[#526259]">
                    <tr>
                      <th className="text-left font-medium px-6 py-3">Uraian</th>
                      <th className="text-left font-medium px-4 py-3">Kategori</th>
                      <th className="text-left font-medium px-4 py-3">Tanggal</th>
                      <th className="text-right font-medium px-4 py-3">Nominal</th>
                      {isAdmin ? <th className="text-right font-medium px-6 py-3 no-print">Aksi</th> : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFE4E0]">
                    {filteredExpenses.map((exp) => (
                      <tr key={exp.id}>
                        <td className="px-6 py-3.5">
                          <p className="font-medium text-[#17211C]">{exp.title}</p>
                          <p className="text-xs text-[#526259] mt-0.5">
                            {exp.recipient || '—'}
                            {exp.note ? ` · ${exp.note}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#526259]">
                          {EXPENSE_CATEGORY_LABELS[exp.category]}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#526259] tabular-nums">
                          {formatDateID(exp.expenseDate)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#B42318] tabular-nums whitespace-nowrap">
                          -{formatRupiah(exp.amount)}
                        </td>
                        {isAdmin ? (
                          <td className="px-6 py-3.5 text-right no-print">
                            <button
                              type="button"
                              onClick={() => handleDeleteExpense(exp)}
                              className="p-1.5 text-[#B42318] hover:bg-[#FEF3F2] rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Print Signature Footer */}
          <div className="hidden print:grid grid-cols-2 gap-12 pt-10 text-center text-sm">
            <div>
              <p>Mengetahui,</p>
              <p>Ketua Pengurus {settings.organizationName}</p>
              <div className="h-16" />
              <p className="font-bold border-t border-black pt-2 mx-8">{CHAIRMAN_NAME}</p>
            </div>
            <div>
              <p>RT 04 Beak Daya,</p>
              <p>
                {settings.treasurerName.toLowerCase().includes('bukran')
                  ? 'Ketua Pengurus / Pengelola AQur'
                  : 'Pengelola / Pengurus AQur'}
              </p>
              <div className="h-16" />
              <p className="font-bold border-t border-black pt-2 mx-8">{settings.treasurerName}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Auto Report Schedule Banner */}
          <div className="bg-white border border-[#DFE4E0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#E8F2EC] text-[#0F5132] flex items-center justify-center shrink-0">
                <CalendarClock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#17211C]">
                  Jadwal Laporan Berkala: {REPORT_FREQUENCY_LABELS[settings.reportFrequency]}
                </h2>
                <p className="text-xs text-[#526259] mt-0.5 leading-relaxed">
                  Status otomatis: {settings.autoReportEnabled ? 'Aktif' : 'Nonaktif'} · Pengiriman rutin setiap
                  tanggal {settings.reportSendDay} · Pengingat jatuh tempo setiap tanggal {settings.dueDayOfMonth}.
                  Ubah jadwal kapan saja di menu Pengaturan.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Preview Laporan WhatsApp */}
            <div className="lg:col-span-7 bg-white border border-[#DFE4E0] rounded-xl p-6 flex flex-col">
              <h3 className="text-base font-semibold text-[#17211C]">Pratinjau Pesan Laporan WhatsApp</h3>
              <p className="text-xs text-[#526259] mt-1">
                Format pesan rapi siap dikirim ke grup keluarga besar Mushalla Al-Muttaqin.
              </p>

              <pre className="mt-4 p-4 rounded-xl bg-[#F6F7F5] border border-[#DFE4E0] text-xs font-sans whitespace-pre-wrap leading-relaxed text-[#17211C] flex-1">
                {periodicMessage}
              </pre>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <a
                  href={buildWhatsAppLink('', periodicMessage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleLogGroupReport}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-lg transition-colors cursor-pointer"
                >
                  {logging ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Bagikan ke Grup WhatsApp
                </a>
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#17211C] bg-[#EDF1EE] hover:bg-[#DFE4E0] rounded-lg transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-[#0F5132]" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Tersalin' : 'Salin Teks'}
                </button>
              </div>
            </div>

            {/* Individual Reminder Queue */}
            <div className="lg:col-span-5 bg-white border border-[#DFE4E0] rounded-xl p-6">
              <h3 className="text-base font-semibold text-[#17211C]">
                Antrean Pengingat ({unpaidMembers.length} anggota)
              </h3>
              <p className="text-xs text-[#526259] mt-1">
                Anggota yang belum setor periode {formatPeriodID(currentPeriod)}.
              </p>

              {unpaidMembers.length === 0 ? (
                <div className="mt-6 p-6 rounded-lg bg-[#E8F2EC] text-xs text-[#0F5132] text-center font-medium">
                  Alhamdulillah, seluruh anggota aktif sudah menyetor bulan ini.
                </div>
              ) : (
                <div className="mt-4 divide-y divide-[#DFE4E0] max-h-[340px] overflow-y-auto">
                  {unpaidMembers.map((m) => {
                    const phone = contacts[m.id]?.phone || '';
                    const msg = [
                      `Assalamu'alaikum Wr. Wb. ${m.fullName},`,
                      `Pengingat jadwal setor Tabungan Qurban AQur ${settings.organizationName} bulan *${formatPeriodID(currentPeriod)}*.`,
                      `Target bulan ini: *${formatRupiah(m.monthlyTarget || settings.defaultMonthlyTarget)}* (jatuh tempo tgl ${settings.dueDayOfMonth}).`,
                      `Rekening: ${settings.treasurerBank} ${settings.treasurerAccountNo} atau QRIS ${settings.qrisMerchantName}.`,
                      `Jazakallah khairan.`,
                    ].join('\n');
                    return (
                      <div key={m.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#17211C] truncate">{m.fullName}</p>
                          <p className="text-xs font-mono text-[#526259] tabular-nums">
                            {formatRupiah(m.monthlyTarget || settings.defaultMonthlyTarget)}
                            {isAdmin && phone ? ` · ${phone}` : ''}
                          </p>
                        </div>
                        <a
                          href={buildWhatsAppLink(phone, msg)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F5132] bg-[#E8F2EC] hover:bg-[#D7E9DE] rounded-lg whitespace-nowrap shrink-0"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Kirim WA
                        </a>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Dispatch Log */}
          <div className="bg-white border border-[#DFE4E0] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DFE4E0]">
              <h3 className="text-base font-semibold text-[#17211C]">Riwayat Pengiriman Laporan Berkala</h3>
            </div>
            {reportLogs.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#526259]">
                Belum ada riwayat pengiriman laporan.
              </div>
            ) : (
              <div className="divide-y divide-[#DFE4E0]">
                {reportLogs.map((log) => (
                  <div key={log.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="text-sm font-medium text-[#17211C]">{log.periodLabel}</p>
                      <p className="text-[#526259] mt-0.5">
                        {log.reportType === 'laporan_berkala' ? 'Laporan Berkala' : 'Pengingat Jatuh Tempo'} ·{' '}
                        {log.channel === 'whatsapp_grup' ? 'Grup WhatsApp' : 'WhatsApp Individu'} ·{' '}
                        {log.recipientCount} penerima
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[#0F5132] tabular-nums whitespace-nowrap">
                      Saldo: {formatRupiah(log.totalBalanceSnapshot)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
