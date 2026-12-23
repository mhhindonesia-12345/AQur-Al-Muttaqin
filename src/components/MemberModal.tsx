import React, { useEffect, useState } from 'react';
import { X, Loader2 } from 'lucide-react';
import type { MemberPrivateContact, MemberRecord } from '../types';
import { saveMember } from '../lib/dataService';

interface Props {
  open: boolean;
  onClose: () => void;
  editingMember: MemberRecord | null;
  editingContact: MemberPrivateContact | null;
  activeYear: number;
  defaultMonthlyTarget: number;
  userUid: string;
  onSuccess: (msg: string) => void;
}

export function MemberModal({
  open,
  onClose,
  editingMember,
  editingContact,
  activeYear,
  defaultMonthlyTarget,
  userUid,
  onSuccess,
}: Props) {
  const [fullName, setFullName] = useState('');
  const [familyGroup, setFamilyGroup] = useState('RT 01 Beak Daya');
  const [relationLabel, setRelationLabel] = useState('Kepala Keluarga');
  const [monthlyTarget, setMonthlyTarget] = useState(String(defaultMonthlyTarget));
  const [lastQurbanYear, setLastQurbanYear] = useState('0');
  const [hasQurbanLastYear, setHasQurbanLastYear] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setFullName(editingMember?.fullName ?? '');
      setFamilyGroup(editingMember?.familyGroup ?? 'RT 01 Beak Daya');
      setRelationLabel(editingMember?.relationLabel ?? 'Kepala Keluarga');
      setMonthlyTarget(String(editingMember?.monthlyTarget ?? defaultMonthlyTarget));
      setLastQurbanYear(String(editingMember?.lastQurbanYear ?? 0));
      setHasQurbanLastYear(Boolean(editingMember?.hasQurbanLastYear));
      setIsActive(editingMember ? editingMember.isActive : true);
      setPhone(editingContact?.phone ?? '');
      setEmail(editingContact?.email ?? '');
      setNotes(editingContact?.notes ?? '');
      setError('');
    }
  }, [open, editingMember, editingContact, defaultMonthlyTarget]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const parsedLastYear = Number(lastQurbanYear) || 0;
      await saveMember(
        {
          id: editingMember?.id,
          fullName: fullName.trim(),
          familyGroup: familyGroup.trim(),
          relationLabel: relationLabel.trim(),
          monthlyTarget: Number(monthlyTarget) || 0,
          lastQurbanYear: hasQurbanLastYear && parsedLastYear < activeYear - 1 ? activeYear - 1 : parsedLastYear,
          hasQurbanLastYear,
          isActive,
          linkedUid: editingMember?.linkedUid ?? '',
          phone: phone.trim(),
          email: email.trim(),
          notes: notes.trim(),
        },
        userUid,
        editingMember?.totalVerifiedSavings ?? 0,
      );
      onSuccess(
        editingMember
          ? `Data anggota ${fullName.trim()} berhasil diperbarui.`
          : `Anggota baru ${fullName.trim()} berhasil ditambahkan.`,
      );
      onClose();
    } catch {
      setError('Gagal menyimpan data anggota.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17211C]/50 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-white border border-[#DFE4E0] rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DFE4E0] sticky top-0 bg-white">
          <h2 className="text-base font-bold text-[#17211C]">
            {editingMember ? 'Ubah Data Anggota' : 'Tambah Anggota Keluarga'}
          </h2>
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
          <div>
            <label className="block text-xs font-medium text-[#17211C] mb-1.5">Nama Lengkap</label>
            <input
              type="text"
              maxLength={100}
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Contoh: H. Ahmad Fauzi"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Lingkungan / Kelompok</label>
              <input
                type="text"
                maxLength={80}
                value={familyGroup}
                onChange={(e) => setFamilyGroup(e.target.value)}
                placeholder="RT 01 Beak Daya"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Peran / Hubungan</label>
              <input
                type="text"
                maxLength={60}
                value={relationLabel}
                onChange={(e) => setRelationLabel(e.target.value)}
                placeholder="Kepala Keluarga"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Target Iuran / Bulan (Rp)</label>
              <input
                type="number"
                min={0}
                step={10000}
                value={monthlyTarget}
                onChange={(e) => setMonthlyTarget(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Tahun Terakhir Qurban</label>
              <input
                type="number"
                min={0}
                max={2050}
                value={lastQurbanYear}
                onChange={(e) => {
                  setLastQurbanYear(e.target.value);
                  if (Number(e.target.value) === activeYear - 1) setHasQurbanLastYear(true);
                }}
                placeholder="0 jika belum pernah"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-[#F6F7F5] border border-[#DFE4E0] space-y-2.5">
            <label className="flex items-start gap-2.5 text-xs text-[#17211C] cursor-pointer">
              <input
                type="checkbox"
                checked={hasQurbanLastYear}
                onChange={(e) => {
                  setHasQurbanLastYear(e.target.checked);
                  if (e.target.checked) setLastQurbanYear(String(activeYear - 1));
                }}
                className="mt-0.5 accent-[#0F5132]"
              />
              <span>
                <strong>Sudah berqurban tahun sebelumnya ({activeYear - 1})</strong>
                <span className="block text-[#526259] mt-0.5">
                  Akan ditandai otomatis agar pengurus memprioritaskan anggota yang belum berqurban.
                </span>
              </span>
            </label>
            <label className="flex items-center gap-2.5 text-xs text-[#17211C] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="accent-[#0F5132]"
              />
              <span>Status keanggotaan aktif dalam tabungan Qurban</span>
            </label>
          </div>

          <div className="pt-2 border-t border-[#DFE4E0]">
            <p className="text-xs font-semibold text-[#17211C] mb-3">
              Kontak Privat (Hanya terlihat oleh Pengurus & Pemilik Akun)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#17211C] mb-1.5">Nomor WhatsApp</label>
                <input
                  type="text"
                  maxLength={24}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0819xxxxxxxx"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#17211C] mb-1.5">Email (opsional)</label>
                <input
                  type="email"
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
                />
              </div>
            </div>
            <div className="mt-3">
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Catatan Pengurus</label>
              <input
                type="text"
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Misal: preferensi hewan atau jadwal setor"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              />
            </div>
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
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Simpan Anggota
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
