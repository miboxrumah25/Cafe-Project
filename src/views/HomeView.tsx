import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, onSnapshot, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Transaction, CatalogItem } from '../types';
import { FEATURE_FLAGS } from '../config/features';
import { formatIDR } from '../lib/format';
import { TrendingUp, TrendingDown, DollarSign, Package, ShoppingBag, Coffee, Wallet, User, Coins, ClipboardList } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { startOfDay, endOfDay, format, startOfWeek, endOfWeek } from 'date-fns';

export function HomeView({ setTab }: { setTab?: (tab: string) => void }) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch transactions
    const qTx = query(collection(db, 'transactions'));
    const unsubTx = onSnapshot(qTx, (snapshot) => {
      const fetched: Transaction[] = [];
      snapshot.forEach(doc => {
        fetched.push({ id: doc.id, ...doc.data() } as Transaction);
      });
      setTransactions(fetched);
    }, (error) => {
      console.error(error);
    });

    // Fetch catalog
    const qCat = query(collection(db, 'catalog'));
    const unsubCat = onSnapshot(qCat, (snapshot) => {
      const fetched: CatalogItem[] = [];
      snapshot.forEach(doc => {
        fetched.push({ id: doc.id, ...doc.data() } as CatalogItem);
      });
      setCatalog(fetched);
      setLoading(false);
    }, (error) => {
      console.error(error);
    });

    return () => {
      unsubTx();
      unsubCat();
    };
  }, []);

  const stats = useMemo(() => {
    const today = new Date();
    const start = startOfDay(today).getTime();
    const end = endOfDay(today).getTime();
    
    let todaySales = 0;
    let todayPurchases = 0;
    let totalOmset = 0;
    let totalPengeluaran = 0;
    let totalMenu = catalog.filter(c => c.type === 'sale').length;

    transactions.forEach(t => {
      const ts = t.inputDate || t.createdAt;
      const txTime = ts?.toMillis ? ts.toMillis() : (ts?.toDate ? ts.toDate().getTime() : 0);
      
      // Calculate Total Omset (Penjualan)
      if (t.type === 'sale') totalOmset += t.totalAmount;
      if (FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT && t.type === 'capital_in') totalOmset += t.totalAmount;

      // Calculate Total Pengeluaran (Belanja + Gaji + Tarik Dana)
      if (t.type === 'purchase' || t.type === 'capital_out' || t.type === 'salary') totalPengeluaran += t.totalAmount;

      // Calculate Today's Stats
      if (txTime >= start && txTime <= end) {
        if (t.type === 'sale') todaySales += t.totalAmount;
        if (t.type === 'purchase') todayPurchases += t.totalAmount;
      }
    });

    const labaSaatIni = totalOmset - totalPengeluaran;

    return { todaySales, todayPurchases, totalMenu, totalOmset, totalPengeluaran, labaSaatIni };
  }, [transactions, catalog]);

  const chartData = useMemo(() => {
    const dataMap = new Map<string, { name: string; Penjualan: number; Belanja: number }>();
    const today = new Date();
    const startWeek = startOfWeek(today, { weekStartsOn: 1 });
    
    // Initialize past 7 days
    for (let i = 0; i < 7; i++) {
      const d = new Date(startWeek);
      d.setDate(d.getDate() + i);
      const key = format(d, 'dd MMM');
      dataMap.set(key, { name: key, Penjualan: 0, Belanja: 0 });
    }

    transactions.forEach(t => {
      const ts = t.inputDate || t.createdAt;
      const date = ts?.toDate ? ts.toDate() : (ts?.toMillis ? new Date(ts.toMillis()) : new Date());
      const key = format(date, 'dd MMM');
      if (dataMap.has(key)) {
        const entry = dataMap.get(key)!;
        if (t.type === 'sale') entry.Penjualan += t.totalAmount;
        if (t.type === 'purchase') entry.Belanja += t.totalAmount;
      }
    });

    return Array.from(dataMap.values());
  }, [transactions]);

  const recentTransactions = useMemo(() => {
    const getTime = (t: Transaction) => {
      const ts = t.inputDate || t.createdAt;
      return ts?.toMillis ? ts.toMillis() : (ts?.toDate ? ts.toDate().getTime() : 0);
    };

    return [...transactions]
      .filter(t => FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT || t.type !== 'capital_in')
      .sort((a, b) => getTime(b) - getTime(a))
      .slice(0, 5);
  }, [transactions]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-50">
        <div className="animate-spin text-amber-500">
          <Coffee className="w-12 h-12" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-3.5 sm:p-6 md:p-8 max-w-6xl w-full mx-auto space-y-4 sm:space-y-6 md:space-y-8 overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-slate-500 mt-1 text-sm sm:text-base">Ringkasan aktivitas dan performa kafe Anda hari ini.</p>
        </div>
        {setTab && (
          <button
            onClick={() => setTab('logs')}
            className="self-start sm:self-auto px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs sm:text-sm flex items-center gap-2 shadow-xs transition-colors active:scale-[0.98]"
          >
            <ClipboardList className="w-4 h-4 text-rose-600" />
            <span>Log Aktivitas Sistem</span>
          </button>
        )}
      </div>

      {/* Stats Widgets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <div 
          onClick={() => setTab && setTab('history')}
          className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200 flex items-center gap-4 cursor-pointer hover:border-emerald-200 hover:shadow-md transition-all active:scale-[0.98]"
        >
          <div className="w-12 h-12 sm:w-14 sm:h-14 bg-emerald-100 text-emerald-500 rounded-2xl flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div>
            <p className="text-xs sm:text-sm font-medium text-slate-500 mb-1">Penjualan Hari Ini</p>
            <h3 className="text-xl sm:text-2xl font-black text-slate-900">Rp. {formatIDR(stats.todaySales)}</h3>
          </div>
        </div>
        
        <div 
          onClick={() => setTab && setTab('expenses')}
          className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200 flex items-center gap-4 cursor-pointer hover:border-rose-200 hover:shadow-md transition-all active:scale-[0.98]"
        >
          <div className="w-12 h-12 sm:w-14 sm:h-14 bg-rose-100 text-rose-500 rounded-2xl flex items-center justify-center shrink-0">
            <TrendingDown className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div>
            <p className="text-xs sm:text-sm font-medium text-slate-500 mb-1">Belanja Hari Ini</p>
            <h3 className="text-xl sm:text-2xl font-black text-slate-900">Rp. {formatIDR(stats.todayPurchases)}</h3>
          </div>
        </div>

        <div 
          onClick={() => setTab && setTab('transactions')}
          className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200 flex items-center gap-4 cursor-pointer hover:border-emerald-200 hover:shadow-md transition-all active:scale-[0.98]"
        >
          <div className={`w-12 h-12 sm:w-14 sm:h-14 ${stats.labaSaatIni >= 0 ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600'} rounded-2xl flex items-center justify-center shrink-0`}>
            <Coins className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div>
            <p className="text-xs sm:text-sm font-medium text-slate-500 mb-0.5">
              {FEATURE_FLAGS.ENABLE_CASH_BALANCE ? 'Saldo Kas Saat Ini' : 'Laba / Keuntungan'}
            </p>
            <h3 className={`text-xl sm:text-2xl font-black ${stats.labaSaatIni >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
              {stats.labaSaatIni < 0 ? '-' : ''}Rp. {formatIDR(Math.abs(stats.labaSaatIni))}
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {stats.labaSaatIni >= 0 ? 'Akumulasi laba bersih saat ini' : 'Defisit biaya operasional'}
            </p>
          </div>
        </div>

        <div className="bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 sm:w-14 sm:h-14 bg-white/10 text-amber-400 rounded-2xl flex items-center justify-center shrink-0">
            <ShoppingBag className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div>
            <p className="text-xs sm:text-sm font-medium text-slate-300 mb-1">Total Menu Aktif</p>
            <h3 className="text-xl sm:text-2xl font-black text-white">{stats.totalMenu} Item</h3>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Chart */}
        <div className="lg:col-span-2 bg-white p-6 rounded-3xl shadow-sm border border-slate-200">
          <h3 className="text-lg font-bold text-slate-900 mb-6">Grafik Aktivitas Minggu Ini</h3>
          <div className="h-72">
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
                <Bar dataKey="Penjualan" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={40} />
                <Bar dataKey="Belanja" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200 flex flex-col h-96 lg:h-auto">
          <h3 className="text-lg font-bold text-slate-900 mb-4">Transaksi Terakhir</h3>
          <div className="flex-1 overflow-y-auto space-y-4">
            {recentTransactions.length === 0 ? (
              <div className="text-center text-slate-500 mt-10">Belum ada transaksi.</div>
            ) : (
              recentTransactions.map(t => (
                <div key={t.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex justify-between items-center gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className={`w-2 h-2 rounded-full ${(t.type === 'sale' || t.type === 'capital_in') ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                      <span className="text-sm font-bold text-slate-800">
                        {t.type === 'sale' ? 'Penjualan' : 
                         t.type === 'capital_in' ? 'Tambah Modal' : 
                         t.type === 'purchase' ? 'Belanja' : 
                         t.type === 'capital_out' ? 'Tarik Dana' : 
                         'Bayar Gaji'}
                      </span>
                      {t.customerName && (
                        <span className="text-xs bg-slate-200/90 text-slate-700 font-semibold px-2 py-0.5 rounded-md flex items-center gap-1 border border-slate-300/50">
                          <User className="w-3 h-3 text-slate-500" />
                          {t.customerName}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {format((t.inputDate || t.createdAt).toDate(), 'dd MMM, HH:mm')}
                    </div>
                  </div>
                  <div className={`font-bold shrink-0 ${(t.type === 'sale' || t.type === 'capital_in') ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {(t.type === 'sale' || t.type === 'capital_in') ? '+' : '-'} Rp. {formatIDR(t.totalAmount)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
