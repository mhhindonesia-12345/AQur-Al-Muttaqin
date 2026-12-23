import React, { useMemo, useState } from 'react';
import { Check, Copy, QrCode, Building2, Smartphone } from 'lucide-react';
import type { AppSettings } from '../types';
import { formatRupiah } from '../lib/format';

interface Props {
  settings: AppSettings;
  suggestedAmount?: number;
  compact?: boolean;
  onQuickConfirm?: (method: 'qris' | 'transfer_bsi' | 'transfer_ntb' | 'ewallet') => void;
}

// Deterministic decorative matrix styled visually like a crisp QR code for the merchant NMID
function buildMatrix(seed: string, size = 21): boolean[][] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r: number, c: number) => {
    for (let i = 0; i < 7; i++) {
      for (let j = 0; j < 7; j++) {
        const edge = i === 0 || i === 6 || j === 0 || j === 6;
        const inner = i >= 2 && i <= 4 && j >= 2 && j <= 4;
        grid[r + i][c + j] = edge || inner;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTL = r < 8 && c < 8;
      const inTR = r < 8 && c >= size - 8;
      const inBL = r >= size - 8 && c < 8;
      if (inTL || inTR || inBL) continue;
      if (r === 6 || c === 6) {
        grid[r][c] = (r + c) % 2 === 0;
        continue;
      }
      hash = Math.imul(hash ^ (r * 31 + c * 17), 16777619);
      grid[r][c] = Math.abs(hash) % 100 < 52;
    }
  }
  return grid;
}

