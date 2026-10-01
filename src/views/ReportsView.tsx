import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, where, onSnapshot, doc, deleteDoc, updateDoc, Timestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Transaction } from '../types';
import { formatIDR } from '../lib/format';
import { startOfDay, startOfWeek, startOfMonth, startOfYear, endOfDay, endOfWeek, endOfMonth, endOfYear, format } from 'date-fns';
import { Calendar, TrendingUp, TrendingDown, DollarSign, Download } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';

export function ReportsView({ isAdmin = false }: { isAdmin?: boolean }) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<Period>('daily');
  const [currentDate, setCurrentDate] = useState(new Date());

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

    const q = query(
      collection(db, 'transactions'),
      where('createdAt', '>=', Timestamp.fromDate(start)),
      where('createdAt', '<=', Timestamp.fromDate(end))
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: Transaction[] = [];
      snapshot.forEach(doc => {
        fetched.push({ id: doc.id, ...doc.data() } as Transaction);
      });
      // Sort desc client-side
      fetched.sort((a, b) => {
        const timeA = (a.inputDate || a.createdAt)?.toMillis() || 0;
        const timeB = (b.inputDate || b.createdAt)?.toMillis() || 0;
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
    let income = 0;
    let expense = 0;
    transactions.forEach(t => {
      if (t.type === 'sale' || t.type === 'capital_in') income += t.totalAmount;
      if (t.type === 'purchase' || t.type === 'capital_out' || t.type === 'salary') expense += t.totalAmount;
    });
    return { income, expense, profit: income - expense };
  }, [transactions]);

  const chartData = useMemo(() => {
    const dataMap = new Map<string, { name: string; Pemasukan: number; Pengeluaran: number }>();
    
    transactions.forEach(t => {
      let key = '';
      const date = (t.inputDate || t.createdAt)?.toDate() || new Date();
      if (period === 'yearly') {
        key = format(date, 'MMM yy');
      } else {
        key = format(date, 'dd MMM');
      }
      
      if (!dataMap.has(key)) {
        dataMap.set(key, { name: key, Pemasukan: 0, Pengeluaran: 0 });
      }
      
      const entry = dataMap.get(key)!;
      if (t.type === 'sale' || t.type === 'capital_in') entry.Pemasukan += t.totalAmount;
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

  const exportToPDF = () => {
    const doc = new jsPDF();
    const title = `Laporan Keuangan Kedai Cle and Gema - ${formatHeaderDate()}`;
    
    doc.setFontSize(16);
    doc.text('Laporan Keuangan Kedai Cle and Gema', 14, 20);
    doc.setFontSize(11);
    doc.text(`Periode: ${formatHeaderDate()}`, 14, 28);
    
    doc.text(`Total Pemasukan: Rp. ${formatIDR(stats.income)}`, 14, 38);
    doc.text(`Total Pengeluaran: Rp. ${formatIDR(stats.expense)}`, 14, 44);
    doc.text(`Arus Kas Bersih: Rp. ${formatIDR(stats.profit)}`, 14, 50);

    const tableData = transactions.map(t => [
      t.createdAt ? format((t.inputDate || t.createdAt).toDate(), 'dd/MM/yyyy HH:mm') : '-',
      t.type === 'sale' ? 'Penjualan' : t.type === 'capital_in' ? 'Tambah Modal' : t.type === 'purchase' ? 'Belanja' : t.type === 'capital_out' ? 'Tarik Dana' : 'Bayar Gaji',
      t.type === 'sale' ? (t.orderNumber || '-') : (t.category || '-'),
      t.items.map(i => `${i.qty}x ${i.name}`).join(', '),
      (t.type === 'sale' || t.type === 'capital_in') ? `Rp. ${formatIDR(t.totalAmount)}` : '-',
      (t.type === 'purchase' || t.type === 'capital_out' || t.type === 'salary') ? `Rp. ${formatIDR(t.totalAmount)}` : '-'
    ]);

    autoTable(doc, {
      startY: 58,
      head: [['Waktu', 'Tipe', 'Referensi', 'Item', 'Pemasukan', 'Pengeluaran']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [56, 119, 35] },
      styles: { fontSize: 9 }
    });

    doc.save(`Laporan_CleGema_${format(new Date(), 'yyyyMMdd_HHmmss')}.pdf`);
  };

  const exportToExcel = () => {
    const tableData = transactions.map(t => ({
      'Waktu': t.createdAt ? format((t.inputDate || t.createdAt).toDate(), 'dd/MM/yyyy HH:mm') : '-',
      'Tipe': t.type === 'sale' ? 'Penjualan' : t.type === 'capital_in' ? 'Tambah Modal' : t.type === 'purchase' ? 'Belanja' : t.type === 'capital_out' ? 'Tarik Dana' : 'Bayar Gaji',
      'Referensi': t.type === 'sale' ? (t.orderNumber || '-') : (t.category || '-'),
      'Item': t.items.map(i => `${i.qty}x ${i.name}`).join(', '),
      'Pemasukan': (t.type === 'sale' || t.type === 'capital_in') ? t.totalAmount : 0,
      'Pengeluaran': (t.type === 'purchase' || t.type === 'capital_out' || t.type === 'salary') ? t.totalAmount : 0
    }));

    const worksheet = XLSX.utils.json_to_sheet(tableData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Laporan Keuangan");

    XLSX.writeFile(workbook, `Laporan_CleGema_${format(new Date(), 'yyyyMMdd_HHmmss')}.xlsx`);
  };

  return (
    <div className="p-4 lg:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-2">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Laporan Keuangan</h1>
          <p className="text-slate-500 mt-1">Pantau pemasukan, pengeluaran, dan laba kotor.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-white p-1 rounded-xl shadow-sm border border-slate-200">
            {(['daily', 'weekly', 'monthly', 'yearly'] as Period[]).map(p => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 lg:px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  period === p 
                    ? 'bg-emerald-600 text-white shadow-sm' 
                    : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {p === 'daily' ? 'Harian' : p === 'weekly' ? 'Mingguan' : p === 'monthly' ? 'Bulanan' : 'Tahunan'}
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

      <div className="flex items-center justify-between bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
        <button 
          onClick={() => {
            const newDate = new Date(currentDate);
            if(period === 'daily') newDate.setDate(newDate.getDate() - 1);
            if(period === 'weekly') newDate.setDate(newDate.getDate() - 7);
            if(period === 'monthly') newDate.setMonth(newDate.getMonth() - 1);
            if(period === 'yearly') newDate.setFullYear(newDate.getFullYear() - 1);
            setCurrentDate(newDate);
          }}
          className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium"
        >
          &larr; <span className="hidden sm:inline">Sebelumnya</span>
        </button>
        <div className="font-bold text-slate-800 flex items-center gap-2">
          <Calendar className="w-5 h-5 text-emerald-600" />
          {formatHeaderDate()}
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
          className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium"
        >
          <span className="hidden sm:inline">Selanjutnya</span> &rarr;
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400 animate-pulse">Memuat laporan...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6">
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200 flex items-center gap-4">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center shrink-0">
                <TrendingUp className="w-7 h-7" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500 mb-1">Pemasukan (Kotor)</p>
                <h3 className="text-2xl font-black text-slate-900">Rp. {formatIDR(stats.income)}</h3>
              </div>
            </div>
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200 flex items-center gap-4">
              <div className="w-14 h-14 bg-rose-100 text-rose-500 rounded-2xl flex items-center justify-center shrink-0">
                <TrendingDown className="w-7 h-7" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500 mb-1">Pengeluaran</p>
                <h3 className="text-2xl font-black text-slate-900">Rp. {formatIDR(stats.expense)}</h3>
              </div>
            </div>
            <div className="bg-gradient-to-br from-emerald-600 to-emerald-800 p-6 rounded-3xl shadow-sm flex items-center gap-4">
              <div className="w-14 h-14 bg-white/20 text-white rounded-2xl flex items-center justify-center shrink-0">
                <DollarSign className="w-7 h-7" />
              </div>
              <div>
                <p className="text-sm font-medium text-emerald-100 mb-1">Arus Kas Bersih</p>
                <h3 className="text-2xl font-black text-white">Rp. {formatIDR(stats.profit)}</h3>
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
                      <Bar dataKey="Pemasukan" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={50} />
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
                  <div className="text-center text-slate-500 mt-10">Belum ada transaksi.</div>
                ) : (
                  transactions.map(t => (
                    <div key={t.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 group">
                      <div className="flex justify-between items-start mb-2">
                        <span className={`px-2 py-1 rounded text-xs font-bold ${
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
                      
                      <div className="text-sm font-medium text-slate-800 mb-2 leading-relaxed">
                        {t.items.map(i => `${i.qty}x ${i.name}`).join(', ')}
                      </div>
                      
                      {t.type !== 'sale' && (
                        <div className="text-xs text-slate-500 mb-2">
                          <span className="inline-block bg-slate-200 px-2 py-0.5 rounded mr-2">{t.category}</span>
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

          {/* Tabel Penambahan Modal */}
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
                    <th className="px-4 py-3">Pencatat</th>
                    <th className="px-4 py-3">Catatan</th>
                    <th className="px-4 py-3 text-right rounded-tr-xl">Jumlah Modal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.filter(t => t.type === 'capital_in').length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-500">Belum ada penambahan modal.</td>
                    </tr>
                  ) : (
                    transactions.filter(t => t.type === 'capital_in').map(t => (
                      <tr key={t.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {t.createdAt ? format((t.inputDate || t.createdAt).toDate(), 'dd MMM yyyy, HH:mm') : '-'}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{t.cashierName || '-'}</td>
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
        </>
      )}
    </div>
  );
}
