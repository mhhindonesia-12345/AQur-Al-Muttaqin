import React from 'react';
import { Plus } from 'lucide-react';
import type { AppSettings } from '../types';
import { formatDateID, formatRupiah, getHijriLabel } from '../lib/format';

interface Props {
  settings: AppSettings;
  selectedYear: number;
  onSelectYear: (year: number) => void;
  totalCollected: number;
  seasonTarget: number;
  progressPct: number;
  daysLeft: number;
  onOpenDeposit: () => void;
  ctaLabel?: string;
  hideCtaIcon?: boolean;
}

export function IdulAdhaHeader({
  settings,
  selectedYear,
  onSelectYear,
  totalCollected,
  seasonTarget,
  progressPct,
  daysLeft,
  onOpenDeposit,
  ctaLabel = 'Catat Setoran',
  hideCtaIcon = false,
}: Props) {
  const isArchive2026 = selectedYear === 2026;

  return (
    <section
      aria-label="Header Animasi Idul Adha AQur"
      className="relative rounded-2xl overflow-hidden bg-gradient-to-b from-[#072617] via-[#0B3D26] to-[#115737] text-white border border-[#1B6A44]/40"
    >
      {/* Twinkling Stars Layer */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        {[
          { left: '8%', top: '16%', size: 2.5, delay: '0s' },
          { left: '19%', top: '28%', size: 2, delay: '0.9s' },
          { left: '34%', top: '14%', size: 3, delay: '1.6s' },
          { left: '49%', top: '22%', size: 2, delay: '0.4s' },
          { left: '63%', top: '12%', size: 2.5, delay: '2.1s' },
          { left: '74%', top: '26%', size: 2, delay: '1.2s' },
          { left: '88%', top: '18%', size: 3, delay: '0.7s' },
          { left: '42%', top: '34%', size: 1.5, delay: '2.5s' },
        ].map((st, idx) => (
          <span
            key={idx}
            className="absolute rounded-full bg-[#F8E7B9] anim-twinkle"
            style={{
              left: st.left,
              top: st.top,
              width: `${st.size}px`,
              height: `${st.size}px`,
              animationDelay: st.delay,
            }}
          />
        ))}

        {/* Floating soft golden particles */}
        {[
          { left: '15%', bottom: '20%', delay: '0s' },
          { left: '38%', bottom: '18%', delay: '1.8s' },
          { left: '61%', bottom: '22%', delay: '3.2s' },
          { left: '82%', bottom: '16%', delay: '2.4s' },
        ].map((p, i) => (
          <span
            key={`p-${i}`}
            className="absolute w-1.5 h-1.5 rounded-full bg-[#E6C67E]/80 anim-gold-rise"
            style={{ left: p.left, bottom: p.bottom, animationDelay: p.delay }}
          />
        ))}

        {/* Warm Crescent Moon Glow (Right Upper Sky) */}
        <div className="hidden sm:flex items-center justify-center absolute right-10 lg:right-16 top-5 w-24 h-24">
          <div className="absolute inset-0 rounded-full bg-[#E6C67E]/25 blur-xl anim-glow-pulse" />
          <svg
            viewBox="0 0 64 64"
            className="relative w-16 h-16 lg:w-20 lg:h-20 anim-moon-float drop-shadow-[0_0_14px_rgba(230,198,126,0.55)]"
          >
            <path
              d="M41 11a21 21 0 1 0 12 37.5A18 18 0 1 1 41 11z"
              fill="#F6DF9C"
            />
            <polygon
              points="49,20 50.8,24.4 55.5,24.8 51.9,27.8 53,32.5 49,30 45,32.5 46.1,27.8 42.5,24.8 47.2,24.4"
              fill="#F6DF9C"
              className="anim-twinkle"
            />
          </svg>
        </div>

        {/* Swaying Hanging Lanterns (Fanus) */}
        <svg
          viewBox="0 0 40 92"
          className="hidden md:block absolute top-0 left-5 w-8 h-20 opacity-85 anim-lantern-sway"
        >
          <line x1="20" y1="0" x2="20" y2="28" stroke="#E6C67E" strokeWidth="1.5" />
          <path d="M12 36 L20 26 L28 36 Z" fill="#D4AF37" />
          <rect x="11" y="36" width="18" height="24" rx="4" fill="#F8E7B9" fillOpacity="0.88" stroke="#C49A2C" strokeWidth="1.5" />
          <ellipse cx="20" cy="48" rx="4" ry="7" fill="#FFF8E2" />
          <path d="M10 60 L20 70 L30 60 Z" fill="#B88E23" />
          <circle cx="20" cy="74" r="2" fill="#E6C67E" />
        </svg>

        <svg
          viewBox="0 0 40 92"
          className="hidden lg:block absolute top-0 right-44 w-7 h-16 opacity-80 anim-lantern-sway-slow"
        >
          <line x1="20" y1="0" x2="20" y2="26" stroke="#E6C67E" strokeWidth="1.5" />
          <path d="M13 34 L20 25 L27 34 Z" fill="#D4AF37" />
          <rect x="12" y="34" width="16" height="22" rx="4" fill="#F8E7B9" fillOpacity="0.82" stroke="#C49A2C" strokeWidth="1.5" />
          <ellipse cx="20" cy="45" rx="3.5" ry="6" fill="#FFF8E2" />
          <path d="M11 56 L20 65 L29 56 Z" fill="#B88E23" />
        </svg>

        {/* Soft Drifting Cloud Ribbon */}
        <svg
          viewBox="0 0 800 80"
          className="absolute bottom-14 left-0 w-full h-16 opacity-15 anim-cloud-drift"
          preserveAspectRatio="none"
        >
          <path
            d="M0 55 Q 110 25 220 50 T 460 46 T 700 52 T 800 44 L800 80 L0 80 Z"
            fill="#F6DF9C"
          />
        </svg>

        {/* Horizon Mosque Silhouette (Mushalla Al-Muttaqin inspired) */}
        <svg
          viewBox="0 0 1200 120"
          className="absolute bottom-0 left-0 w-full h-24 sm:h-28 opacity-35"
          preserveAspectRatio="xMidYMax slice"
        >
          {/* Distant gentle hills */}
          <path d="M0 95 Q 240 62 520 88 T 1040 80 L1200 90 L1200 120 L0 120 Z" fill="#062114" />
          {/* Mosque dome & minaret on right side */}
          <g transform="translate(860, 12)">
            {/* Minaret */}
            <rect x="148" y="18" width="16" height="78" fill="#051B10" />
            <path d="M144 18 L156 2 L168 18 Z" fill="#051B10" />
            <circle cx="156" cy="2" r="2.2" fill="#E6C67E" />
            <rect x="153" y="28" width="6" height="10" rx="3" fill="#E6C67E" opacity="0.7" />
            {/* Main Dome */}
            <path d="M36 62 C36 22, 114 22, 114 62 Z" fill="#051B10" />
            <path d="M75 18 L75 26" stroke="#E6C67E" strokeWidth="2" />
            <circle cx="75" cy="17" r="2.5" fill="#E6C67E" />
            {/* Base building */}
            <rect x="18" y="60" width="114" height="36" fill="#051B10" />
            <path d="M0 64 Q18 46 36 64 Z" fill="#051B10" />
            {/* Warm lit arched windows */}
            <path d="M40 86 V74 a6 6 0 0 1 12 0 V86 Z" fill="#E6C67E" opacity="0.55" />
            <path d="M68 86 V70 a7 7 0 0 1 14 0 V86 Z" fill="#E6C67E" opacity="0.65" />
            <path d="M98 86 V74 a6 6 0 0 1 12 0 V86 Z" fill="#E6C67E" opacity="0.55" />
          </g>
        </svg>

        {/* Walking Qurban Animals Parade across the Meadow Ridge */}
        <div className="absolute bottom-1.5 inset-x-0 h-14 overflow-hidden">
          {/* Animated Sapi Qurban (Bull Silhouette) */}
          <div className="absolute bottom-0 left-0 anim-herd-sapi">
            <svg viewBox="0 0 110 68" className="w-20 sm:w-24 h-auto anim-step-bob drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]">
              {/* Body */}
              <path
                d="M18 32 C22 18, 48 16, 72 20 C80 15, 88 16, 94 21 L101 25 C103 28, 100 32, 95 33 L88 33 L85 45 L82 61 L76 61 L75 46 L68 45 L67 61 L61 61 L60 44 L36 44 L33 61 L27 61 L27 45 L21 44 L18 61 L12 61 L14 43 C11 39, 13 34, 18 32 Z"
                fill="#0D3B23"
                stroke="#E6C67E"
                strokeOpacity="0.6"
                strokeWidth="1.2"
              />
              {/* Horns */}
              <path d="M90 19 C92 12, 97 10, 99 13" fill="none" stroke="#F6DF9C" strokeWidth="1.8" strokeLinecap="round" />
              {/* Tail */}
              <path d="M16 32 Q6 36 8 48" fill="none" stroke="#E6C67E" strokeOpacity="0.7" strokeWidth="1.5" strokeLinecap="round" />
              {/* Small gold festive collar */}
              <path d="M77 21 Q82 31 86 33" fill="none" stroke="#F6DF9C" strokeWidth="2.2" />
              <circle cx="83" cy="32" r="2.2" fill="#F6DF9C" />
            </svg>
          </div>

          {/* Animated Kambing Qurban (Goat Silhouette) */}
          <div className="absolute bottom-0 left-0 anim-herd-kambing">
            <svg viewBox="0 0 80 56" className="w-12 sm:w-14 h-auto anim-step-bob-fast drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]">
              <path
                d="M16 28 C18 19, 36 18, 52 20 L58 12 L64 13 L68 18 L66 23 L59 24 L56 36 L54 50 L49 50 L48 37 L42 37 L41 50 L36 50 L35 36 L25 36 L23 50 L18 50 L18 37 L14 36 L12 50 L8 50 L11 33 C11 30, 13 28, 16 28 Z"
                fill="#0D3B23"
                stroke="#F5E6C4"
                strokeOpacity="0.65"
                strokeWidth="1.2"
              />
              {/* Beard & curved horn */}
              <path d="M58 12 C56 6, 51 5, 48 8" fill="none" stroke="#F6DF9C" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M64 23 L62 28" stroke="#F6DF9C" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>

          {/* Animated Domba Qurban (Sheep Silhouette) */}
          <div className="absolute bottom-0 left-0 anim-herd-domba">
            <svg viewBox="0 0 80 54" className="w-12 sm:w-14 h-auto anim-step-bob drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]">
              {/* Fluffy wool body */}
              <path
                d="M16 32 C12 24, 19 16, 28 17 C33 12, 44 12, 49 17 C58 16, 62 23, 59 31 C60 36, 54 39, 48 38 L46 49 L41 49 L40 39 L33 39 L32 49 L27 49 L26 38 C20 39, 15 36, 16 32 Z"
                fill="#E8F2EC"
                fillOpacity="0.9"
                stroke="#C9B277"
                strokeWidth="1"
              />
              {/* Head */}
              <ellipse cx="64" cy="23" rx="6.5" ry="5" fill="#0D3B23" stroke="#E6C67E" strokeWidth="1" />
              {/* Front leg */}
              <path d="M52 36 L52 49 L56 49 L55 36 Z" fill="#0D3B23" />
              <path d="M21 37 L20 49 L24 49 L24 37 Z" fill="#0D3B23" />
            </svg>
          </div>
        </div>

        {/* Meadow Ground Line */}
        <div className="absolute bottom-0 inset-x-0 h-2.5 bg-gradient-to-t from-[#062114] to-[#0B3D26]" />
      </div>

      {/* Foreground Content (High Contrast, Clean Hierarchy) */}
      <div className="relative z-10 p-6 sm:p-8 pb-16 sm:pb-18">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            {/* Arabic Greeting */}
            <p
              className="font-arabic text-xl sm:text-2xl text-[#F6DF9C] tracking-wide mb-2 drop-shadow-[0_1px_6px_rgba(0,0,0,0.4)]"
              dir="rtl"
            >
              عِيدُ الأَضْحَى المُبَارَكُ
            </p>

            {/* Year Switcher + Location */}
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <div className="inline-flex items-center gap-1 p-1 bg-black/25 backdrop-blur-xs rounded-lg border border-white/10">
                {[2027, 2026].map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => onSelectYear(yr)}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      selectedYear === yr
                        ? 'bg-white text-[#0F5132]'
                        : 'text-white/85 hover:text-white'
                    }`}
                  >
                    {yr} ({getHijriLabel(yr)})
                  </button>
                ))}
              </div>
              <span className="text-xs text-[#F5E6C4]/90">
                {settings.organizationName} · {settings.location}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance drop-shadow-[0_1px_8px_rgba(0,0,0,0.35)]">
              {isArchive2026
                ? 'Arsip Qurban Tahun 2026 (1447 H)'
                : `Tabungan Qurban AQur ${selectedYear} (${getHijriLabel(selectedYear)})`}
            </h1>

            <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="text-3xl sm:text-4xl font-mono font-semibold tracking-tight tabular-nums text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.35)]">
                {formatRupiah(totalCollected)}
              </span>
              <span className="text-sm text-white/85">
                {isArchive2026 ? 'total setoran dari ' : 'terkumpul dari target '}
                <span className="font-mono tabular-nums text-[#F6DF9C]">{formatRupiah(seasonTarget)}</span>
              </span>
            </div>

            {/* Clean Progress Bar */}
            <div className="mt-4 max-w-xl">
              <div className="flex items-center justify-between text-xs text-white/85 mb-1.5">
                <span>{isArchive2026 ? 'Pelaksanaan 7 Shahibul 1447 H' : 'Capaian Target Tahun Berjalan'}</span>
                <span className="font-mono font-semibold text-[#F6DF9C] tabular-nums">{progressPct}%</span>
              </div>
              <div className="h-2 w-full bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#D4AF37] to-[#F6DF9C] rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 shrink-0">
            <div className="text-left lg:text-right bg-black/20 backdrop-blur-xs border border-white/10 rounded-xl px-4 py-2.5">
              {isArchive2026 ? (
                <>
                  <p className="text-xs text-white/80">Idul Adha 1447 H · 27 Mei 2026</p>
                  <p className="text-lg font-semibold text-[#F6DF9C]">7 Shahibul Ditetapkan</p>
                </>
              ) : (
                <>
                  <p className="text-xs text-white/80">Menuju Idul Adha {formatDateID(settings.idulAdhaDate)}</p>
                  <p className="text-2xl font-mono font-semibold text-[#F6DF9C] tabular-nums">
                    {daysLeft} <span className="text-sm font-sans font-normal text-white/90">hari lagi</span>
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenDeposit}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#0B3D26] bg-[#F6DF9C] hover:bg-[#FCE8AE] rounded-lg transition-colors whitespace-nowrap cursor-pointer shadow-sm"
            >
              {!hideCtaIcon ? <Plus className="w-4 h-4" /> : null}
              {ctaLabel}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