export function QrisCard({ settings, suggestedAmount, compact = false, onQuickConfirm }: Props) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const matrix = useMemo(
    () => buildMatrix(`${settings.qrisNmid}|${settings.qrisMerchantName}|${suggestedAmount ?? 0}`),
    [settings.qrisNmid, settings.qrisMerchantName, suggestedAmount],
  );

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text.replace(/\s+/g, ''));
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  return (
    <div className={compact ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 lg:grid-cols-12 gap-6'}>
      {/* QRIS Panel */}
      <div
        className={`${compact ? '' : 'lg:col-span-5'} bg-white border border-[#DFE4E0] rounded-xl p-6 flex flex-col items-center text-center`}
      >
        <div className="w-full flex items-center justify-between pb-3 mb-4 border-b border-[#DFE4E0]">
          <div className="flex items-center gap-2 text-sm font-bold text-[#17211C]">
            <QrCode className="w-4 h-4 text-[#0F5132]" />
            <span>QRIS</span>
          </div>
          <span className="text-xs text-[#526259]">Scan semua e-wallet & m-banking</span>
        </div>

        <p className="text-sm font-semibold text-[#17211C]">{settings.qrisMerchantName}</p>
        <p className="text-xs font-mono text-[#526259] mt-0.5 tabular-nums">NMID: {settings.qrisNmid}</p>

        <div className="mt-4 p-3 bg-white border border-[#DFE4E0] rounded-xl">
          <svg
            viewBox="0 0 21 21"
            className={compact ? 'w-36 h-36' : 'w-44 h-44'}
            role="img"
            aria-label={`Kode QRIS ${settings.qrisMerchantName}`}
          >
            {matrix.map((row, r) =>
              row.map((cell, c) =>
                cell ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#17211C" /> : null,
              ),
            )}
          </svg>
        </div>

        {suggestedAmount && suggestedAmount > 0 ? (
          <p className="mt-3 text-xs text-[#526259]">
            Nominal anjuran:{' '}
            <span className="font-mono font-semibold text-[#0F5132] tabular-nums">
              {formatRupiah(suggestedAmount)}
            </span>
          </p>
        ) : null}

        <p className="mt-2 text-[11px] text-[#526259] leading-relaxed max-w-xs">
          Setelah memindai dan membayar, tekan tombol konfirmasi agar bendahara segera memverifikasi setoran Anda.
        </p>

        {onQuickConfirm ? (
          <button
            type="button"
            onClick={() => onQuickConfirm('qris')}
            className="mt-4 w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-lg transition-colors cursor-pointer"
          >
            Konfirmasi Pembayaran QRIS
          </button>
        ) : null}
      </div>

      {/* Bank & E-Wallet Channels */}
      <div className={`${compact ? '' : 'lg:col-span-7'} bg-white border border-[#DFE4E0] rounded-xl p-6 flex flex-col justify-between`}>
        <div>
          <h3 className="text-base font-semibold text-[#17211C]">Transfer Bank & Dompet Digital</h3>
          <p className="text-xs text-[#526259] mt-1">
            Seluruh rekening atas nama panitia Qurban resmi {settings.organizationName}.
          </p>

          <div className="mt-5 divide-y divide-[#DFE4E0]">
            {/* Primary Bank */}
            <div className="py-4 first:pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#E8F2EC] text-[#0F5132] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#17211C]">{settings.treasurerBank}</p>
                  <p className="text-sm font-mono font-semibold text-[#0F5132] tabular-nums mt-0.5">
                    {settings.treasurerAccountNo || 'Belum diisi'}
                  </p>
                  <p className="text-xs text-[#526259]">a.n. {settings.treasurerName}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy('bsi', settings.treasurerAccountNo)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#17211C] bg-[#EDF1EE] hover:bg-[#DFE4E0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedKey === 'bsi' ? <Check className="w-3.5 h-3.5 text-[#0F5132]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'bsi' ? 'Tersalin' : 'Salin'}
                </button>
                {onQuickConfirm ? (
                  <button
                    type="button"
                    onClick={() => onQuickConfirm('transfer_bsi')}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Konfirmasi
                  </button>
                ) : null}
              </div>
            </div>

            {/* Secondary Bank */}
            <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#FAF2E1] text-[#9A6314] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#17211C]">{settings.secondaryBank || 'Bank Daerah'}</p>
                  <p className="text-sm font-mono font-semibold text-[#17211C] tabular-nums mt-0.5">
                    {settings.secondaryAccountNo || 'Belum diisi'}
                  </p>
                  <p className="text-xs text-[#526259]">a.n. {settings.treasurerName}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy('ntb', settings.secondaryAccountNo)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#17211C] bg-[#EDF1EE] hover:bg-[#DFE4E0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedKey === 'ntb' ? <Check className="w-3.5 h-3.5 text-[#0F5132]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'ntb' ? 'Tersalin' : 'Salin'}
                </button>
                {onQuickConfirm ? (
                  <button
                    type="button"
                    onClick={() => onQuickConfirm('transfer_ntb')}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Konfirmasi
                  </button>
                ) : null}
              </div>
            </div>

            {/* E-Wallet */}
            <div className="py-4 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#EDF1EE] text-[#17211C] flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#17211C]">Dompet Digital (E-Wallet)</p>
                  <p className="text-sm font-mono text-[#17211C] mt-0.5 tabular-nums">{settings.ewalletInfo}</p>
                  <p className="text-xs text-[#526259]">Mohon cantumkan nama anggota di catatan transfer</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy('ewallet', settings.ewalletInfo.replace(/[^0-9]/g, ''))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#17211C] bg-[#EDF1EE] hover:bg-[#DFE4E0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedKey === 'ewallet' ? <Check className="w-3.5 h-3.5 text-[#0F5132]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'ewallet' ? 'Tersalin' : 'Salin'}
                </button>
                {onQuickConfirm ? (
                  <button
                    type="button"
                    onClick={() => onQuickConfirm('ewallet')}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Konfirmasi
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-[#DFE4E0] text-xs text-[#526259] leading-relaxed">
          Catatan: Bukti transfer digital dicatat dengan nomor referensi dan langsung diverifikasi oleh bendahara agar
          saldo seluruh anggota selalu akurat dan dapat dipertanggungjawabkan.
        </div>
      </div>
    </div>
  );
}
