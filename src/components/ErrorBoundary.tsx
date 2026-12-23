import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let display = error.message || 'Terjadi kendala tak terduga.';
    try {
      const parsed = JSON.parse(display) as { error?: string; operationType?: string; path?: string };
      if (parsed.error && parsed.error.toLowerCase().includes('quota')) {
        display = 'Batas kuota harian basis data tercapai. Kuota akan direset besok (00:00 waktu Pasifik).';
      } else if (parsed.error && parsed.error.toLowerCase().includes('permission')) {
        display = `Akses data (${parsed.path || 'sistem'}) ditolak oleh aturan keamanan. Silakan pastikan akun Anda sudah terverifikasi.`;
      }
    } catch {
      // Keep original message
    }
    return { hasError: true, message: display };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F7F5] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#DFE4E0] rounded-xl p-8 text-center">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#FEF3F2] text-[#B42318] flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-semibold text-[#17211C] mb-2">Aplikasi Mengalami Kendala</h1>
            <p className="text-sm text-[#526259] leading-relaxed mb-6">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-lg transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
