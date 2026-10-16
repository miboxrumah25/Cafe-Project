import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Transaction, AppUser } from '../types';
import { FEATURE_FLAGS } from '../config/features';
import { formatIDR } from '../lib/format';
import { isSuperAdminFerdy } from '../lib/auth';
import { 
  startOfDay, startOfWeek, startOfMonth, startOfYear, 
  endOfDay, endOfWeek, endOfMonth, endOfYear, 
  format, isSameDay, getDaysInMonth, getDay, 
  addMonths, subMonths, isToday 
} from 'date-fns';
import { Calendar as CalendarIcon, TrendingUp, TrendingDown, DollarSign, Download, User, ChevronLeft, ChevronRight, X, Clock, RotateCcw, ShieldAlert } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';

export function ReportsView({ 
  isAdmin = false, 
  currentUser, 
  onOpenResetModal 
}: { 
  isAdmin?: boolean; 
  currentUser?: AppUser | null; 
  onOpenResetModal?: () => void; 
}) {
  const isFerdy = isSuperAdminFerdy(currentUser);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<Period>('daily');
  const [currentDate, setCurrentDate] = useState(new Date());
  
  // Calendar picker state
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date());

  useEffect(() => {
    let start: Date, end: Date;
    switch (period) {
      case 'daily':
        start = startOfDay(currentDate);
        end = endOfDay(currentDate);
        break;
      case 'weekly':
        start = startOfWeek(currentDate, { weekStartsOn: 1 });
        end = endOfWeek(currentDate, { weekStartsOn: 1 });
        break;
      case 'monthly':
        start = startOfMonth(currentDate);
        end = endOfMonth(currentDate);
        break;
      case 'yearly':
        start = startOfYear(currentDate);
        end = endOfYear(currentDate);
        break;
    }

    const q = query(collection(db, 'transactions'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: Transaction[] = [];
      const startTime = start.getTime();
      const endTime = end.getTime();

      snapshot.forEach(doc => {
        const data = { id: doc.id, ...doc.data() } as Transaction;
        if (!FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT && data.type === 'capital_in') {
          return;
        }
        const txTime = (data.inputDate || data.createdAt)?.toMillis?.() || 0;
        if (txTime >= startTime && txTime <= endTime) {
          fetched.push(data);
        }
      });

      // Sort desc client-side
      fetched.sort((a, b) => {
        const timeA = (a.inputDate || a.createdAt)?.toMillis?.() || 0;
        const timeB = (b.inputDate || b.createdAt)?.toMillis?.() || 0;
        return timeB - timeA;
      });
      setTransactions(fetched);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'transactions');
    });
    return () => unsubscribe();
  }, [period, currentDate]);

  const stats = useMemo(() => {
    let omset = 0;
    let expense = 0;
    transactions.forEach(t => {
      if (t.type === 'sale') omset += t.totalAmount;
      if (FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT && t.type === 'capital_in') omset += t.totalAmount;
      if (t.type === 'purchase' || t.type === 'capital_out' || t.type === 'salary') expense += t.totalAmount;
    });
    return { omset, income: omset, expense, profit: omset - expense };
  }, [transactions]);

  const chartData = useMemo(() => {
    const dataMap = new Map<string, { name: string; Omset: number; Pengeluaran: number }>();
    
    transactions.forEach(t => {
      const ts = t.inputDate || t.createdAt;
      let date = new Date();
      if (ts && 'toDate' in ts && typeof ts.toDate === 'function') {
        date = ts.toDate();
      } else if (ts && 'toMillis' in ts && typeof (ts as any).toMillis === 'function') {
        date = new Date((ts as any).toMillis());
      }
      let key = '';
      if (period === 'yearly') {
        key = format(date, 'MMM yy');
      } else {
        key = format(date, 'dd MMM');
      }
      
      if (!dataMap.has(key)) {
        dataMap.set(key, { name: key, Omset: 0, Pengeluaran: 0 });
      }
      
      const entry = dataMap.get(key)!;
      if (t.type === 'sale') entry.Omset += t.totalAmount;
      if (FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT && t.type === 'capital_in') entry.Omset += t.totalAmount;
      if (t.type === 'purchase' || t.type === 'capital_out' || t.type === 'salary') entry.Pengeluaran += t.totalAmount;
    });

    return Array.from(dataMap.values()).reverse();
  }, [transactions, period]);

  const formatHeaderDate = () => {
    switch (period) {
      case 'daily': return format(currentDate, 'dd MMMM yyyy');
      case 'weekly': return `${format(startOfWeek(currentDate, {weekStartsOn:1}), 'dd MMM')} - ${format(endOfWeek(currentDate, {weekStartsOn:1}), 'dd MMM yyyy')}`;
      case 'monthly': return format(currentDate, 'MMMM yyyy');
      case 'yearly': return format(currentDate, 'yyyy');
    }
  };

  const handleSelectDate = (date: Date) => {
    setCurrentDate(date);
    setPeriod('daily');
    setShowCalendarModal(false);
  };

  const exportToPDF = () => {
    const doc = new jsPDF();
    const title = `Laporan Keuangan Kedai Cle and Gema - ${formatHeaderDate()}`;
    
    doc.setFontSize(16);
    doc.text('Laporan Keuangan Kedai Cle and Gema', 14, 20);
    doc.setFontSize(11);
    doc.text(`Periode: ${formatHeaderDate()}`, 14, 28);
    
    doc.text(`Total Omset (Penjualan): Rp. ${formatIDR(stats.omset)}`, 14, 38);
    doc.text(`Total Pengeluaran: Rp. ${formatIDR(stats.expense)}`, 14, 44);
    doc.text(`Laba Bersih (Keuntungan): Rp. ${formatIDR(stats.profit)}`, 14, 50);

    const tableData = transactions.map(t => [
      t.createdAt ? format((t.inputDate || t.createdAt).toDate(), 'dd/MM/yyyy HH:mm') : '-',
      t.type === 'sale' ? 'Penjualan' : t.type === 'capital_in' ? 'Tambah Modal' : t.type === 'purchase' ? 'Belanja' : t.type === 'capital_out' ? 'Tarik Dana' : 'Bayar Gaji',
      t.customerName || (t.type === 'sale' ? 'Pelanggan Umum' : '-'),
      t.type === 'sale' ? (t.orderNumber || '-') : (t.category || '-'),
      t.items.map(i => `${i.qty}x ${i.name}`).join(', '),
      (t.type === 'sale' || (FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT && t.type === 'capital_in')) ? `Rp. ${formatIDR(t.totalAmount)}` : '-',
      (t.type === 'purchase' || t.type === 'capital_out' || t.type === 'salary') ? `Rp. ${formatIDR(t.totalAmount)}` : '-'
    ]);

    autoTable(doc, {
      startY: 58,
      head: [['Waktu', 'Tipe', 'Pelanggan/Pihak', 'Referensi', 'Item', 'Omset/Masuk', 'Pengeluaran']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [56, 119, 35] },
      styles: { fontSize: 8.5 }
    });

    doc.save(`Laporan_CleGema_${format(new Date(), 'yyyyMMdd_HHmmss')}.pdf`);
  };

  const exportToExcel = () => {
    const tableData = transactions.map(t => ({
      'Waktu': t.createdAt ? format((t.inputDate || t.createdAt).toDate(), 'dd/MM/yyyy HH:mm') : '-',
      'Tipe': t.type === 'sale' ? 'Penjualan' : t.type === 'capital_in' ? 'Tambah Modal' : t.type === 'purchase' ? 'Belanja' : t.type === 'capital_out' ? 'Tarik Dana' : 'Bayar Gaji',
      'Pelanggan / Pihak': t.customerName || (t.type === 'sale' ? 'Pelanggan Umum' : '-'),
      'Referensi': t.type === 'sale' ? (t.orderNumber || '-') : (t.category || '-'),
      'Item': t.items.map(i => `${i.qty}x ${i.name}`).join(', '),
      'Omset / Masuk': (t.type === 'sale' || (FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT && t.type === 'capital_in')) ? t.totalAmount : 0,
      'Pengeluaran': (t.type === 'purchase' || t.type === 'capital_out' || t.type === 'salary') ? t.totalAmount : 0
    }));

    const worksheet = XLSX.utils.json_to_sheet(tableData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Laporan Keuangan");

    XLSX.writeFile(workbook, `Laporan_CleGema_${format(new Date(), 'yyyyMMdd_HHmmss')}.xlsx`);
  };

  // Calendar Grid Calculation
  const calendarDays = useMemo(() => {
    const firstDay = startOfMonth(calendarMonth);
    const totalDays = getDaysInMonth(calendarMonth);
    // Monday as first day: Monday is 0, Sunday is 6
    const startOffset = (getDay(firstDay) + 6) % 7;
    
    const days: (Date | null)[] = [];
    for (let i = 0; i < startOffset; i++) {
      days.push(null);
    }
    for (let i = 1; i <= totalDays; i++) {
      const d = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), i);
      days.push(d);
    }
    return days;
  }, [calendarMonth]);

  return (
    <div className="p-3.5 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-4 sm:space-y-6 overflow-x-hidden">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-2">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Laporan Keuangan</h1>
          <p className="text-slate-500 mt-1">Pantau omset penjualan, pengeluaran, laba bersih, dan pilih tanggal laporan.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-white p-1 rounded-xl shadow-xs border border-slate-200 overflow-x-auto max-w-full">
            {(['daily', 'weekly', 'monthly', 'yearly'] as Period[]).map(p => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-2.5 sm:px-3 lg:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-all ${
                  period === p 
                    ? 'bg-emerald-600 text-white shadow-xs' 
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {p === 'daily' ? 'Per Hari' : p === 'weekly' ? 'Per Minggu' : p === 'monthly' ? 'Per Bulan' : 'Per Tahun'}
              </button>
            ))}
          </div>
          <button
            onClick={exportToPDF}
            className="flex items-center gap-2 bg-slate-900 text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-slate-800 transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span className="hidden lg:inline">Cetak PDF</span>
          </button>
          <button
            onClick={exportToExcel}
            className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-emerald-700 transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span className="hidden lg:inline">Cetak Excel</span>
          </button>
        </div>
      </div>

      {/* Date Navigator & Calendar Bar */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
          <button 
            onClick={() => {
              const newDate = new Date(currentDate);
              if(period === 'daily') newDate.setDate(newDate.getDate() - 1);
              if(period === 'weekly') newDate.setDate(newDate.getDate() - 7);
              if(period === 'monthly') newDate.setMonth(newDate.getMonth() - 1);
              if(period === 'yearly') newDate.setFullYear(newDate.getFullYear() - 1);
              setCurrentDate(newDate);
            }}
            className="px-3 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-medium text-sm transition-colors"
          >
            &larr; <span className="hidden sm:inline">Sebelumnya</span>
          </button>

          <div className="font-bold text-slate-800 text-sm sm:text-base flex items-center gap-2 px-2">
            <CalendarIcon className="w-5 h-5 text-emerald-600" />
            <span>{formatHeaderDate()}</span>
          </div>

          <button 
            onClick={() => {
              const newDate = new Date(currentDate);
              if(period === 'daily') newDate.setDate(newDate.getDate() + 1);
              if(period === 'weekly') newDate.setDate(newDate.getDate() + 7);
              if(period === 'monthly') newDate.setMonth(newDate.getMonth() + 1);
              if(period === 'yearly') newDate.setFullYear(newDate.getFullYear() + 1);
              setCurrentDate(newDate);
            }}
            className="px-3 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-medium text-sm transition-colors"
          >
            <span className="hidden sm:inline">Selanjutnya</span> &rarr;
          </button>
        </div>

        {/* Calendar Picker Controls */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-end border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100">
          <button
            onClick={() => {
              setCalendarMonth(currentDate);
              setShowCalendarModal(true);
            }}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-3.5 py-2 rounded-xl text-sm font-bold transition-all shadow-sm active:scale-95"
          >
            <CalendarIcon className="w-4 h-4" />
            <span>Buka Kalender</span>
          </button>

          <div className="relative">
            <input
              type="date"
              value={format(currentDate, 'yyyy-MM-dd')}
              onChange={(e) => {
                if (e.target.value) {
                  const parts = e.target.value.split('-');
                  const selected = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
                  handleSelectDate(selected);
                }
              }}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-xl text-sm font-medium border border-slate-300 outline-none cursor-pointer transition-colors"
              title="Pilih tanggal langsung"
            />
          </div>

          <button
            onClick={() => handleSelectDate(new Date())}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors shadow-sm whitespace-nowrap"
          >
            Hari Ini
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400 animate-pulse">Memuat laporan...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6">
            <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-sm border border-slate-200 flex items-center gap-4">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center shrink-0">
                <TrendingUp className="w-7 h-7" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-bold text-slate-500 mb-0.5">Omset / Penjualan</p>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900">Rp. {formatIDR(stats.omset)}</h3>
                <span className="text-[11px] text-slate-400 font-medium">Pendapatan kotor order</span>
              </div>
            </div>
            
            <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-sm border border-slate-200 flex items-center gap-4">
              <div className="w-14 h-14 bg-rose-100 text-rose-500 rounded-2xl flex items-center justify-center shrink-0">
                <TrendingDown className="w-7 h-7" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-bold text-slate-500 mb-0.5">Total Pengeluaran</p>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900">Rp. {formatIDR(stats.expense)}</h3>
                <span className="text-[11px] text-slate-400 font-medium">Belanja bahan & beban operasional</span>
              </div>
            </div>
            
            <div className={`p-5 sm:p-6 rounded-3xl shadow-sm flex items-center gap-4 text-white ${
              stats.profit >= 0 
                ? 'bg-gradient-to-br from-emerald-600 to-emerald-800' 
                : 'bg-gradient-to-br from-rose-600 to-rose-800'
            }`}>
              <div className="w-14 h-14 bg-white/20 text-white rounded-2xl flex items-center justify-center shrink-0">
                <DollarSign className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <p className="text-xs sm:text-sm font-bold text-white/90">Laba Bersih (Keuntungan)</p>
                  <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                    stats.profit > 0 ? 'bg-white/20 text-white' : stats.profit === 0 ? 'bg-amber-400/30 text-amber-100' : 'bg-black/30 text-rose-200'
                  }`}>
                    {stats.profit > 0 ? 'Untung' : stats.profit === 0 ? 'Impas' : 'Rugi'}
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-white">Rp. {formatIDR(stats.profit)}</h3>
                <span className="text-[11px] text-white/70 font-medium">Omset dikurangi Pengeluaran</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
            <div className="lg:col-span-2 bg-white p-6 rounded-3xl shadow-sm border border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 mb-6">Grafik {period !== 'daily' ? 'Tren' : 'Hari Ini'}</h3>
              <div className="h-72">
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 10, left: 20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} dy={10} />
                      <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} tickFormatter={(val) => `Rp ${val/1000}k`} />
                      <Tooltip 
                        cursor={{fill: '#f1f5f9'}}
                        contentStyle={{borderRadius: '16px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                        formatter={(value: number) => [`Rp. ${formatIDR(value)}`]}
                      />
                      <Legend iconType="circle" wrapperStyle={{paddingTop: '20px'}} />
                      <Bar dataKey="Omset" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={50} />
                      <Bar dataKey="Pengeluaran" fill="#e11d48" radius={[4, 4, 0, 0]} maxBarSize={50} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    Tidak ada data grafik untuk periode ini.
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200 flex flex-col h-[500px] lg:h-auto">
              <h3 className="text-lg font-bold text-slate-900 mb-4">Riwayat Transaksi</h3>
              <div className="flex-1 overflow-y-auto space-y-4 pr-2">
                {transactions.length === 0 ? (
                  <div className="text-center text-slate-500 mt-10">Belum ada transaksi pada periode ini.</div>
                ) : (
                  transactions.map(t => (
                    <div key={t.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 group hover:border-slate-200 transition-all">
                      <div className="flex justify-between items-start mb-2">
                        <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                          (t.type === 'sale' || t.type === 'capital_in') ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                        }`}>
                          {t.type === 'sale' ? 'Penjualan' : 
                           t.type === 'capital_in' ? 'Tambah Modal' : 
                           t.type === 'purchase' ? 'Belanja' : 
                           t.type === 'capital_out' ? 'Tarik Dana' : 
                           'Bayar Gaji'}
                        </span>
                        <span className="text-xs text-slate-500 font-medium">
                          {t.createdAt ? format((t.inputDate || t.createdAt).toDate(), 'dd MMM yyyy, HH:mm') : '-'}
                        </span>
                      </div>

                      {/* Display Customer / Person Name */}
                      <div className="text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5 bg-slate-200/70 px-2.5 py-1 rounded-md w-fit">
                        <User className="w-3.5 h-3.5 text-slate-500" />
                        <span>{t.customerName || (t.type === 'sale' ? 'Pelanggan Umum' : '-')}</span>
                      </div>
                      
                      <div className="text-sm font-medium text-slate-800 mb-2 leading-relaxed">
                        {t.items.map(i => `${i.qty}x ${i.name}`).join(', ')}
                      </div>
                      
                      {t.type !== 'sale' && (
                        <div className="text-xs text-slate-500 mb-2">
                          <span className="inline-block bg-slate-200 px-2 py-0.5 rounded mr-2 font-medium">{t.category}</span>
                          {t.notes && <span>{t.notes}</span>}
                        </div>
                      )}
                      
                      <div className="flex justify-between items-center border-t border-slate-200 pt-2 mt-2">
                        <span className="text-xs text-slate-500 uppercase font-bold tracking-wider">
                          {t.paymentMethod !== 'none' && t.paymentMethod}
                        </span>
                        <span className={`font-bold ${(t.type === 'sale' || t.type === 'capital_in') ? 'text-emerald-600' : 'text-rose-600'}`}>
                          Rp. {formatIDR(t.totalAmount)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Tabel Penambahan Modal (Hanya ditampilkan jika fitur modal diaktifkan oleh developer) */}
          {FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT && (
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200 mt-6 lg:mt-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <h3 className="text-lg font-bold text-slate-900">Riwayat Penambahan Modal</h3>
                <div className="bg-emerald-50 px-4 py-2 rounded-xl border border-emerald-100">
                  <p className="text-sm font-medium text-emerald-800">
                    Total Modal Masuk: <span className="font-black text-emerald-600 ml-1">Rp. {formatIDR(transactions.filter(t => t.type === 'capital_in').reduce((sum, t) => sum + t.totalAmount, 0))}</span>
                  </p>
                </div>
              </div>
              
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-50 text-slate-600 font-medium border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 rounded-tl-xl">Tanggal</th>
                      <th className="px-4 py-3">Penyetor / Pihak</th>
                      <th className="px-4 py-3">Catatan</th>
                      <th className="px-4 py-3 text-right rounded-tr-xl">Jumlah Modal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.filter(t => t.type === 'capital_in').length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-slate-500">Belum ada penambahan modal pada periode ini.</td>
                      </tr>
                    ) : (
                      transactions.filter(t => t.type === 'capital_in').map(t => (
                        <tr key={t.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-3 font-medium text-slate-900">
                            {t.createdAt ? format((t.inputDate || t.createdAt).toDate(), 'dd MMM yyyy, HH:mm') : '-'}
                          </td>
                          <td className="px-4 py-3 text-slate-700 font-semibold">{t.customerName || '-'}</td>
                          <td className="px-4 py-3 text-slate-600">{t.notes || '-'}</td>
                          <td className="px-4 py-3 text-right font-bold text-emerald-600">
                            Rp. {formatIDR(t.totalAmount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Super Admin Ferdy Agusta: Pusat Reset Data Database */}
      {isFerdy && (
        <div className="bg-gradient-to-br from-rose-900 via-rose-950 to-slate-900 rounded-3xl p-4 sm:p-6 text-white border border-rose-800/80 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
              <h3 className="text-base sm:text-lg font-bold">Zona Super Admin: Pusat Reset Data</h3>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-amber-400 text-amber-950 shadow-xs">
                Khusus Ferdy Agusta
              </span>
            </div>
            <p className="text-xs sm:text-sm text-rose-200/90 max-w-2xl leading-relaxed">
              Pembersihan database sistem: reset riwayat order penjualan, reset menu katalog, reset pengeluaran, reset transaksi kas, atau reset pembukuan baru dengan perlindungan password dan fitur cadangan data (JSON).
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenResetModal}
            className="w-full md:w-auto px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 active:bg-amber-500 text-amber-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition-all shrink-0 active:scale-95 border border-amber-300"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Buka Menu Reset Data</span>
          </button>
        </div>
      )}

      {/* Interactive Calendar Modal */}
      {showCalendarModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-2xl animate-in zoom-in-95 duration-200">
            {/* Calendar Header */}
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CalendarIcon className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="text-lg font-bold">Pilih Tanggal Laporan</h3>
                  <p className="text-xs text-slate-400">Pilih tanggal untuk melihat Omset, Pengeluaran & Laba</p>
                </div>
              </div>
              <button 
                onClick={() => setShowCalendarModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Month Navigation */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <button 
                onClick={() => setCalendarMonth(prev => subMonths(prev, 1))}
                className="p-2 hover:bg-slate-200 rounded-xl text-slate-700 transition-colors flex items-center gap-1 text-sm font-semibold"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Bulan Lalu</span>
              </button>

              <span className="font-black text-slate-900 text-base sm:text-lg">
                {format(calendarMonth, 'MMMM yyyy')}
              </span>

              <button 
                onClick={() => setCalendarMonth(prev => addMonths(prev, 1))}
                className="p-2 hover:bg-slate-200 rounded-xl text-slate-700 transition-colors flex items-center gap-1 text-sm font-semibold"
              >
                <span className="hidden sm:inline">Bulan Depan</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Calendar Days Grid */}
            <div className="p-4">
              <div className="grid grid-cols-7 gap-1 text-center mb-2">
                {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((day, idx) => (
                  <div key={idx} className="text-xs font-bold text-slate-400 py-1">
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 text-center">
                {calendarDays.map((day, idx) => {
                  if (!day) {
                    return <div key={`empty-${idx}`} className="h-10" />;
                  }

                  const isSelected = isSameDay(day, currentDate);
                  const isCurrentDay = isToday(day);

                  return (
                    <button
                      key={day.toISOString()}
                      onClick={() => handleSelectDate(day)}
                      className={`h-10 rounded-xl text-sm font-bold flex flex-col items-center justify-center transition-all ${
                        isSelected 
                          ? 'bg-emerald-600 text-white shadow-md scale-105' 
                          : isCurrentDay
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span>{day.getDate()}</span>
                      {isCurrentDay && !isSelected && (
                        <span className="w-1 h-1 bg-emerald-600 rounded-full -mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Quick Preset Buttons */}
              <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    handleSelectDate(new Date());
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors"
                >
                  Hari Ini
                </button>
                <button
                  onClick={() => {
                    const yesterday = new Date();
                    yesterday.setDate(yesterday.getDate() - 1);
                    handleSelectDate(yesterday);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                >
                  Kemarin
                </button>
                <button
                  onClick={() => {
                    setCurrentDate(new Date());
                    setPeriod('weekly');
                    setShowCalendarModal(false);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-50 text-sky-700 hover:bg-sky-100 transition-colors border border-sky-200"
                >
                  Minggu Ini
                </button>
                <button
                  onClick={() => {
                    setCurrentDate(new Date());
                    setPeriod('monthly');
                    setShowCalendarModal(false);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors border border-emerald-200"
                >
                  Bulan Ini
                </button>
                <button
                  onClick={() => {
                    setCurrentDate(new Date());
                    setPeriod('yearly');
                    setShowCalendarModal(false);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-50 text-purple-700 hover:bg-purple-100 transition-colors border border-purple-200"
                >
                  Tahun Ini
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
