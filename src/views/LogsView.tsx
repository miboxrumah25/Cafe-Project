import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ActivityLog, LogCategory } from '../types';
import { format, isSameDay, subDays, startOfDay } from 'date-fns';
import { 
  ClipboardList, 
  Search, 
  Filter, 
  AlertTriangle, 
  ShoppingBag, 
  Receipt, 
  LogIn, 
  Trash2, 
  Edit, 
  PlusCircle, 
  User, 
  Printer, 
  Clock, 
  ShieldCheck, 
  UserCheck, 
  RefreshCw,
  Package,
  Calendar,
  Users,
  Wallet,
  ShieldAlert,
  Download,
  Info,
  X,
  CheckCircle2,
  ChevronRight
} from 'lucide-react';
import { formatIDR } from '../lib/format';

interface LogsViewProps {
  isAdmin?: boolean;
}

export function LogsView({ isAdmin = false }: LogsViewProps) {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'transaksi' | 'kritikal' | 'pengeluaran' | 'katalog' | 'karyawan' | 'autentikasi'>('all');
  const [userFilter, setUserFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month'>('today');
  const [selectedLog, setSelectedLog] = useState<ActivityLog | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Strict Admin Guard: Kasir cannot access this view
  if (!isAdmin) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 bg-slate-50 min-h-[70vh]">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-slate-200 shadow-xl text-center animate-in fade-in zoom-in-95 duration-200">
          <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-inner">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-slate-900 mb-2">Akses Terbatas</h2>
          <p className="text-xs sm:text-sm text-slate-500 mb-6 leading-relaxed">
            Menu Log Aktivitas Sistem hanya dapat diakses oleh akun Admin. Akun Kasir tidak memiliki izin untuk melihat riwayat audit trail ini.
          </p>
          <div className="p-3 bg-slate-50 rounded-xl text-xs text-slate-600 font-medium border border-slate-200/80">
            Hubungi pemilik kedai jika Anda memerlukan akses administratif.
          </div>
        </div>
      </div>
    );
  }

  useEffect(() => {
    // Realtime listener to activity_logs collection
    const q = query(collection(db, 'activity_logs'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: ActivityLog[] = [];
      snapshot.forEach(doc => {
        fetched.push({ id: doc.id, ...doc.data() } as ActivityLog);
      });

      // Sort client-side descending by createdAt
      fetched.sort((a, b) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return timeB - timeA;
      });

      setLogs(fetched);
      setLoading(false);
    }, (err) => {
      console.warn('Failed to fetch activity logs:', err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Unique list of recorded users for filter dropdown
  const uniqueUsers = useMemo(() => {
    const set = new Set<string>();
    logs.forEach(l => {
      if (l.userName) set.add(l.userName);
    });
    return Array.from(set).sort();
  }, [logs]);

  // Key stats calculation
  const stats = useMemo(() => {
    let todayCount = 0;
    let criticalCount = 0;
    let txCount = 0;
    let expenseCount = 0;
    const now = new Date();

    logs.forEach(l => {
      const d = l.createdAt?.toDate ? l.createdAt.toDate() : null;
      if (d && isSameDay(d, now)) {
        todayCount++;
      }
      if (
        l.action === 'TRANSACTION_DELETE' || 
        l.action === 'TRANSACTION_EDIT' || 
        l.action === 'EXPENSE_DELETE' || 
        l.action === 'EMPLOYEE_DELETE' ||
        l.action === 'CATALOG_DELETE'
      ) {
        criticalCount++;
      }
      if (l.action === 'TRANSACTION_CREATE') {
        txCount++;
      }
      if (l.action === 'EXPENSE_CREATE' || l.action === 'CAPITAL_TRANSACTION') {
        expenseCount++;
      }
    });

    return { total: logs.length, todayCount, criticalCount, txCount, expenseCount };
  }, [logs]);

  // Filtered logs list
  const filteredLogs = useMemo(() => {
    const now = new Date();
    const todayStart = startOfDay(now).getTime();
    const weekStart = subDays(todayStart, 7).getTime();
    const monthStart = subDays(todayStart, 30).getTime();

    return logs.filter(l => {
      // User filter
      if (userFilter !== 'all' && l.userName !== userFilter) return false;

      // Category filter
      if (categoryFilter === 'kritikal') {
        const isCrit = 
          l.action === 'TRANSACTION_DELETE' || 
          l.action === 'TRANSACTION_EDIT' || 
          l.action === 'EXPENSE_DELETE' || 
          l.action === 'EMPLOYEE_DELETE' ||
          l.action === 'CATALOG_DELETE';
        if (!isCrit) return false;
      } else if (categoryFilter !== 'all') {
        if (l.category !== categoryFilter) return false;
      }

      // Date filter
      const txTime = l.createdAt?.toMillis ? l.createdAt.toMillis() : 0;
      if (dateFilter === 'today' && txTime < todayStart) return false;
      if (dateFilter === 'week' && txTime < weekStart) return false;
      if (dateFilter === 'month' && txTime < monthStart) return false;

      // Search term
      if (searchTerm.trim()) {
        const s = searchTerm.toLowerCase();
        const desc = (l.description || '').toLowerCase();
        const user = (l.userName || '').toLowerCase();
        const role = (l.userRole || '').toLowerCase();
        const action = (l.action || '').toLowerCase();
        const orderNum = (l.details?.orderNumber || '').toString().toLowerCase();
        const custName = (l.details?.customerName || '').toString().toLowerCase();
        
        if (
          !desc.includes(s) && 
          !user.includes(s) && 
          !role.includes(s) && 
          !action.includes(s) &&
          !orderNum.includes(s) &&
          !custName.includes(s)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [logs, categoryFilter, userFilter, dateFilter, searchTerm]);

  // Export filtered logs to CSV file for accounting and auditing
  const handleExportCSV = () => {
    if (filteredLogs.length === 0) {
      setToastMsg('Tidak ada log yang dapat diekspor dengan filter saat ini.');
      setTimeout(() => setToastMsg(null), 3500);
      return;
    }

    const headers = ['Waktu', 'Nama Pelaku', 'Role', 'Aksi', 'Kategori', 'Deskripsi', 'Nomor Order / Detail'];
    const rows = filteredLogs.map(l => {
      const dateStr = l.createdAt?.toDate 
        ? format(l.createdAt.toDate(), 'yyyy-MM-dd HH:mm:ss') 
        : '-';
      const roleStr = l.userRole === 'admin' ? 'Admin' : 'Kasir';
      const detailStr = l.details?.orderNumber 
        ? `Order: ${l.details.orderNumber}` 
        : l.details?.amount 
        ? `Nominal: Rp. ${formatIDR(l.details.amount)}` 
        : '';
      
      // Clean string for CSV escaping
      const safe = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;

      return [
        safe(dateStr),
        safe(l.userName || 'Sistem'),
        safe(roleStr),
        safe(l.action),
        safe(l.category),
        safe(l.description),
        safe(detailStr)
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `log_aktivitas_kedai_${format(new Date(), 'yyyyMMdd_HHmm')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'TRANSACTION_DELETE':
        return {
          icon: Trash2,
          label: 'Hapus Transaksi',
          color: 'bg-rose-100 text-rose-700 border-rose-300'
        };
      case 'TRANSACTION_EDIT':
        return {
          icon: Edit,
          label: 'Edit Transaksi',
          color: 'bg-amber-100 text-amber-700 border-amber-300'
        };
      case 'TRANSACTION_CREATE':
        return {
          icon: ShoppingBag,
          label: 'Order Baru',
          color: 'bg-emerald-100 text-emerald-700 border-emerald-300'
        };
      case 'TRANSACTION_PRINT':
        return {
          icon: Printer,
          label: 'Cetak Struk',
          color: 'bg-slate-100 text-slate-700 border-slate-300'
        };
      case 'EXPENSE_CREATE':
        return {
          icon: Receipt,
          label: 'Pengeluaran Kas',
          color: 'bg-blue-100 text-blue-700 border-blue-300'
        };
      case 'EXPENSE_DELETE':
        return {
          icon: Trash2,
          label: 'Hapus Pengeluaran',
          color: 'bg-rose-100 text-rose-700 border-rose-300'
        };
      case 'CAPITAL_TRANSACTION':
        return {
          icon: Wallet,
          label: 'Mutasi Modal/Gaji',
          color: 'bg-indigo-100 text-indigo-700 border-indigo-300'
        };
      case 'LOGIN':
        return {
          icon: LogIn,
          label: 'Login Sistem',
          color: 'bg-violet-100 text-violet-700 border-violet-300'
        };
      case 'CATALOG_CREATE':
      case 'CATALOG_UPDATE':
      case 'CATALOG_DELETE':
        return {
          icon: Package,
          label: 'Katalog Menu',
          color: 'bg-teal-100 text-teal-700 border-teal-300'
        };
      case 'EMPLOYEE_CREATE':
      case 'EMPLOYEE_UPDATE':
      case 'EMPLOYEE_DELETE':
        return {
          icon: Users,
          label: 'Karyawan',
          color: 'bg-fuchsia-100 text-fuchsia-700 border-fuchsia-300'
        };
      default:
        return {
          icon: ClipboardList,
          label: 'Aktivitas',
          color: 'bg-slate-100 text-slate-700 border-slate-200'
        };
    }
  };

  return (
    <div className="p-3.5 sm:p-6 md:p-8 max-w-6xl w-full mx-auto space-y-4 sm:space-y-6 relative overflow-x-hidden">
      {toastMsg && (
        <div className="fixed top-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 animate-in fade-in slide-from-top-4 duration-200 border border-slate-700">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
          <span className="text-sm font-medium">{toastMsg}</span>
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shadow-sm shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900">Log Aktivitas Sistem</h1>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-rose-600 text-white px-2 py-0.5 rounded-full">
                  Khusus Admin
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Audit trail real-time mencatat aktivitas kasir dan admin untuk transparansi dan keamanan kedai.
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls: Search & CSV Export */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <input
              type="text"
              placeholder="Cari deskripsi, pelaku, order..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 sm:py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 outline-none text-xs sm:text-sm bg-white"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          </div>

          <button
            onClick={handleExportCSV}
            className="px-3.5 py-2 sm:py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-colors active:scale-[0.98] cursor-pointer"
            title="Unduh seluruh data log terfilter ke format CSV"
          >
            <Download className="w-4 h-4" />
            <span>Ekspor CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Aktivitas Hari Ini</div>
            <div className="text-lg sm:text-xl font-black text-slate-900">{stats.todayCount} log</div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Order Penjualan</div>
            <div className="text-lg sm:text-xl font-black text-emerald-700">{stats.txCount} order</div>
          </div>
        </div>

        <div 
          onClick={() => setCategoryFilter(categoryFilter === 'kritikal' ? 'all' : 'kritikal')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer shadow-sm flex items-center gap-3 ${
            categoryFilter === 'kritikal'
              ? 'bg-rose-50 border-rose-300 ring-2 ring-rose-200'
              : 'bg-white border-slate-200 hover:border-rose-200'
          }`}
          title="Klik untuk filter khusus aksi edit & hapus"
        >
          <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-rose-800 flex items-center gap-1">
              <span>Hapus & Edit</span>
              {categoryFilter === 'kritikal' && <span className="text-[9px] bg-rose-600 text-white px-1 rounded">Aktif</span>}
            </div>
            <div className="text-lg sm:text-xl font-black text-rose-700">{stats.criticalCount} aksi</div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Pengeluaran & Kas</div>
            <div className="text-lg sm:text-xl font-black text-blue-700">{stats.expenseCount} aksi</div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {[
            { id: 'all', label: 'Semua Aktivitas' },
            { id: 'transaksi', label: 'Penjualan' },
            { id: 'kritikal', label: '⚠️ Edit & Hapus (Kritikal)' },
            { id: 'pengeluaran', label: 'Pengeluaran & Kas' },
            { id: 'katalog', label: 'Katalog Menu' },
            { id: 'karyawan', label: 'Karyawan' },
            { id: 'autentikasi', label: 'Login & Akses' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setCategoryFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                categoryFilter === tab.id
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* User & Date Dropdowns */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-slate-500 font-semibold">
              <User className="w-3.5 h-3.5 text-slate-400" />
              <span>Pelaku:</span>
            </div>
            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 outline-none"
            >
              <option value="all">Semua Pengguna</option>
              {uniqueUsers.map(user => (
                <option key={user} value={user}>{user}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-slate-500 font-semibold">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Rentang:</span>
            </div>
            <div className="flex bg-slate-100 rounded-lg p-0.5 border border-slate-200">
              {[
                { id: 'today', label: 'Hari Ini' },
                { id: 'week', label: '7 Hari' },
                { id: 'month', label: 'Bulan Ini' },
                { id: 'all', label: 'Semua' },
              ].map(d => (
                <button
                  key={d.id}
                  onClick={() => setDateFilter(d.id as any)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                    dateFilter === d.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Logs Table / List Container (Mirrors Laporan Keuangan format) */}
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
        {/* Card Header with Counter & Hint */}
        <div className="p-4 sm:p-5 bg-white border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4 text-slate-700" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">Daftar Rekaman Aktivitas</h3>
              <p className="text-xs text-slate-400">
                Menampilkan {filteredLogs.length} dari {logs.length} total rekaman log sistem
              </p>
            </div>
          </div>
          {filteredLogs.length > 0 && (
            <div className="text-[11px] font-medium text-slate-500 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg self-start sm:self-auto">
              Scroll di dalam daftar ini ↓
            </div>
          )}
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-rose-500" />
            <span className="text-sm font-medium">Memuat catatan log aktivitas...</span>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <ClipboardList className="w-12 h-12 mx-auto mb-2 text-slate-300" />
            <div className="font-semibold text-slate-700">Tidak ada log aktivitas ditemukan</div>
            <p className="text-xs text-slate-400 mt-1">Coba sesuaikan filter atau rentang tanggal di atas.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 overflow-y-auto max-h-[500px] sm:max-h-[580px] lg:max-h-[640px] scrollbar-thin">
            {filteredLogs.map(log => {
              const badge = getActionBadge(log.action);
              const BadgeIcon = badge.icon;
              const dateObj = log.createdAt?.toDate ? log.createdAt.toDate() : new Date();

              const isCritical = 
                log.action === 'TRANSACTION_DELETE' || 
                log.action === 'TRANSACTION_EDIT' || 
                log.action === 'EXPENSE_DELETE' || 
                log.action === 'EMPLOYEE_DELETE' ||
                log.action === 'CATALOG_DELETE';

              return (
                <div 
                  key={log.id} 
                  onClick={() => setSelectedLog(log)}
                  className={`p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors cursor-pointer group ${
                    isCritical ? 'bg-rose-50/40 hover:bg-rose-50/80' : 'hover:bg-slate-50/70'
                  }`}
                  title="Klik untuk melihat rincian detail log"
                >
                  <div className="flex items-start gap-2.5 sm:gap-3 flex-1 min-w-0">
                    <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 border ${badge.color}`}>
                      <BadgeIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap mb-1">
                        {/* Action Badge */}
                        <span className={`text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-md border ${badge.color}`}>
                          {badge.label}
                        </span>

                        {/* User Badge */}
                        <span className="text-[11px] sm:text-xs font-bold text-slate-800 flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                          {log.userRole === 'admin' ? (
                            <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-rose-600" />
                          ) : (
                            <UserCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-600" />
                          )}
                          <span>{log.userName}</span>
                          <span className="text-[10px] text-slate-400 font-normal">
                            ({log.userRole === 'admin' ? 'Admin' : 'Kasir'})
                          </span>
                        </span>

                        {/* Precise Timestamp */}
                        <span className="text-[10px] sm:text-[11px] text-slate-400 font-mono">
                          {format(dateObj, 'dd/MM/yyyy HH:mm:ss')}
                        </span>
                      </div>

                      {/* Human-readable Description */}
                      <p className="text-xs sm:text-sm text-slate-800 font-medium leading-relaxed break-words line-clamp-2">
                        {log.description}
                      </p>

                      {/* Extra metadata tags if available */}
                      {log.details && (log.details.orderNumber || log.details.amount || log.details.customerName) && (
                        <div className="flex items-center gap-1.5 sm:gap-2 mt-1 flex-wrap">
                          {log.details.orderNumber && (
                            <span className="text-[10px] sm:text-[11px] font-mono bg-white text-slate-700 px-2 py-0.5 rounded border border-slate-200 shadow-2xs">
                              Order: {log.details.orderNumber}
                            </span>
                          )}
                          {log.details.customerName && (
                            <span className="text-[10px] sm:text-[11px] font-medium text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200 shadow-2xs">
                              a.n. {log.details.customerName}
                            </span>
                          )}
                          {log.details.paymentMethod && (
                            <span className="text-[10px] sm:text-[11px] font-semibold uppercase text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                              {log.details.paymentMethod}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                    <span className="text-[11px] text-slate-400 font-medium group-hover:text-slate-600 flex items-center gap-0.5">
                      Rincian <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Detail Modal Dialog */}
      {selectedLog && (
        <div 
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setSelectedLog(null)}
        >
          <div 
            className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
                  <Info className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">Detail Log Aktivitas</h3>
                  <p className="text-xs text-slate-500">ID: {selectedLog.id}</p>
                </div>
              </div>
              <button 
                onClick={() => setSelectedLog(null)}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">Waktu Kejadian:</span>
                  <span className="font-mono font-bold text-slate-800">
                    {selectedLog.createdAt?.toDate 
                      ? format(selectedLog.createdAt.toDate(), 'dd MMMM yyyy, HH:mm:ss')
                      : '-'}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">Pelaku (Pengguna):</span>
                  <span className="font-bold text-slate-900 flex items-center gap-1">
                    {selectedLog.userName} ({selectedLog.userRole === 'admin' ? 'Admin' : 'Kasir'})
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">Kategori:</span>
                  <span className="font-semibold uppercase text-slate-700">{selectedLog.category}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">Aksi Sistem:</span>
                  <span className="font-mono font-bold text-rose-600">{selectedLog.action}</span>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 mb-1 text-xs">Deskripsi Aktivitas:</h4>
                <div className="p-3 rounded-xl bg-white border border-slate-200 text-slate-700 font-medium leading-relaxed">
                  {selectedLog.description}
                </div>
              </div>

              {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
                <div>
                  <h4 className="font-bold text-slate-800 mb-1 text-xs">Data Teknis / Metadata:</h4>
                  <div className="p-3 rounded-xl bg-slate-900 text-slate-200 font-mono text-[11px] overflow-x-auto max-h-48 leading-relaxed">
                    <pre>{JSON.stringify(selectedLog.details, null, 2)}</pre>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-xs transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
