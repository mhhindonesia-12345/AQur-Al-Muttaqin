import React, { useCallback, useEffect, useState } from 'react';
import {
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ADMIN_EMAIL,
  SUPERADMIN_NAME,
  USER_ROLE_LABELS,
  type AdminUserRecord,
  type UserRole,
} from '../types';
import {
  auth,
  changeOrLinkCurrentUserPassword,
  createManagedAuthAccount,
  sendCurrentUserVerificationEmail,
  sendUserPasswordReset,
} from '../lib/firebase';
import {
  fetchAdminUsers,
  removeAdminUser,
  saveAdminUser,
  seedDefaultAdminRoster,
} from '../lib/dataService';
import { makeSafeId } from '../lib/format';

interface Props {
  currentUid: string;
  isSuperAdmin: boolean;
  onToast: (msg: string) => void;
}

const ROLE_OPTIONS: Array<{ value: UserRole; label: string; desc: string }> = [
  {
    value: 'superadmin',
    label: 'Superadmin',
    desc: 'Akses penuh: kelola pengguna, hapus data, pengaturan sistem, setoran, dan shahibul.',
  },
  {
    value: 'pengurus',
    label: 'Pengurus',
    desc: 'Operasional harian: catat & verifikasi setoran, kelola anggota, iuran, kwitansi, dan laporan.',
  },
  {
    value: 'pengawas',
    label: 'Pengawas',
    desc: 'Mode audit & pengawasan: melihat saldo, realisasi tabungan, laporan, dan daftar shahibul.',
  },
];

