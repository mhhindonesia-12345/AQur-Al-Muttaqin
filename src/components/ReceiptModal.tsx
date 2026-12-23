import React, { useEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  X,
  Printer,
  MessageSquare,
  FileDown,
  ImageDown,
  Pencil,
  Check,
  Loader2,
} from 'lucide-react';
import { CHAIRMAN_NAME } from '../types';
import type {
  AppSettings,
  DepositRecord,
  MemberRecord,
  MemberUsageCategory,
  MemberUsageRecord,
  ShahibulRecord,
} from '../types';
import { isDeductingStatus, type MemberBalance } from '../lib/balances';
import { saveSettings } from '../lib/dataService';
import {
  buildWhatsAppLink,
  DEPOSIT_STATUS_LABELS,
  formatDateID,
  formatPeriodID,
  formatRupiah,
  getHijriLabel,
  getTodayISO,
  PAYMENT_METHOD_LABELS,
  SHAHIBUL_STATUS_LABELS,
  terbilangRupiah,
} from '../lib/format';

export type ReceiptPayload =
  | { kind: 'setoran'; deposit: DepositRecord }
  | { kind: 'pembayaran_shahibul'; shahibul: ShahibulRecord }
  | { kind: 'pembayaran_usage'; usage: MemberUsageRecord };

interface Props {
  receipt: ReceiptPayload | null;
  onClose: () => void;
  settings: AppSettings;
  settingsExist: boolean;
  isAdmin: boolean;
  userUid: string;
  member: MemberRecord | null;
  memberPhone?: string;
  balance: MemberBalance | null;
  onManagerNameSaved?: (newName: string) => Promise<void>;
}

const USAGE_LABELS: Record<MemberUsageCategory, string> = {
  qurban: 'Pembayaran / Alokasi Qurban',
  penarikan: 'Penarikan Dana Anggota',
  operasional: 'Biaya Operasional / Pemotongan',
  koreksi: 'Koreksi Saldo (Pengurangan)',
};

function sanitizeFilename(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'kwitansi-aqur';
}

