import React, { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import type { AppSettings, ReportFrequency } from '../types';
import { saveSettings } from '../lib/dataService';
import { UserManagementPanel } from '../components/UserManagementPanel';

interface Props {
  settings: AppSettings;
  settingsExist: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  userUid: string;
  onSaved: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function SettingsView({
  settings,
  settingsExist,
  isAdmin,
  isSuperAdmin,
  userUid,
  onSaved,
  onToast,
}: Props) {
  const [section, setSection] = useState<'umum' | 'pengguna'>('umum');
  const [form, setForm] = useState<Omit<AppSettings, 'updatedByUid' | 'updatedAt'>>({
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
    treasurerName: settings.treasurerName,
    treasurerBank: settings.treasurerBank,
    treasurerAccountNo: settings.treasurerAccountNo,
    secondaryBank: settings.secondaryBank,
    secondaryAccountNo: settings.secondaryAccountNo,
    ewalletInfo: settings.ewalletInfo,
    qrisMerchantName: settings.qrisMerchantName,
    qrisNmid: settings.qrisNmid,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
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
      treasurerName: settings.treasurerName,
      treasurerBank: settings.treasurerBank,
      treasurerAccountNo: settings.treasurerAccountNo,
      secondaryBank: settings.secondaryBank,
      secondaryAccountNo: settings.secondaryAccountNo,
      ewalletInfo: settings.ewalletInfo,
      qrisMerchantName: settings.qrisMerchantName,
      qrisNmid: settings.qrisNmid,
    });
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    try {
      await saveSettings(form, userUid, settingsExist);
      await onSaved();
      onToast('Pengaturan Mushalla Al-Muttaqin berhasil disimpan.');
    } catch {
      onToast('Gagal menyimpan pengaturan.');
    } finally {
      setSaving(false);
    }
  };

  const disabled = !isAdmin || saving;

  return (
    <div className={`space-y-6 ${section === 'pengguna' ? 'max-w-5xl' : 'max-w-3xl'}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#17211C] tracking-tight">Pengaturan AQur</h1>
          <p className="text-sm text-[#526259] mt-1">
            Konfigurasi identitas mushalla, pembayaran digital, laporan berkala, dan manajemen pengguna.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#EDF1EE] rounded-lg">
          <button
            type="button"
            onClick={() => setSection('umum')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              section === 'umum'
                ? 'bg-white text-[#17211C] shadow-xs'
                : 'text-[#526259] hover:text-[#17211C]'
            }`}
          >
            Umum & Pembayaran
          </button>
          <button
            type="button"
            onClick={() => setSection('pengguna')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              section === 'pengguna'
                ? 'bg-white text-[#17211C] shadow-xs'
                : 'text-[#526259] hover:text-[#17211C]'
            }`}
          >
            Manajemen Pengguna
          </button>
        </div>
      </div>

      {section === 'pengguna' ? (
        <UserManagementPanel
          currentUid={userUid}
          isSuperAdmin={isSuperAdmin}
          onToast={onToast}
        />
      ) : (
        <>
          {!isAdmin ? (
            <p className="text-xs text-[#9A6314] bg-[#FAF2E1] border border-[#EAD4A3] rounded-lg px-3.5 py-2">
              Anda masuk dalam mode baca. Hanya Superadmin atau Pengurus yang dapat mengubah pengaturan ini.
            </p>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white border border-[#DFE4E0] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#17211C]">Identitas & Periode Qurban</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Nama Mushalla</label>
              <input
                type="text"
                disabled={disabled}
                value={form.organizationName}
                onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Lokasi</label>
              <input
                type="text"
                disabled={disabled}
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Tahun Masehi Aktif</label>
              <input
                type="number"
                disabled={disabled}
                value={form.activeYear}
                onChange={(e) => setForm({ ...form, activeYear: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Tahun Hijriah</label>
              <input
                type="text"
                disabled={disabled}
                value={form.hijriYear}
                onChange={(e) => setForm({ ...form, hijriYear: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Perkiraan Tanggal Idul Adha</label>
              <input
                type="date"
                disabled={disabled}
                value={form.idulAdhaDate}
                onChange={(e) => setForm({ ...form, idulAdhaDate: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Target Dana Total (Rp)</label>
              <input
                type="number"
                disabled={disabled}
                value={form.targetTotalFund}
                onChange={(e) => setForm({ ...form, targetTotalFund: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#DFE4E0] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#17211C]">Jatuh Tempo & Laporan Berkala Otomatis</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Tanggal Jatuh Tempo Bulanan (1–28)</label>
              <input
                type="number"
                min={1}
                max={28}
                disabled={disabled}
                value={form.dueDayOfMonth}
                onChange={(e) => setForm({ ...form, dueDayOfMonth: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Target Iuran Standar / Bulan (Rp)</label>
              <input
                type="number"
                disabled={disabled}
                value={form.defaultMonthlyTarget}
                onChange={(e) => setForm({ ...form, defaultMonthlyTarget: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Frekuensi Laporan WhatsApp</label>
              <select
                disabled={disabled}
                value={form.reportFrequency}
                onChange={(e) => setForm({ ...form, reportFrequency: e.target.value as ReportFrequency })}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              >
                <option value="mingguan">Setiap Minggu</option>
                <option value="dua_mingguan">Setiap 2 Minggu</option>
                <option value="bulanan">Setiap Bulan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Tanggal Kirim Laporan (1–28)</label>
              <input
                type="number"
                min={1}
                max={28}
                disabled={disabled}
                value={form.reportSendDay}
                onChange={(e) => setForm({ ...form, reportSendDay: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
          </div>
          <label className="flex items-center gap-2.5 text-xs text-[#17211C] cursor-pointer">
            <input
              type="checkbox"
              disabled={disabled}
              checked={form.autoReportEnabled}
              onChange={(e) => setForm({ ...form, autoReportEnabled: e.target.checked })}
              className="accent-[#0F5132]"
            />
            <span>Aktifkan pengingat pengiriman laporan keuangan berkala ke seluruh anggota</span>
          </label>
        </div>

        <div className="bg-white border border-[#DFE4E0] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#17211C]">Kanal Pembayaran Digital & QRIS</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">
                Nama Pengelola / Pengurus (Bendahara & Penandatangan Kwitansi)
              </label>
              <input
                type="text"
                disabled={disabled}
                value={form.treasurerName}
                onChange={(e) => setForm({ ...form, treasurerName: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
              <p className="mt-1.5 text-[11px] text-[#526259]">
                Ketua Pengurus Mushalla Al-Muttaqin RT 04 Beak Daya: <strong className="text-[#17211C]">H. Bukran</strong>. Klik Simpan Pengaturan bila ingin memperbarui data tersimpan.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Bank Utama</label>
              <input
                type="text"
                disabled={disabled}
                value={form.treasurerBank}
                onChange={(e) => setForm({ ...form, treasurerBank: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">No. Rekening Utama</label>
              <input
                type="text"
                disabled={disabled}
                value={form.treasurerAccountNo}
                onChange={(e) => setForm({ ...form, treasurerAccountNo: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Bank Kedua</label>
              <input
                type="text"
                disabled={disabled}
                value={form.secondaryBank}
                onChange={(e) => setForm({ ...form, secondaryBank: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">No. Rekening Kedua</label>
              <input
                type="text"
                disabled={disabled}
                value={form.secondaryAccountNo}
                onChange={(e) => setForm({ ...form, secondaryAccountNo: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Informasi E-Wallet</label>
              <input
                type="text"
                disabled={disabled}
                value={form.ewalletInfo}
                onChange={(e) => setForm({ ...form, ewalletInfo: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Nama Merchant QRIS</label>
              <input
                type="text"
                disabled={disabled}
                value={form.qrisMerchantName}
                onChange={(e) => setForm({ ...form, qrisMerchantName: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">NMID QRIS</label>
              <input
                type="text"
                disabled={disabled}
                value={form.qrisNmid}
                onChange={(e) => setForm({ ...form, qrisNmid: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
          </div>
        </div>

        {isAdmin ? (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Simpan Pengaturan
            </button>
          </div>
        ) : null}
      </form>
        </>
      )}
    </div>
  );
}
