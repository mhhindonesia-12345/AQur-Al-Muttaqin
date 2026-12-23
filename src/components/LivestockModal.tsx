import React, { useEffect, useState } from 'react';
import { X, Loader2 } from 'lucide-react';
import type { LivestockImageKey, LivestockRecord, LivestockType } from '../types';
import { saveLivestock } from '../lib/dataService';

interface Props {
  open: boolean;
  onClose: () => void;
  editing: LivestockRecord | null;
  activeYear: number;
  userUid: string;
  onSuccess: (msg: string) => void;
}

export function LivestockModal({ open, onClose, editing, activeYear, userUid, onSuccess }: Props) {
  const [name, setName] = useState('');
  const [type, setType] = useState<LivestockType>('sapi');
  const [breed, setBreed] = useState('');
  const [weightKg, setWeightKg] = useState('320');
  const [price, setPrice] = useState('21000000');
  const [slotCapacity, setSlotCapacity] = useState('7');
  const [imageKey, setImageKey] = useState<LivestockImageKey>('sapi_bali');
  const [provider, setProvider] = useState('Peternak Lokal Wanasaba');
  const [year, setYear] = useState(String(activeYear));
  const [isAvailable, setIsAvailable] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName(editing?.name ?? '');
      setType(editing?.type ?? 'sapi');
      setBreed(editing?.breed ?? '');
      setWeightKg(String(editing?.weightKg ?? 320));
      setPrice(String(editing?.price ?? 21000000));
      setSlotCapacity(String(editing?.slotCapacity ?? 7));
      setImageKey(editing?.imageKey ?? 'sapi_bali');
      setProvider(editing?.provider ?? 'Peternak Lokal Wanasaba');
      setYear(String(editing?.year ?? activeYear));
      setIsAvailable(editing ? editing.isAvailable : true);
      setError('');
    }
  }, [open, editing, activeYear]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Nama hewan qurban wajib diisi.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await saveLivestock(
        {
          id: editing?.id,
          name: name.trim(),
          type,
          breed: breed.trim(),
          weightKg: Number(weightKg) || 30,
          price: Number(price) || 3500000,
          slotCapacity: type === 'sapi' ? Math.min(7, Math.max(1, Number(slotCapacity) || 7)) : 1,
          imageKey,
          provider: provider.trim(),
          year: Number(year) || activeYear,
          isAvailable,
        },
        userUid,
      );
      onSuccess(editing ? `Data ${name.trim()} diperbarui.` : `Hewan qurban ${name.trim()} ditambahkan.`);
      onClose();
    } catch {
      setError('Gagal menyimpan data hewan qurban.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17211C]/50 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-white border border-[#DFE4E0] rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DFE4E0]">
          <h2 className="text-base font-bold text-[#17211C]">
            {editing ? 'Ubah Hewan Qurban' : 'Tambah Hewan Qurban'}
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
            <label className="block text-xs font-medium text-[#17211C] mb-1.5">Nama Kelompok / Hewan</label>
            <input
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Sapi Bali Kelompok A"
              className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Jenis Hewan</label>
              <select
                value={type}
                onChange={(e) => {
                  const t = e.target.value as LivestockType;
                  setType(t);
                  setSlotCapacity(t === 'sapi' ? '7' : '1');
                  setImageKey(t === 'sapi' ? 'sapi_bali' : 'kambing_etawa');
                }}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              >
                <option value="sapi">Sapi (Patungan maks 7)</option>
                <option value="kambing">Kambing (1 Shahibul)</option>
                <option value="domba">Domba (1 Shahibul)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Foto Katalog</label>
              <select
                value={imageKey}
                onChange={(e) => setImageKey(e.target.value as LivestockImageKey)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              >
                <option value="sapi_bali">Sapi Bali</option>
                <option value="sapi_limosin">Sapi Limosin</option>
                <option value="kambing_etawa">Kambing Etawa</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Harga Total Hewan (Rp)</label>
              <input
                type="number"
                required
                min={500000}
                step={50000}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Bobot (kg)</label>
              <input
                type="number"
                required
                min={1}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Ras / Keterangan</label>
              <input
                type="text"
                maxLength={80}
                value={breed}
                onChange={(e) => setBreed(e.target.value)}
                placeholder="Sapi Bali Jantan Super"
                className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Kuota Pengurban (Slot)</label>
              <input
                type="number"
                min={1}
                max={7}
                disabled={type !== 'sapi'}
                value={type === 'sapi' ? slotCapacity : '1'}
                onChange={(e) => setSlotCapacity(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#DFE4E0] rounded-lg disabled:bg-[#F6F7F5]"
              />
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-lg bg-[#E8F2EC]/70 border border-[#C6DEC9] flex items-center justify-between text-xs">
            <span className="text-[#315540]">Iuran otomatis per pengurban:</span>
            <span className="font-mono font-semibold text-[#0F5132] tabular-nums">
              Rp{' '}
              {Math.round(
                (Number(price) || 0) / Math.max(1, type === 'sapi' ? Number(slotCapacity) || 1 : 1),
              ).toLocaleString('id-ID')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Penyedia / Peternak</label>
              <input
                type="text"
                maxLength={120}
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                placeholder="Peternak Lokal Wanasaba"
                className="w-full px-3.5 py-2.5 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1.5">Tahun Qurban</label>
              <select
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              >
                <option value="2026">2026 (1447 H)</option>
                <option value="2027">2027 (1448 H)</option>
                <option value="2028">2028 (1449 H)</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#17211C] cursor-pointer">
            <input
              type="checkbox"
              checked={isAvailable}
              onChange={(e) => setIsAvailable(e.target.checked)}
              className="accent-[#0F5132]"
            />
            <span>Tampilkan dalam daftar hewan qurban aktif</span>
          </label>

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
              Simpan Hewan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