export function ReceiptModal({
  receipt,
  onClose,
  settings,
  settingsExist,
  isAdmin,
  userUid,
  member,
  memberPhone,
  balance,
  onManagerNameSaved,
}: Props) {
  const sheetRef = useRef<HTMLDivElement>(null);

  const [managerName, setManagerName] = useState(settings.treasurerName);
  const [editingManager, setEditingManager] = useState(false);
  const [draftManagerName, setDraftManagerName] = useState(settings.treasurerName);
  const [savingManager, setSavingManager] = useState(false);

  const [exportingType, setExportingType] = useState<'pdf' | 'png' | null>(null);
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    setManagerName(settings.treasurerName);
    setDraftManagerName(settings.treasurerName);
  }, [settings.treasurerName]);

  useEffect(() => {
    if (!receipt) return;
    setEditingManager(false);
    setExportError('');
    document.body.classList.add('print-receipt-mode');
    return () => {
      document.body.classList.remove('print-receipt-mode');
    };
  }, [receipt]);

  if (!receipt) return null;

  const totalIn = balance?.totalIn ?? member?.totalVerifiedSavings ?? 0;
  const qurbanUsed = balance?.qurbanUsed ?? 0;
  const manualUsed = balance?.manualUsed ?? 0;
  const totalUsed = balance?.totalUsed ?? 0;
  const availableBalance = balance?.availableBalance ?? totalIn - totalUsed;

  const isDeposit = receipt.kind === 'setoran';
  const isShahibul = receipt.kind === 'pembayaran_shahibul';

  let title = 'KWITANSI PENYETORAN UANG QURBAN';
  let subtitle = 'Bukti Resmi Setoran Tabungan Qurban';
  let receiptNo = '';
  let receiptDate = getTodayISO();
  let memberName = member?.fullName || '';
  let amount = 0;
  let statusLabel = '';
  let purposeText = '';
  let methodText = '';
  let isCountedInBalance = true;

  if (receipt.kind === 'setoran') {
    const d = receipt.deposit;
    title = 'KWITANSI PENYETORAN UANG QURBAN';
    subtitle = 'Bukti Resmi Setoran Tabungan Qurban';
    receiptNo = `KWT-STR-${d.referenceNo || d.id.slice(-8).toUpperCase()}`;
    receiptDate = d.depositDate;
    memberName = d.memberName;
    amount = d.amount;
    statusLabel = DEPOSIT_STATUS_LABELS[d.status];
    purposeText = `Setoran Tabungan Qurban periode ${formatPeriodID(d.periodMonth)}${d.note ? ` · ${d.note}` : ''}`;
    methodText = PAYMENT_METHOD_LABELS[d.method];
    isCountedInBalance = d.status === 'terverifikasi';
  } else if (receipt.kind === 'pembayaran_shahibul') {
    const s = receipt.shahibul;
    title = 'KWITANSI PEMBAYARAN UANG QURBAN';
    subtitle = `Alokasi Iuran Shahibul Qurban ${s.year} (${getHijriLabel(s.year)})`;
    receiptNo = `KWT-BYR-${s.year}-${s.id.slice(-6).toUpperCase()}`;
    receiptDate = getTodayISO();
    memberName = s.memberName;
    amount = s.sharePrice;
    statusLabel = SHAHIBUL_STATUS_LABELS[s.status];
    purposeText = `Pembayaran Iuran Qurban ${s.animalName} (${s.animalType}, Bagian #${s.slotNumber})${s.notes ? ` · ${s.notes}` : ''}`;
    methodText = isDeductingStatus(s.status) ? 'Pemotongan Saldo Tabungan' : 'Daftar Rencana (Belum Dipotong)';
    isCountedInBalance = isDeductingStatus(s.status);
  } else {
    const u = receipt.usage;
    title = 'KWITANSI PEMBAYARAN / PENGGUNAAN DANA';
    subtitle = 'Bukti Mutasi Pengurangan Saldo Qurban';
    receiptNo = `KWT-MUT-${u.id.slice(-8).toUpperCase()}`;
    receiptDate = u.usageDate;
    memberName = u.memberName;
    amount = u.amount;
    statusLabel = USAGE_LABELS[u.category];
    purposeText = u.note || USAGE_LABELS[u.category];
    methodText = USAGE_LABELS[u.category];
    isCountedInBalance = true;
  }

  const saldoSebelumSetoran = isDeposit && isCountedInBalance ? totalIn - amount : totalIn;
  const otherUsed = !isDeposit && isCountedInBalance ? Math.max(0, totalUsed - amount) : totalUsed;

  const waMessage = [
    `Assalamu'alaikum Wr. Wb. *${memberName}*,`,
    '',
    `Berikut *${title}*`,
    `${settings.organizationName} (${settings.location})`,
    `No. Kwitansi: *${receiptNo}*`,
    `Tanggal: ${formatDateID(receiptDate)}`,
    `Nominal: *${formatRupiah(amount)}* (${terbilangRupiah(amount)})`,
    `Keperluan: ${purposeText}`,
    `Status: ${statusLabel}`,
    '',
    `*RINGKASAN SALDO:*`,
    `• Total Setoran (+): ${formatRupiah(totalIn)}`,
    `• Dana Digunakan (−): ${formatRupiah(totalUsed)}`,
    `• *Saldo Sisa: ${availableBalance < 0 ? `Kurang ${formatRupiah(Math.abs(availableBalance))}` : formatRupiah(availableBalance)}*`,
    '',
    `Pengelola/Pengurus: ${managerName}`,
    `Jazakallah khairan katsiran. Semoga amal ibadah qurban kita diterima Allah SWT.`,
  ].join('\n');

  const waHref = buildWhatsAppLink(memberPhone || '', waMessage);
  const fileBase = sanitizeFilename(`${receiptNo}-${memberName}`);

  const handleSaveManagerName = async () => {
    const trimmed = draftManagerName.trim();
    if (trimmed.length < 2) {
      setEditingManager(false);
      setDraftManagerName(managerName);
      return;
    }
    setManagerName(trimmed);
    setEditingManager(false);

    if (isAdmin && trimmed !== settings.treasurerName) {
      setSavingManager(true);
      try {
        await saveSettings(
          {
            organizationName: settings.organizationName,
            location: settings.location,
            activeYear: settings.activeYear,
            hijriYear: settings.hijriYear,
            idulAdhaDate: settings.idulAdhaDate,
            dueDayOfMonth: settings.dueDayOfMonth,
            defaultMonthlyTarget: settings.defaultMonthlyTarget,
            targetTotalFund: settings.targetTotalFund,
            reportFrequency: settings.reportFrequency,
            reportSendDay: settings.reportSendDay,
            autoReportEnabled: settings.autoReportEnabled,
            treasurerName: trimmed,
            treasurerBank: settings.treasurerBank,
            treasurerAccountNo: settings.treasurerAccountNo,
            secondaryBank: settings.secondaryBank,
            secondaryAccountNo: settings.secondaryAccountNo,
            ewalletInfo: settings.ewalletInfo,
            qrisMerchantName: settings.qrisMerchantName,
            qrisNmid: settings.qrisNmid,
          },
          userUid,
          settingsExist,
        );
        await onManagerNameSaved?.(trimmed);
      } catch {
        setExportError('Nama berhasil dipakai pada pratinjau, namun gagal disimpan ke pengaturan.');
      } finally {
        setSavingManager(false);
      }
    }
  };

  const captureReceiptPng = async (): Promise<string> => {
    const el = sheetRef.current;
    if (!el) throw new Error('Elemen kwitansi tidak ditemukan.');
    return toPng(el, {
      cacheBust: false,
      pixelRatio: 2,
      backgroundColor: '#FFFFFF',
      fontEmbedCSS: '',
      filter: (node) => {
        if (node instanceof HTMLElement && node.classList.contains('export-hide')) {
          return false;
        }
        return true;
      },
    });
  };

  const handleDownloadPng = async () => {
    setExportError('');
    setEditingManager(false);
    setExportingType('png');
    try {
      await new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r)));
      const dataUrl = await captureReceiptPng();
      const link = document.createElement('a');
      link.download = `${fileBase}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error(err);
      setExportError('Gagal membuat gambar kwitansi. Silakan coba tombol Cetak A4.');
    } finally {
      setExportingType(null);
    }
  };

  const handleDownloadPdf = async () => {
    setExportError('');
    setEditingManager(false);
    setExportingType('pdf');
    try {
      await new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r)));
      const dataUrl = await captureReceiptPng();
      const img = new Image();
      img.src = dataUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Gagal memuat gambar kwitansi.'));
      });

      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = pdf.internal.pageSize.getWidth(); // 210mm
      const pageHeight = pdf.internal.pageSize.getHeight(); // 297mm
      const margin = 12;
      const maxW = pageWidth - margin * 2; // 186mm
      const maxH = pageHeight - margin * 2;

      const ratio = img.width / img.height;
      let renderW = maxW;
      let renderH = renderW / ratio;
      if (renderH > maxH) {
        renderH = maxH;
        renderW = renderH * ratio;
      }
      const offsetX = (pageWidth - renderW) / 2;
      const offsetY = margin;

      pdf.addImage(dataUrl, 'PNG', offsetX, offsetY, renderW, renderH);
      pdf.save(`${fileBase}.pdf`);
    } catch (err) {
      console.error(err);
      setExportError('Gagal membuat file PDF A4. Silakan gunakan tombol Cetak A4 lalu pilih Save as PDF.');
    } finally {
      setExportingType(null);
    }
  };

  const handlePrintA4 = () => {
    setEditingManager(false);
    setExportError('');
    window.setTimeout(() => window.print(), 60);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17211C]/55 backdrop-blur-[2px] p-0 sm:p-4 receipt-print-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full sm:max-w-3xl bg-white border border-[#DFE4E0] rounded-t-2xl sm:rounded-2xl max-h-[95vh] overflow-y-auto receipt-print-sheet">
        {/* Toolbar (hidden when printing) */}
        <div className="px-4 sm:px-6 py-3 border-b border-[#DFE4E0] bg-[#F6F7F5] flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#17211C]">Pratinjau Kwitansi Resmi · Ukuran A4</p>
            <p className="text-[11px] text-[#526259]">
              {isAdmin
                ? 'Klik ikon pensil pada nama pengelola di bawah untuk mengedit.'
                : 'Siap diunduh sebagai PDF, gambar PNG, atau dicetak ke printer A4.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={exportingType !== null}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {exportingType === 'pdf' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              Unduh PDF
            </button>
            <button
              type="button"
              disabled={exportingType !== null}
              onClick={() => void handleDownloadPng()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F5132] bg-white border border-[#C6DEC9] hover:bg-[#E8F2EC] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {exportingType === 'png' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ImageDown className="w-3.5 h-3.5" />
              )}
              Gambar PNG
            </button>
            <button
              type="button"
              disabled={exportingType !== null}
              onClick={handlePrintA4}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#17211C] bg-white border border-[#DFE4E0] hover:bg-[#EDF1EE] rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak A4
            </button>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F5132] bg-white border border-[#C6DEC9] hover:bg-[#E8F2EC] rounded-lg transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              WA
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup kwitansi"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#526259] hover:bg-[#EDF1EE] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {exportError ? (
          <div className="mx-6 mt-4 px-3.5 py-2 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318] no-print">
            {exportError}
          </div>
        ) : null}

        {/* Printable Official A4 Receipt Sheet */}
        <div
          ref={sheetRef}
          className="bg-white p-8 sm:p-12 space-y-6 text-[#17211C] mx-auto w-full"
        >
          {/* Letterhead */}
          <div className="border-b-2 border-[#0F5132] pb-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold tracking-[0.18em] text-[#0F5132] uppercase leading-snug">
                TABUNGAN QURBAN
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-[#0F5132] mt-1">
                AQur · {settings.organizationName}
              </h2>
              <p className="text-xs text-[#526259] mt-0.5">{settings.location}</p>
            </div>
            <div className="sm:text-right text-xs">
              <p className="font-mono font-semibold text-[#17211C] text-sm">{receiptNo}</p>
              <p className="text-[#526259] mt-1">{formatDateID(receiptDate)}</p>
              <p className="text-[#0F5132] font-semibold mt-1">{statusLabel}</p>
            </div>
          </div>

          {/* Receipt Title */}
          <div className="text-center py-1">
            <h3 className="text-lg sm:text-xl font-bold tracking-wide text-[#17211C]">{title}</h3>
            <p className="text-xs sm:text-sm text-[#526259] mt-1">{subtitle}</p>
          </div>

          {/* Details Table */}
          <div className="space-y-3.5 text-sm border border-[#DFE4E0] rounded-xl p-5 sm:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 pb-3 border-b border-[#EDF1EE]">
              <span className="text-xs font-medium text-[#526259]">
                {isDeposit ? 'Telah Terima Dari' : 'Nama Pengurban / Anggota'}
              </span>
              <span className="sm:col-span-2 font-semibold text-[#17211C]">
                {memberName}
                {member?.familyGroup ? (
                  <span className="font-normal text-xs text-[#526259] ml-2">({member.familyGroup})</span>
                ) : null}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 pb-3 border-b border-[#EDF1EE]">
              <span className="text-xs font-medium text-[#526259]">Uang Sejumlah</span>
              <span
                className={`sm:col-span-2 font-mono text-xl font-bold tabular-nums ${
                  isDeposit ? 'text-[#0F5132]' : 'text-[#B42318]'
                }`}
              >
                {isDeposit ? formatRupiah(amount) : `-${formatRupiah(amount)}`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 pb-3 border-b border-[#EDF1EE]">
              <span className="text-xs font-medium text-[#526259]">Terbilang</span>
              <span className="sm:col-span-2 italic font-medium text-[#17211C] bg-[#F6F7F5] px-3.5 py-2 rounded-lg">
                &ldquo;{terbilangRupiah(amount)}&rdquo;
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 pb-3 border-b border-[#EDF1EE]">
              <span className="text-xs font-medium text-[#526259]">Untuk Pembayaran</span>
              <span className="sm:col-span-2 text-[#17211C] leading-relaxed">{purposeText}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
              <span className="text-xs font-medium text-[#526259]">
                {isDeposit ? 'Metode Pembayaran' : 'Keterangan Potongan'}
              </span>
              <span className="sm:col-span-2 text-[#526259]">{methodText}</span>
            </div>
          </div>

          {/* Complete Balance Summary Box */}
          <div className="rounded-xl border border-[#C6DEC9] bg-[#F4F8F5] p-5 sm:p-6 space-y-2.5 text-xs sm:text-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0F5132] mb-2">
              Ringkasan Saldo Tabungan Qurban Anggota
            </p>

            {isDeposit ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-[#526259]">Total Setoran Sebelum Transaksi Ini</span>
                  <span className="font-mono tabular-nums text-[#17211C]">
                    {formatRupiah(saldoSebelumSetoran)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#526259]">
                    Setoran Ini ({isCountedInBalance ? 'Terverifikasi' : 'Belum dihitung ke saldo'})
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      isCountedInBalance ? 'text-[#0F5132]' : 'text-[#9A6314]'
                    }`}
                  >
                    {isCountedInBalance ? `+${formatRupiah(amount)}` : formatRupiah(0)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#D6E6DA]">
                  <span className="text-[#526259]">Total Setoran Terverifikasi (+)</span>
                  <span className="font-mono font-semibold tabular-nums text-[#0F5132]">
                    {formatRupiah(totalIn)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#526259]">
                    Dana Telah Digunakan (−){' '}
                    {qurbanUsed > 0 || manualUsed > 0 ? (
                      <span className="text-[11px]">
                        ({qurbanUsed > 0 ? `Qurban ${formatRupiah(qurbanUsed)}` : ''}
                        {qurbanUsed > 0 && manualUsed > 0 ? ' · ' : ''}
                        {manualUsed > 0 ? `Lain ${formatRupiah(manualUsed)}` : ''})
                      </span>
                    ) : null}
                  </span>
                  <span className="font-mono tabular-nums text-[#B42318]">
                    {totalUsed > 0 ? `-${formatRupiah(totalUsed)}` : formatRupiah(0)}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-[#526259]">Total Setoran Terverifikasi (+)</span>
                  <span className="font-mono font-semibold tabular-nums text-[#0F5132]">
                    {formatRupiah(totalIn)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#526259]">
                    {isShahibul ? 'Iuran Pengurban Ini' : 'Penggunaan / Penarikan Ini'}{' '}
                    {!isCountedInBalance ? '(Belum Dipotong)' : ''}
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      isCountedInBalance ? 'text-[#B42318]' : 'text-[#526259]'
                    }`}
                  >
                    {isCountedInBalance ? `-${formatRupiah(amount)}` : formatRupiah(0)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#526259]">Penggunaan / Alokasi Lainnya (−)</span>
                  <span className="font-mono tabular-nums text-[#526259]">
                    {otherUsed > 0 ? `-${formatRupiah(otherUsed)}` : formatRupiah(0)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#D6E6DA]">
                  <span className="text-[#526259]">Total Dana Digunakan (−)</span>
                  <span className="font-mono font-semibold tabular-nums text-[#B42318]">
                    {totalUsed > 0 ? `-${formatRupiah(totalUsed)}` : formatRupiah(0)}
                  </span>
                </div>
              </>
            )}

            <div className="flex items-center justify-between pt-3 border-t-2 border-[#0F5132]/30 text-sm">
              <span className="font-bold text-[#17211C]">Saldo Sisa / Tersedia</span>
              <span
                className={`font-mono text-lg font-bold tabular-nums ${
                  availableBalance < 0 ? 'text-[#B42318]' : 'text-[#0F5132]'
                }`}
              >
                {availableBalance < 0
                  ? `Kurang ${formatRupiah(Math.abs(availableBalance))}`
                  : formatRupiah(availableBalance)}
              </span>
            </div>
            {availableBalance < 0 ? (
              <p className="text-[11px] text-[#B42318] text-right">
                Kekurangan dapat dilunasi melalui QRIS atau transfer ke rekening bendahara.
              </p>
            ) : null}
          </div>

          {/* Signature Footer (with inline-editable Pengelola/Pengurus name) */}
          <div className="pt-6 grid grid-cols-2 gap-8 text-xs sm:text-sm text-center">
            <div>
              <p className="text-[#526259]">{isDeposit ? 'Penyetor,' : 'Pengurban / Penerima,'}</p>
              <div className="h-20" />
              <p className="font-semibold text-[#17211C] border-t border-[#C7D1CA] pt-2 mx-4">
                {memberName}
              </p>
            </div>
            <div>
              <p className="text-[#526259]">RT 04 Beak Daya, {formatDateID(receiptDate)}</p>
              <p className="text-[#526259]">
                {managerName.toLowerCase().includes('bukran')
                  ? 'Ketua Pengurus / Pengelola AQur,'
                  : 'Pengelola / Pengurus AQur,'}
              </p>
              <div className="h-14" />
              <div className="border-t border-[#C7D1CA] pt-2 mx-4">
                {editingManager ? (
                  <div className="flex items-center justify-center gap-1.5 no-print export-hide">
                    <input
                      type="text"
                      autoFocus
                      maxLength={100}
                      value={draftManagerName}
                      onChange={(e) => setDraftManagerName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleSaveManagerName();
                        if (e.key === 'Escape') {
                          setEditingManager(false);
                          setDraftManagerName(managerName);
                        }
                      }}
                      className="w-full max-w-[200px] px-2 py-1 text-xs font-medium text-center bg-white border border-[#0F5132] rounded-lg focus:outline-none"
                      placeholder="Nama pengelola/pengurus"
                    />
                    <button
                      type="button"
                      disabled={savingManager}
                      onClick={() => void handleSaveManagerName()}
                      title="Simpan nama pengelola"
                      className="p-1 text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded cursor-pointer shrink-0"
                    >
                      {savingManager ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="inline-flex items-center justify-center gap-1.5">
                    <span className="font-semibold text-[#17211C]">{managerName}</span>
                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftManagerName(managerName);
                          setEditingManager(true);
                        }}
                        title="Edit nama pengelola / pengurus"
                        className="p-1 text-[#0F5132] hover:bg-[#E8F2EC] rounded transition-colors cursor-pointer no-print export-hide"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </div>

          {!managerName.toLowerCase().includes('bukran') ? (
            <div className="pt-4 text-center text-xs sm:text-sm">
              <p className="text-[#526259]">Mengetahui,</p>
              <p className="text-[#526259]">Ketua Pengurus {settings.organizationName}</p>
              <div className="h-14" />
              <p className="inline-block min-w-[200px] font-semibold text-[#17211C] border-t border-[#C7D1CA] pt-2 px-6">
                {CHAIRMAN_NAME}
              </p>
            </div>
          ) : null}

          <div className="pt-4 border-t border-[#EDF1EE] flex items-center justify-between text-[11px] text-[#526259]">
            <span>Kwitansi sah digital · AQur {settings.organizationName}</span>
            <span>Format A4 · Transparan & Akuntabel</span>
          </div>
        </div>
      </div>
    </div>
  );
}
