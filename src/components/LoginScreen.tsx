import React, { useState, useEffect, useRef } from 'react';
import { AppUser } from '../types';
import { getSelectableUsers, setActiveUser, initDefaultAdmins } from '../lib/auth';
import { logActivity } from '../lib/logger';
import { ShieldCheck, UserCheck, KeyRound, Eye, EyeOff, Coffee, ArrowLeft, LogIn, AlertCircle } from 'lucide-react';
import { PwaInstallButton, PwaInstallBanner } from './PwaComponents';

interface LoginScreenProps {
  onLoginSuccess: (user: AppUser) => void;
}

export function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<AppUser | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    async function load() {
      await initDefaultAdmins();
      const list = await getSelectableUsers();
      setUsers(list);
      setLoading(false);
    }
    load();
  }, []);

  const handleSelectUser = (user: AppUser) => {
    setSelectedUser(user);
    setPasswordInput('');
    setErrorMessage('');
    setShowPassword(false);
    setTimeout(() => {
      passwordInputRef.current?.focus();
    }, 100);
  };

  const handleLogin = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedUser) return;

    if (!passwordInput) {
      setErrorMessage('Masukkan password untuk melanjutkan.');
      passwordInputRef.current?.focus();
      return;
    }

    if (passwordInput === selectedUser.password) {
      setActiveUser(selectedUser);
      logActivity({
        action: 'LOGIN',
        category: 'autentikasi',
        description: `${selectedUser.name} (${selectedUser.role === 'admin' ? 'Admin' : 'Kasir'}) berhasil masuk ke sistem`,
        customUser: {
          name: selectedUser.name,
          role: selectedUser.role,
          username: selectedUser.username,
        },
        details: {
          username: selectedUser.username,
          role: selectedUser.role,
        }
      });
      onLoginSuccess(selectedUser);
    } else {
      setErrorMessage('Password salah! Silakan coba lagi.');
      setPasswordInput('');
      passwordInputRef.current?.focus();
    }
  };

  const adminUsers = users.filter(u => u.role === 'admin');
  const cashierUsers = users.filter(u => u.role === 'cashier');

  return (
    <div className="min-h-screen bg-gradient-to-br from-rose-900 via-rose-800 to-amber-900 flex flex-col justify-center items-center p-4 sm:p-6 text-slate-800">
      <div className="w-full max-w-2xl mb-4">
        <PwaInstallBanner />
      </div>

      {/* Container */}
      <div className="w-full max-w-2xl bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl overflow-hidden border border-white/20">
        {/* Header */}
        <div className="p-6 sm:p-8 bg-gradient-to-b from-rose-50 to-white border-b border-rose-100 text-center">
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-white mx-auto mb-3 overflow-hidden border border-slate-200 shadow-md p-1 flex items-center justify-center">
            <img 
              src="/logo.jpeg" 
              alt="Logo Kedai Cle and Gema" 
              className="w-full h-full object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">KEDAI CLE AND GEMA</h1>
          <p className="text-xs sm:text-sm font-medium text-rose-600 mt-0.5">Sistem Kasir & Operasional</p>
        </div>

        {/* Content */}
        <div className="p-6 sm:p-8">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-3">
              <div className="animate-spin text-rose-600">
                <Coffee className="w-10 h-10" />
              </div>
              <p className="text-sm font-medium">Memuat data pengguna...</p>
            </div>
          ) : selectedUser ? (
            /* Password Dialog */
            <div className="max-w-md mx-auto animate-in fade-in zoom-in-95 duration-200">
              <button 
                onClick={() => {
                  setSelectedUser(null);
                  setErrorMessage('');
                  setPasswordInput('');
                }}
                className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-800 mb-6 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Pilih Pengguna Lain</span>
              </button>

              <div className="text-center mb-6">
                <div className={`w-16 h-16 rounded-2xl mx-auto mb-3 flex items-center justify-center shadow-md ${
                  selectedUser.role === 'admin' 
                    ? 'bg-rose-100 text-rose-700' 
                    : 'bg-emerald-100 text-emerald-700'
                }`}>
                  {selectedUser.role === 'admin' ? (
                    <ShieldCheck className="w-8 h-8" />
                  ) : (
                    <UserCheck className="w-8 h-8" />
                  )}
                </div>
                <h2 className="text-xl font-bold text-slate-900">{selectedUser.name}</h2>
                <div className="flex items-center justify-center gap-2 mt-1">
                  <span className="text-xs text-slate-500 font-mono">@{selectedUser.username}</span>
                  <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                    selectedUser.role === 'admin'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}>
                    {selectedUser.role === 'admin' ? 'Administrator' : 'Kasir'}
                  </span>
                </div>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                    <span>Masukkan Password / PIN:</span>
                  </label>
                  <div className="relative">
                    <input
                      ref={passwordInputRef}
                      type={showPassword ? 'text' : 'password'}
                      value={passwordInput}
                      onChange={(e) => {
                        setPasswordInput(e.target.value);
                        if (errorMessage) setErrorMessage('');
                      }}
                      placeholder="Password akun..."
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none text-slate-900 text-sm sm:text-base font-medium pr-12 transition-all shadow-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {errorMessage && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs sm:text-sm font-semibold flex items-center gap-2 animate-in shake">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    className="w-full py-3.5 px-4 rounded-xl font-bold text-white bg-slate-900 hover:bg-slate-800 transition-all text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shadow-slate-900/20 active:scale-[0.99]"
                  >
                    <LogIn className="w-5 h-5" />
                    <span>Masuk ke Aplikasi</span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            /* User Selection Grid */
            <div>
              <div className="text-center mb-6">
                <h2 className="text-lg sm:text-xl font-black text-slate-900">Pilih Akun untuk Masuk</h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Klik nama pengguna Anda di bawah ini untuk melanjutkan
                </p>
              </div>

              {/* Section: Admin */}
              <div className="mb-6">
                <div className="flex items-center gap-2 mb-3 px-1">
                  <ShieldCheck className="w-4 h-4 text-rose-600" />
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Akun Administrator (Semua Menu)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {adminUsers.map(user => (
                    <button
                      key={user.id}
                      onClick={() => handleSelectUser(user)}
                      className="flex items-center gap-3.5 p-3.5 sm:p-4 rounded-2xl border-2 border-rose-100 bg-rose-50/40 hover:bg-rose-100/60 hover:border-rose-300 transition-all text-left group shadow-sm active:scale-[0.98]"
                    >
                      <div className="w-12 h-12 rounded-xl bg-rose-600 text-white flex items-center justify-center font-black text-base shadow-md group-hover:scale-105 transition-transform">
                        {user.name.charAt(0)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-slate-900 text-sm sm:text-base truncate group-hover:text-rose-700">
                          {user.name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono truncate">
                          @{user.username}
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2 py-1 rounded-lg bg-rose-200 text-rose-800 shrink-0">
                        Admin
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Section: Karyawan / Kasir */}
              <div>
                <div className="flex items-center justify-between mb-3 px-1">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Akun Karyawan / Kasir (Hanya Kasir)
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {cashierUsers.length} Kasir Terdaftar
                  </span>
                </div>

                {cashierUsers.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center">
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">
                      Belum ada akun kasir untuk karyawan.
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Admin dapat membuat akun kasir untuk karyawan di menu <strong>Karyawan</strong>.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {cashierUsers.map(user => (
                      <button
                        key={user.id}
                        onClick={() => handleSelectUser(user)}
                        className="flex items-center gap-3.5 p-3.5 sm:p-4 rounded-2xl border-2 border-emerald-100 bg-emerald-50/40 hover:bg-emerald-100/60 hover:border-emerald-300 transition-all text-left group shadow-sm active:scale-[0.98]"
                      >
                        <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black text-base shadow-md group-hover:scale-105 transition-transform">
                          {user.name.charAt(0)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-slate-900 text-sm sm:text-base truncate group-hover:text-emerald-700">
                            {user.name}
                          </div>
                          <div className="text-xs text-slate-500 font-mono truncate">
                            @{user.username}
                          </div>
                        </div>
                        <span className="text-xs font-bold px-2 py-1 rounded-lg bg-emerald-200 text-emerald-800 shrink-0">
                          Kasir
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>Kedai Cle and Gema &bull; Sistem POS & Manajemen Kafe</span>
          <PwaInstallButton />
        </div>
      </div>
    </div>
  );
}
