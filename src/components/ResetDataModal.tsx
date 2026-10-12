import React, { useState, useEffect } from 'react';
import { 
  AlertTriangle, 
  RotateCcw, 
  Trash2, 
  Download, 
  ShieldAlert, 
  CheckCircle2, 
  X, 
  Coffee, 
  ShoppingBag, 
  Receipt, 
  Coins, 
  Lock, 
  Eye, 
  EyeOff, 
  Sparkles,
  Loader2
} from 'lucide-react';
import { AppUser } from '../types';
import { isSuperAdminFerdy, verifyFerdyPassword } from '../lib/auth';
import { 
  ResetOptionType, 
  getResetTargetCounts, 
  downloadDatabaseBackup, 
  executeReset, 
  ResetTargetCounts 
} from '../lib/resetService';

interface ResetDataModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: AppUser | null;
}

export function ResetDataModal({ isOpen, onClose, currentUser }: ResetDataModalProps) {
  const [counts, setCounts] = useState<ResetTargetCounts>({
    salesCount: 0,
    menuCount: 0,
    expensesCount: 0,
    cashTransCount: 0,
    logsCount: 0,
  });
  const [loadingCounts, setLoadingCounts] = useState(false);

  // Selected reset option
  const [selectedOption, setSelectedOption] = useState<ResetOptionType | null>(null);

  // Password verification state
  const [adminPassword, setAdminPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  // Execution states
  const [isDownloading, setIsDownloading] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [successResult, setSuccessResult] = useState<string | null>(null);

  // Load live counts whenever modal is opened
  useEffect(() => {
    if (isOpen) {
      setLoadingCounts(true);
      setSelectedOption(null);
      setAdminPassword('');
      setPasswordError('');
      setSuccessResult(null);
      setProgressText('');

      getResetTargetCounts().then(data => {
        setCounts(data);
        setLoadingCounts(false);
      });
    }
  }, [isOpen]);

  // Strict security: Only Ferdy Agusta is allowed to see or interact
  if (!isOpen || !isSuperAdminFerdy(currentUser)) {
    return null;
  }

  const handleDownloadBackup = async () => {
    setIsDownloading(true);
    try {
      await downloadDatabaseBackup();
    } catch (err) {
      console.error('Backup download error:', err);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleExecute = async () => {
    if (!selectedOption) return;

    if (!adminPassword.trim()) {
      setPasswordError('Silakan masukkan password admin Ferdy Agusta');
      return;
    }

    setPasswordError('');
    setIsExecuting(true);
    setProgressText('Memverifikasi password...');

    const isMatch = await verifyFerdyPassword(adminPassword);
    if (!isMatch) {
      setIsExecuting(false);
      setProgressText('');
      setPasswordError('Password salah! Verifikasi keamanan ditolak.');
      return;
    }

    setProgressText('Memulai proses penghapusan data di Firestore...');
    const result = await executeReset(selectedOption, text => {
      setProgressText(text);
    });

    setIsExecuting(false);
    setProgressText('');

    if (result.success) {
      setSuccessResult(result.message);
      // Refresh count badges
      getResetTargetCounts().then(setCounts);
    } else {
      setPasswordError(result.message);
    }
  };

  const resetOptions: Array<{
    type: ResetOptionType;
    title: string;
    description: string;
    safeNote: string;
    impactCount: number;
    badge: string;
    icon: React.ComponentType<{ className?: string }>;
    accentColor: string;
  }> = [
    {
      type: 'order_only',
      title: '1. Reset Riwayat Order Saja',
      description: 'Menghapus semua pesanan penjualan kasir (POS) dan riwayat order.',
      safeNote: 'Katalog Menu, Pengeluaran & Kas Tetap Aman',
      impactCount: counts.salesCount,
      badge: 'Penjualan',
      icon: ShoppingBag,
      accentColor: 'border-blue-200 bg-blue-50/50 hover:bg-blue-50 text-blue-700',
    },
    {
      type: 'menu_only',
      title: '2. Reset Menu Saja',
      description: 'Mengosongkan semua daftar menu makanan & minuman di Katalog dan POS.',
      safeNote: 'Riwayat Transaksi & Laporan Keuangan Tetap Aman',
      impactCount: counts.menuCount,
      badge: 'Katalog Menu',
      icon: Coffee,
      accentColor: 'border-amber-200 bg-amber-50/50 hover:bg-amber-50 text-amber-700',
    },
    {
      type: 'expenses_only',
      title: '3. Reset Pengeluaran Saja',
      description: 'Menghapus semua catatan belanja bahan baku dan biaya operasional.',
      safeNote: 'Penjualan POS & Kas Modal Tetap Aman',
      impactCount: counts.expensesCount,
      badge: 'Pengeluaran',
      icon: Receipt,
      accentColor: 'border-purple-200 bg-purple-50/50 hover:bg-purple-50 text-purple-700',
    },
    {
      type: 'transactions_only',
      title: '4. Reset Transaksi Kas Saja',
      description: 'Menghapus data pemasukan/penarikan modal kas dan catatan gaji.',
      safeNote: 'Riwayat Order & Pengeluaran Tetap Aman',
      impactCount: counts.cashTransCount,
      badge: 'Kas & Modal',
      icon: Coins,
      accentColor: 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 text-emerald-700',
    },
    {
      type: 'operational_all',
      title: '5. Reset Semua Data Operasional (Kecuali Menu)',
      description: 'Membersihkan semua riwayat order, pengeluaran, kas, dan log aktivitas.',
      safeNote: 'DAFTAR MENU KATALOG TETAP UTUH & AMAN (Sangat Direkomendasikan!)',
      impactCount: counts.salesCount + counts.expensesCount + counts.cashTransCount + counts.logsCount,
      badge: 'Paling Populer',
      icon: Sparkles,
      accentColor: 'border-rose-300 bg-rose-50/70 hover:bg-rose-50 text-rose-700 ring-2 ring-rose-400/30',
    },
    {
      type: 'factory_reset',
      title: '6. Reset Total (Termasuk Menu / Factory Reset)',
      description: 'Menghapus seluruh transaksi, pengeluaran, kas, log, serta seluruh menu katalog.',
      safeNote: 'Akun Login Admin & Karyawan Tetap Aman (Tidak Terkunci)',
      impactCount: counts.salesCount + counts.menuCount + counts.expensesCount + counts.cashTransCount + counts.logsCount,
      badge: 'Pembersihan Total',
      icon: Trash2,
      accentColor: 'border-red-400 bg-red-50/60 hover:bg-red-50 text-red-700',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div 
        className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] my-auto overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-rose-600 via-rose-700 to-rose-800 text-white flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur border border-white/20 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-rose-100" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold truncate">Pusat Reset Data</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-amber-400 text-amber-950 shadow-sm">
                  Khusus Ferdy Agusta
                </span>
              </div>
              <p className="text-xs text-rose-100/90 truncate">
                Pilih kategori data yang ingin dibersihkan dengan aman
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isExecuting}
            className="p-2 text-rose-200 hover:text-white hover:bg-white/10 rounded-xl transition-colors shrink-0 disabled:opacity-50"
            title="Tutup Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto overflow-x-hidden space-y-4 sm:space-y-5 flex-1 min-h-0 bg-slate-50/50">
          {/* Success Screen */}
          {successResult ? (
            <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-4 animate-in fade-in">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-emerald-900">Reset Berhasil Dieksekusi!</h3>
                <p className="text-sm text-emerald-700 leading-relaxed max-w-md mx-auto">
                  {successResult}
                </p>
              </div>
              <button
                onClick={() => {
                  setSuccessResult(null);
                  setSelectedOption(null);
                  setAdminPassword('');
                  onClose();
                }}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-semibold text-sm rounded-xl shadow-md transition-colors"
              >
                Selesai & Tutup
              </button>
            </div>
          ) : (
            <>
              {/* Backup Card Banner */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2 bg-indigo-600 text-white rounded-xl shrink-0 mt-0.5">
                    <Download className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-indigo-950">
                      Cadangkan Data Terlebih Dahulu (Direkomendasikan)
                    </h4>
                    <p className="text-[11px] sm:text-xs text-indigo-700/90 leading-tight">
                      Unduh salinan file JSON lengkap agar data masa lalu tetap tersimpan di perangkat Anda.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  disabled={isDownloading}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-bold rounded-xl transition-colors shadow-sm flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  {isDownloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{isDownloading ? 'Mengunduh...' : 'Unduh Cadangan (JSON)'}</span>
                </button>
              </div>

              {/* Live Count Statistics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-center shadow-xs">
                  <span className="text-[10px] text-slate-500 block uppercase font-medium">Riwayat Order</span>
                  <span className="text-sm sm:text-base font-extrabold text-slate-800">
                    {loadingCounts ? '...' : counts.salesCount}
                  </span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-center shadow-xs">
                  <span className="text-[10px] text-slate-500 block uppercase font-medium">Katalog Menu</span>
                  <span className="text-sm sm:text-base font-extrabold text-slate-800">
                    {loadingCounts ? '...' : counts.menuCount}
                  </span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-center shadow-xs">
                  <span className="text-[10px] text-slate-500 block uppercase font-medium">Pengeluaran</span>
                  <span className="text-sm sm:text-base font-extrabold text-slate-800">
                    {loadingCounts ? '...' : counts.expensesCount}
                  </span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-center shadow-xs">
                  <span className="text-[10px] text-slate-500 block uppercase font-medium">Transaksi Kas</span>
                  <span className="text-sm sm:text-base font-extrabold text-slate-800">
                    {loadingCounts ? '...' : counts.cashTransCount}
                  </span>
                </div>
              </div>

              {/* Options Section */}
              <div className="space-y-2.5">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                  Pilih Kategori Yang Ingin Direset:
                </label>

                <div className="grid grid-cols-1 gap-2.5">
                  {resetOptions.map((opt) => {
                    const isSelected = selectedOption === opt.type;
                    const IconComponent = opt.icon;

                    return (
                      <div
                        key={opt.type}
                        onClick={() => {
                          if (!isExecuting) {
                            setSelectedOption(opt.type);
                            setPasswordError('');
                          }
                        }}
                        className={`p-3.5 sm:p-4 rounded-2xl border-2 transition-all cursor-pointer relative ${
                          isSelected
                            ? 'border-rose-600 bg-rose-50/50 shadow-md ring-2 ring-rose-500/20'
                            : `${opt.accentColor} bg-white border-slate-200 hover:border-slate-300 shadow-xs`
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className={`p-2.5 rounded-xl shrink-0 ${
                            isSelected ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-700'
                          }`}>
                            <IconComponent className="w-5 h-5" />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                              <h3 className="font-bold text-sm sm:text-base text-slate-900 leading-tight">
                                {opt.title}
                              </h3>
                              <span className="text-[11px] px-2 py-0.5 rounded-full font-bold bg-white/90 border border-slate-200 text-slate-700 shadow-2xs">
                                {opt.impactCount} data terdampak
                              </span>
                            </div>

                            <p className="text-xs text-slate-600 mb-1 leading-snug">
                              {opt.description}
                            </p>

                            <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                              <span>{opt.safeNote}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Password Confirmation Panel (Appears when an option is selected) */}
              {selectedOption && (
                <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/70 border border-amber-300/80 space-y-3.5 animate-in fade-in slide-in-from-top-2">
                  <div className="flex items-start gap-2.5">
                    <div className="p-1.5 bg-amber-500 text-white rounded-lg shrink-0 mt-0.5">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-amber-950">
                        Konfirmasi Keamanan Super Admin
                      </h4>
                      <p className="text-xs text-amber-800 leading-snug">
                        Tindakan ini tidak dapat dibatalkan. Masukkan password akun Ferdy Agusta untuk mengeksekusi penghapusan.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Password Ferdy Agusta:
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={adminPassword}
                        onChange={(e) => {
                          setAdminPassword(e.target.value);
                          if (passwordError) setPasswordError('');
                        }}
                        disabled={isExecuting}
                        placeholder="Masukkan password admin..."
                        className="w-full px-3.5 py-2.5 pr-10 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500 disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {passwordError && (
                      <p className="text-xs font-semibold text-red-600 mt-1.5 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{passwordError}</span>
                      </p>
                    )}
                  </div>

                  {isExecuting && progressText && (
                    <div className="p-3 bg-white rounded-xl border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin shrink-0 text-rose-600" />
                      <span>{progressText}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedOption(null)}
                      disabled={isExecuting}
                      className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-xl border border-slate-300 transition-colors disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleExecute}
                      disabled={isExecuting || !adminPassword.trim()}
                      className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white text-xs font-bold rounded-xl transition-all shadow-md flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isExecuting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>{isExecuting ? 'Memproses Reset...' : 'Konfirmasi & Eksekusi Reset'}</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500 shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Hak Akses: Ferdy Agusta (Super Admin)</span>
          </div>
          <button
            onClick={onClose}
            disabled={isExecuting}
            className="text-slate-600 hover:text-slate-900 font-semibold"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