export function UserManagementPanel({ currentUid, isSuperAdmin, onToast }: Props) {
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingResetFor, setSendingResetFor] = useState<string | null>(null);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('pengurus');
  const [isActive, setIsActive] = useState(true);
  const [initialPassword, setInitialPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');

  // Change / set password for the currently signed-in account (Superadmin / Admin / Pengurus / Pengawas)
  const currentUser = auth.currentUser;
  const currentUserEmail = currentUser?.email || '';
  const hasPasswordProvider = Boolean(
    currentUser?.providerData.some((p) => p.providerId === 'password'),
  );
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [showPwCurrent, setShowPwCurrent] = useState(false);
  const [showPwNew, setShowPwNew] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      if (isSuperAdmin) {
        await seedDefaultAdminRoster();
      }
      const list = await fetchAdminUsers();
      setUsers(list);
    } catch {
      onToast('Gagal memuat daftar pengguna.');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, onToast]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const resetForm = () => {
    setEditingUid(null);
    setDisplayName('');
    setUsername('');
    setEmail('');
    setRole('pengurus');
    setIsActive(true);
    setInitialPassword('');
    setShowPassword(false);
    setFormError('');
  };

  const openCreateForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (u: AdminUserRecord) => {
    setEditingUid(u.uid);
    setDisplayName(u.displayName);
    setUsername(u.username || '');
    setEmail(u.email || '');
    setRole(u.role === 'superadmin' || u.role === 'pengurus' || u.role === 'pengawas' ? u.role : 'pengurus');
    setIsActive(u.isActive !== false);
    setInitialPassword('');
    setShowPassword(false);
    setFormError('');
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setFormError('');

    const cleanName = displayName.trim();
    const cleanUsername = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setFormError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (cleanUsername && !/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
      setFormError('Username harus 3–32 karakter (huruf kecil, angka, titik, atau garis bawah).');
      return;
    }
    if (!editingUid && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Masukkan email yang valid untuk autentikasi Firebase.');
      return;
    }
    if (!editingUid && initialPassword && initialPassword.length < 6) {
      setFormError('Kata sandi awal minimal 6 karakter.');
      return;
    }

    setSaving(true);
    try {
      let targetUid = editingUid || '';
      if (!editingUid) {
        if (initialPassword) {
          try {
            targetUid = await createManagedAuthAccount(cleanEmail, initialPassword);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (msg.includes('operation-not-allowed')) {
              setFormError(
                'Login Email/Password belum diaktifkan di Firebase Console. Kosongkan kata sandi awal untuk menyimpan peran terlebih dahulu, lalu aktifkan Email/Password di Firebase Console.',
              );
              setSaving(false);
              return;
            }
            if (msg.includes('email-already-in-use')) {
              setFormError(
                'Email tersebut sudah terdaftar di Firebase Auth. Kosongkan kata sandi awal untuk menambahkan perannya saja.',
              );
              setSaving(false);
              return;
            }
            setFormError('Gagal membuat akun autentikasi Firebase. Periksa kembali email dan kata sandi.');
            setSaving(false);
            return;
          }
        } else {
          targetUid = makeSafeId('usr');
        }
      }

      await saveAdminUser({
        uid: targetUid,
        displayName: cleanName,
        username: cleanUsername,
        email: cleanEmail,
        role,
        isActive,
        isExisting: Boolean(editingUid),
      });

      setInitialPassword('');
      setFormOpen(false);
      resetForm();
      await loadUsers();
      onToast(
        editingUid
          ? `Data pengguna "${cleanName}" diperbarui.`
          : `Pengguna "${cleanName}" (${USER_ROLE_LABELS[role]}) berhasil ditambahkan.`,
      );
    } catch {
      setFormError('Gagal menyimpan data pengguna ke database.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async (targetEmail: string, label: string) => {
    if (!targetEmail) {
      onToast('Email belum tercatat untuk pengguna ini.');
      return;
    }
    setSendingResetFor(targetEmail);
    try {
      await sendUserPasswordReset(targetEmail);
      onToast(`Tautan atur/reset kata sandi dikirim ke ${targetEmail} (${label}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        onToast('Aktifkan metode Email/Password di Firebase Console terlebih dahulu.');
      } else {
        onToast('Gagal mengirim tautan reset kata sandi.');
      }
    } finally {
      setSendingResetFor(null);
    }
  };

  const handleDelete = async (u: AdminUserRecord) => {
    if (!isSuperAdmin || u.uid === currentUid) return;
    setDeletingUid(u.uid);
    try {
      await removeAdminUser(u.uid);
      await loadUsers();
      onToast(`Akses peran "${u.displayName}" dihapus.`);
    } catch {
      onToast('Gagal menghapus pengguna.');
    } finally {
      setDeletingUid(null);
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (hasPasswordProvider && !pwCurrent) {
      setPwError('Masukkan kata sandi saat ini untuk verifikasi.');
      return;
    }
    if (pwNew.length < 6) {
      setPwError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (pwNew !== pwConfirm) {
      setPwError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setSavingPw(true);
    try {
      const result = await changeOrLinkCurrentUserPassword(pwCurrent, pwNew);
      if (result === 'linked' && auth.currentUser && !auth.currentUser.emailVerified) {
        void sendCurrentUserVerificationEmail().catch(() => {});
      }
      setPwCurrent('');
      setPwNew('');
      setPwConfirm('');
      setShowPwCurrent(false);
      setShowPwNew(false);
      const msg =
        result === 'linked'
          ? 'Kata sandi berhasil ditambahkan! Jika email perlu diverifikasi, buka tautan verifikasi yang dikirim ke email Anda.'
          : 'Kata sandi akun berhasil diperbarui.';
      setPwSuccess(msg);
      onToast(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        setPwError(
          'EMAIL_PASSWORD_DISABLED',
        );
      } else if (
        msg.includes('wrong-password') ||
        msg.includes('invalid-credential')
      ) {
        setPwError('Kata sandi saat ini tidak cocok.');
      } else if (msg.includes('weak-password')) {
        setPwError('Kata sandi terlalu lemah. Gunakan minimal 6 karakter.');
      } else if (msg.includes('requires-recent-login')) {
        setPwError('Sesi sudah terlalu lama. Silakan keluar lalu masuk kembali sebelum mengganti kata sandi.');
      } else if (msg.includes('provider-already-linked')) {
        setPwError('Akun ini sudah memiliki kata sandi. Silakan muat ulang halaman lalu gunakan form ganti kata sandi.');
      } else {
        setPwError('Gagal memperbarui kata sandi. Coba gunakan tombol Reset Sandi melalui email.');
      }
    } finally {
      setSavingPw(false);
    }
  };

  const hasPrimaryInList = users.some(
    (u) => u.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() || u.uid === currentUid,
  );

  return (
    <div className="space-y-6">
      {/* Role Permissions Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {ROLE_OPTIONS.map((opt) => (
          <div key={opt.value} className="bg-white border border-[#DFE4E0] rounded-xl p-5">
            <div className="flex items-center gap-2">
              {opt.value === 'superadmin' ? (
                <ShieldCheck className="w-4 h-4 text-[#0F5132]" />
              ) : opt.value === 'pengurus' ? (
                <UserCheck className="w-4 h-4 text-[#9A6314]" />
              ) : (
                <Users className="w-4 h-4 text-[#526259]" />
              )}
              <h3 className="text-sm font-bold text-[#17211C]">{opt.label}</h3>
            </div>
            <p className="mt-2 text-xs text-[#526259] leading-relaxed">{opt.desc}</p>
          </div>
        ))}
      </div>

      {/* Change / Set Own Password Card (Superadmin / Admin / Pengurus / Pengawas) */}
      <form
        onSubmit={handleChangeOwnPassword}
        className="bg-white border border-[#DFE4E0] rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#0F5132]" />
              <h2 className="text-base font-semibold text-[#17211C]">
                {hasPasswordProvider
                  ? 'Ganti Kata Sandi Akun Saya'
                  : 'Atur Kata Sandi Login Username / Email'}
              </h2>
            </div>
            <p className="text-xs text-[#526259] mt-1">
              {hasPasswordProvider
                ? `Perbarui kata sandi untuk akun aktif (${currentUserEmail || 'pengguna'}).`
                : `Akun aktif (${currentUserEmail || 'Google'}) saat ini masuk via Google. Atur kata sandi di sini agar dapat login juga menggunakan username superadmin/email.`}
            </p>
          </div>
          {currentUserEmail ? (
            <button
              type="button"
              disabled={sendingResetFor === currentUserEmail}
              onClick={() => void handleResetPassword(currentUserEmail, 'Akun Saya')}
              className="text-xs font-medium text-[#0F5132] hover:underline whitespace-nowrap cursor-pointer"
            >
              {sendingResetFor === currentUserEmail ? 'Mengirim...' : 'Kirim Reset via Email'}
            </button>
          ) : null}
        </div>

        <div className={`grid grid-cols-1 gap-4 ${hasPasswordProvider ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          {hasPasswordProvider ? (
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1">
                Kata Sandi Saat Ini
              </label>
              <div className="relative">
                <input
                  type={showPwCurrent ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={pwCurrent}
                  onChange={(e) => setPwCurrent(e.target.value)}
                  placeholder="Kata sandi lama"
                  className="w-full pl-3.5 pr-10 py-2 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
                />
                <button
                  type="button"
                  onClick={() => setShowPwCurrent((prev) => !prev)}
                  aria-label={showPwCurrent ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#526259] hover:text-[#17211C] cursor-pointer"
                >
                  {showPwCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-medium text-[#17211C] mb-1">
              Kata Sandi Baru
            </label>
            <div className="relative">
              <input
                type={showPwNew ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={pwNew}
                onChange={(e) => setPwNew(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full pl-3.5 pr-10 py-2 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
              />
              <button
                type="button"
                onClick={() => setShowPwNew((prev) => !prev)}
                aria-label={showPwNew ? 'Sembunyikan kata sandi baru' : 'Lihat kata sandi baru'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#526259] hover:text-[#17211C] cursor-pointer"
              >
                {showPwNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#17211C] mb-1">
              Ulangi Kata Sandi Baru
            </label>
            <input
              type={showPwNew ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={pwConfirm}
              onChange={(e) => setPwConfirm(e.target.value)}
              placeholder="Ketik ulang kata sandi baru"
              className="w-full px-3.5 py-2 text-sm border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
            />
          </div>
        </div>

        {pwError === 'EMAIL_PASSWORD_DISABLED' ? (
          <div className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3.5 py-3 space-y-2 leading-relaxed">
            <p>
              Metode <strong>Email/Password</strong> belum diaktifkan di proyek Firebase Anda (
              <span className="font-mono">{firebaseConfig.projectId}</span>). Klik tombol di bawah,
              pilih <strong>Email/Password</strong>, geser ke <strong>Enable</strong>, lalu klik{' '}
              <strong>Save</strong>. Setelah itu, kembali ke halaman ini dan klik{' '}
              <strong>Atur Kata Sandi</strong> lagi.
            </p>
            <a
              href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#0F5132] bg-white border border-[#DFE4E0] hover:bg-[#F6F7F5] px-3 py-1.5 rounded-lg transition-colors"
            >
              Buka Firebase Authentication
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        ) : pwError ? (
          <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3.5 py-2">
            {pwError}
          </p>
        ) : null}
        {pwSuccess ? (
          <p className="text-xs text-[#0F5132] bg-[#E8F2EC] border border-[#B8DEC6] rounded-lg px-3.5 py-2">
            {pwSuccess}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-[#526259]">
            Kata sandi dikelola langsung oleh Firebase Authentication dan tidak pernah disimpan di database.
          </p>
          <button
            type="submit"
            disabled={savingPw}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
          >
            {savingPw ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
            {hasPasswordProvider ? 'Simpan Kata Sandi Baru' : 'Atur Kata Sandi'}
          </button>
        </div>
      </form>

      {/* Password Security Note */}
      <div className="bg-[#FAF2E1] border border-[#EAD4A3] rounded-xl p-4 flex items-start gap-3 text-xs text-[#7C4D0B] leading-relaxed">
        <KeyRound className="w-4 h-4 text-[#9A6314] shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-[#17211C]">Keamanan Kata Sandi & Login Username</p>
          <p className="mt-1">
            Demi keamanan dana qurban, kata sandi tidak disimpan atau ditampilkan dalam bentuk teks biasa di
            dalam aplikasi. Saat menambahkan akun baru, Anda dapat mengisi <strong>Kata Sandi Awal</strong>{' '}
            dengan tombol lihat/sembunyikan, atau gunakan <strong>Reset Sandi</strong> untuk mengirim tautan
            pengaturan ulang ke email pengguna.
          </p>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white border border-[#DFE4E0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DFE4E0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#17211C]">Daftar Pengguna & Peran</h2>
            <p className="text-xs text-[#526259] mt-0.5">
              Kelola akses Superadmin, Pengurus harian, dan Pengawas audit Mushalla Al-Muttaqin.
            </p>
          </div>
          {isSuperAdmin ? (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Pengguna
            </button>
          ) : null}
        </div>

        {/* Inline Create/Edit Form */}
        {formOpen && isSuperAdmin ? (
          <form
            onSubmit={handleSubmit}
            className="p-6 bg-[#F6F7F5] border-b border-[#DFE4E0] space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#17211C]">
                {editingUid ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  resetForm();
                }}
                className="p-1 text-[#526259] hover:text-[#17211C] cursor-pointer"
                aria-label="Tutup form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#17211C] mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Contoh: H. Bukran"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#17211C] mb-1">Username</label>
                <input
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Contoh: superadmin / pengurus1"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#17211C] mb-1">Email Login</label>
                <input
                  type="email"
                  required={!editingUid}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@domain.com"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#17211C] mb-1">Peran</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
                >
                  <option value="superadmin">Superadmin (Akses Penuh)</option>
                  <option value="pengurus">Pengurus (Operasional Harian)</option>
                  <option value="pengawas">Pengawas (Baca & Audit)</option>
                </select>
              </div>

              {!editingUid ? (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#17211C] mb-1">
                    Kata Sandi Awal (opsional — langsung buat akun Firebase Auth)
                  </label>
                  <div className="relative max-w-sm">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={initialPassword}
                      onChange={(e) => setInitialPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="w-full pl-3.5 pr-10 py-2 text-sm bg-white border border-[#DFE4E0] rounded-lg focus:outline-none focus:border-[#0F5132]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#526259] hover:text-[#17211C] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-[#526259]">
                    Kata sandi hanya digunakan sekali saat pembuatan akun dan tidak disimpan di database.
                  </p>
                </div>
              ) : null}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#17211C] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="accent-[#0F5132]"
              />
              Akun aktif (dapat menggunakan hak akses sesuai peran)
            </label>

            {formError ? (
              <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3.5 py-2">
                {formError}
              </p>
            ) : null}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                {editingUid ? 'Simpan Perubahan' : 'Simpan Pengguna'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  resetForm();
                }}
                className="px-4 py-2 text-xs text-[#526259] hover:bg-[#DFE4E0] rounded-lg cursor-pointer"
              >
                Batal
              </button>
            </div>
          </form>
        ) : null}

        {loading ? (
          <div className="p-10 text-center text-sm text-[#526259] flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#0F5132]" />
            Memuat daftar pengguna...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F6F7F5] text-xs text-[#526259]">
                <tr>
                  <th className="text-left font-medium px-6 py-3">Nama & Username</th>
                  <th className="text-left font-medium px-4 py-3">Email Login</th>
                  <th className="text-left font-medium px-4 py-3">Peran</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-6 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE4E0]">
                {/* Always show bootstrapped primary Superadmin */}
                {!hasPrimaryInList ? (
                  <tr className="bg-[#F6F7F5]/40">
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-[#17211C]">{SUPERADMIN_NAME}</p>
                      <p className="text-xs font-mono text-[#526259]">@superadmin · Akun Utama</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#526259]">{ADMIN_EMAIL}</td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-[#0F5132]">Superadmin</td>
                    <td className="px-4 py-3.5 text-xs font-medium text-[#0F5132]">Aktif</td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={sendingResetFor === ADMIN_EMAIL}
                        onClick={() => void handleResetPassword(ADMIN_EMAIL, 'Superadmin')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F5132] hover:bg-[#E8F2EC] rounded-lg cursor-pointer"
                      >
                        {sendingResetFor === ADMIN_EMAIL ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <KeyRound className="w-3.5 h-3.5" />
                        )}
                        Reset Sandi
                      </button>
                    </td>
                  </tr>
                ) : null}

                {users.map((u) => {
                  const isSelf = u.uid === currentUid;
                  const isProtectedPrimary =
                    isSelf || u.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
                  const roleLabel = USER_ROLE_LABELS[u.role] || u.role;
                  const active = u.isActive !== false;
                  return (
                    <tr key={u.id} className="hover:bg-[#F6F7F5]/60 transition-colors">
                      <td className="px-6 py-3.5">
                        <p className="font-semibold text-[#17211C]">{u.displayName}</p>
                        <p className="text-xs font-mono text-[#526259]">
                          {u.username ? `@${u.username}` : u.uid.slice(0, 12)}
                          {isSelf ? ' · Anda' : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#526259]">{u.email || '—'}</td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`text-xs font-semibold ${
                            u.role === 'superadmin'
                              ? 'text-[#0F5132]'
                              : u.role === 'pengawas'
                                ? 'text-[#526259]'
                                : 'text-[#9A6314]'
                          }`}
                        >
                          {roleLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium">
                        <span className={active ? 'text-[#0F5132]' : 'text-[#B42318]'}>
                          {active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          {u.email ? (
                            <button
                              type="button"
                              disabled={sendingResetFor === u.email}
                              onClick={() => void handleResetPassword(u.email!, u.displayName)}
                              title="Kirim tautan reset kata sandi"
                              className="p-1.5 text-[#0F5132] hover:bg-[#E8F2EC] rounded-lg cursor-pointer"
                            >
                              {sendingResetFor === u.email ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <KeyRound className="w-4 h-4" />
                              )}
                            </button>
                          ) : null}
                          {isSuperAdmin ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditForm(u)}
                                title="Edit pengguna"
                                className="p-1.5 text-[#526259] hover:bg-[#EDF1EE] rounded-lg cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              {!isProtectedPrimary ? (
                                <button
                                  type="button"
                                  disabled={deletingUid === u.uid}
                                  onClick={() => void handleDelete(u)}
                                  title="Hapus akses pengguna"
                                  className="p-1.5 text-[#B42318] hover:bg-[#FEF3F2] rounded-lg cursor-pointer"
                                >
                                  {deletingUid === u.uid ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-4 h-4" />
                                  )}
                                </button>
                              ) : null}
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
