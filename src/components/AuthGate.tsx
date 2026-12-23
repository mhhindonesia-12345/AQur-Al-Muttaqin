import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { HERO_BANNER_IMAGE } from '../types';
import { ShieldCheck, MessageSquare, Wallet, Users, ArrowRight, Loader2 } from 'lucide-react';

interface Props {
  onSignedIn?: () => void;
}

export function AuthGate({ onSignedIn }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [imgError, setImgError] = useState(false);

  const handleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onSignedIn?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setError('Jendela masuk ditutup sebelum selesai.');
      } else {
        setError('Gagal masuk dengan Google. Silakan coba kembali.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F5] flex flex-col lg:flex-row">
      {/* Left Visual Anchor */}
      <div className="relative lg:w-[54%] min-h-[300px] lg:min-h-screen overflow-hidden bg-[#0B3E26] flex flex-col justify-between p-8 lg:p-14">
        {!imgError ? (
          <img
            src={HERO_BANNER_IMAGE}
            alt="Pemandangan sapi Bali qurban di padang rumput hijau Lombok"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-[#082A1A]/95 via-[#0B3E26]/70 to-[#0B3E26]/55" />

        <div className="relative z-10 flex items-center justify-between">
          <div className="text-white">
            <span className="text-2xl font-bold tracking-tight whitespace-nowrap">AQur</span>
          </div>
          <span className="text-xs font-medium text-white/80 tracking-wide whitespace-nowrap">
            Beak Daya · Wanasaba
          </span>
        </div>

        <div className="relative z-10 mt-12 lg:mt-0 max-w-xl">
          <p className="font-arabic text-2xl lg:text-3xl text-[#F5E6C4] mb-4 leading-relaxed" dir="rtl">
            بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
          </p>
          <h1 className="text-3xl lg:text-5xl font-bold text-white leading-[1.15] tracking-tight text-balance">
            Tabungan Qurban Amanah Keluarga Besar Mushalla Al-Muttaqin
          </h1>
          <p className="mt-5 text-sm lg:text-base text-white/85 leading-relaxed max-w-lg">
            Pencatatan setoran digital, laporan keuangan terbuka, pengingat jatuh tempo WhatsApp, dan penetapan
            shahibul qurban tahun berjalan yang adil bagi seluruh keluarga.
          </p>

          <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-2 sm:grid-cols-4 gap-4 text-white/90 text-xs">
            <div className="flex items-start gap-2">
              <Wallet className="w-4 h-4 text-[#E6C67E] shrink-0 mt-0.5" />
              <span>QRIS & Transfer Bank</span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#E6C67E] shrink-0 mt-0.5" />
              <span>Laporan Transparan</span>
            </div>
            <div className="flex items-start gap-2">
              <Users className="w-4 h-4 text-[#E6C67E] shrink-0 mt-0.5" />
              <span>Prioritas Shahibul</span>
            </div>
            <div className="flex items-start gap-2">
              <MessageSquare className="w-4 h-4 text-[#E6C67E] shrink-0 mt-0.5" />
              <span>Pengingat WhatsApp</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Login Panel */}
      <div className="lg:w-[46%] flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md bg-white border border-[#DFE4E0] rounded-2xl p-8 sm:p-10">
          <div className="mb-8">
            <p className="text-xs font-medium text-[#0F5132] mb-2">Portal Keluarga & Pengurus</p>
            <h2 className="text-2xl font-bold text-[#17211C] tracking-tight">Masuk ke AQur</h2>
            <p className="mt-2 text-sm text-[#526259] leading-relaxed">
              Gunakan akun Google Anda untuk mengakses buku tabungan qurban, mengonfirmasi setoran digital, dan
              melihat perkembangan dana terkini.
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogin}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 px-5 py-3.5 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Menghubungkan...
              </>
            ) : (
              <>
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#FFFFFF"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                  />
                </svg>
                Masuk dengan Google
                <ArrowRight className="w-4 h-4 ml-1" />
              </>
            )}
          </button>

          {error ? (
            <p className="mt-4 text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3.5 py-2.5">
              {error}
            </p>
          ) : null}

          <div className="mt-8 pt-6 border-t border-[#DFE4E0] space-y-2.5 text-xs text-[#526259]">
            <div className="flex items-center justify-between">
              <span>Penyelenggara</span>
              <span className="font-medium text-[#17211C]">Mushalla Al-Muttaqin</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Lokasi</span>
              <span className="font-medium text-[#17211C]">Beak Daya, Wanasaba</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Keamanan Data</span>
              <span className="font-medium text-[#17211C]">Tersinkronisasi & Terproteksi</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
