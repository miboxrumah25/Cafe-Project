import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, where, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Transaction, TransactionItem, CatalogItem } from '../types';
import { format, subDays, isValid } from 'date-fns';
import { Coffee, Printer, Search, Eye, CheckCircle2, Filter, Edit, Trash2, Plus, Minus, QrCode, Banknote, User, TrendingUp, Calendar, CalendarDays, RotateCcw, AlertTriangle } from 'lucide-react';
import { printReceipt, printKitchenReceipt, printReceiptBrowser, getCafeAddress, CAFE_INFO } from '../lib/printer';
import { formatIDR } from '../lib/format';
import { logActivity } from '../lib/logger';

export function HistoryView({ isAdmin = false }: { isAdmin?: boolean }) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'cash' | 'qris'>('all');
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [viewingTx, setViewingTx] = useState<Transaction | null>(null);
  const [viewingKitchenTx, setViewingKitchenTx] = useState<Transaction | null>(null);
  
  // Modal state for deleting transaction (avoids window.confirm)
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState(false);

  // Date filtering state - defaults to today so cashier immediately sees today's orders
  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
  const yesterdayStr = useMemo(() => format(subDays(new Date(), 1), 'yyyy-MM-dd'), []);
  const [selectedDate, setSelectedDate] = useState<string>(() => format(new Date(), 'yyyy-MM-dd'));

  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editCart, setEditCart] = useState<TransactionItem[]>([]);
  const [editPaymentMethod, setEditPaymentMethod] = useState<'cash' | 'qris'>('cash');
  const [savingEdit, setSavingEdit] = useState(false);

  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  useEffect(() => {
    const q = query(collection(db, 'catalog'), where('type', '==', 'sale'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const items: CatalogItem[] = [];
      snapshot.forEach(doc => {
        items.push({ id: doc.id, ...doc.data() } as CatalogItem);
      });
      setCatalog(items);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'catalog');
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'transactions'), where('type', '==', 'sale'));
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
  }, []);

  const handlePrint = async (tx: Transaction) => {
    setPrintingId(tx.id);
    try {
      await printReceipt(tx, false);
      logActivity({
        action: 'TRANSACTION_PRINT',
        category: 'transaksi',
        description: `Mencetak ulang struk kasir untuk order ${tx.orderNumber || tx.id}`,
        details: { orderNumber: tx.orderNumber, totalAmount: tx.totalAmount }
      });
    } catch {
      // Handled cleanly
    } finally {
      setPrintingId(null);
    }
  };

  const handlePrintKitchen = async (tx: Transaction) => {
    setPrintingId(`kitchen-${tx.id}`);
    try {
      await printKitchenReceipt(tx);
    } catch {
      // Handled cleanly
    } finally {
      setPrintingId(null);
    }
  };

  const startEditing = (tx: Transaction) => {
    if (!isAdmin) return;
    setEditingTx(tx);
    setEditCart([...tx.items]);
    setEditPaymentMethod(tx.paymentMethod as 'cash' | 'qris' || 'cash');
  };

  const updateEditQty = (name: string, delta: number) => {
    if (!isAdmin) return;
    setEditCart(prev => {
      const existing = prev.find(i => i.name === name);
      if (!existing) return prev;
      const newQty = existing.qty + delta;
      if (newQty <= 0) {
        return prev.filter(i => i.name !== name);
      }
      return prev.map(i => i.name === name ? { ...i, qty: newQty, subtotal: newQty * i.price } : i);
    });
  };

  const addEditItem = (catalogItem: CatalogItem) => {
    if (!isAdmin) return;
    setEditCart(prev => {
      const existing = prev.find(i => i.name === catalogItem.name);
      if (existing) {
        return prev.map(i => i.name === catalogItem.name ? { ...i, qty: i.qty + 1, subtotal: (i.qty + 1) * i.price } : i);
      }
      return [...prev, {
        name: catalogItem.name,
        price: catalogItem.price,
        qty: 1,
        subtotal: catalogItem.price,
        originalPrice: catalogItem.price,
        variant: null,
        notes: ''
      }];
    });
  };

  const saveEdit = async () => {
    if (!isAdmin || !editingTx) return;
    setSavingEdit(true);
    try {
      const totalAmount = editCart.reduce((sum, item) => sum + item.subtotal, 0);
      const isCash = editPaymentMethod === 'cash';
      const cashPaid = isCash ? (editingTx.cashPaid && editingTx.cashPaid >= totalAmount ? editingTx.cashPaid : totalAmount) : undefined;
      const changeAmount = isCash ? Math.max(0, (cashPaid ?? totalAmount) - totalAmount) : undefined;
      await updateDoc(doc(db, 'transactions', editingTx.id), {
        items: editCart,
        totalAmount,
        paymentMethod: editPaymentMethod,
        cashPaid: cashPaid ?? null,
        changeAmount: changeAmount ?? null
      });

      logActivity({
        action: 'TRANSACTION_EDIT',
        category: 'transaksi',
        description: `Mengubah transaksi ${editingTx.orderNumber || editingTx.id} (Total: Rp. ${formatIDR(editingTx.totalAmount)} -> Rp. ${formatIDR(totalAmount)}, Metode: ${editPaymentMethod.toUpperCase()})`,
        details: {
          orderNumber: editingTx.orderNumber,
          oldTotal: editingTx.totalAmount,
          newTotal: totalAmount,
          paymentMethod: editPaymentMethod
        }
      });

      setEditingTx(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'transactions');
    } finally {
      setSavingEdit(false);
    }
  };

  const promptDeleteTx = (t: Transaction) => {
    if (!isAdmin) return;
    setTxToDelete(t);
  };

  const confirmDeleteTx = async () => {
    if (!isAdmin || !txToDelete) return;
    setDeletingTx(true);
    try {
      await deleteDoc(doc(db, 'transactions', txToDelete.id!));
      logActivity({
        action: 'TRANSACTION_DELETE',
        category: 'transaksi',
        description: `Menghapus transaksi ${txToDelete.orderNumber || txToDelete.id} senilai Rp. ${formatIDR(txToDelete.totalAmount || 0)} a.n. ${txToDelete.customerName || 'Pelanggan'}`,
        details: {
          orderNumber: txToDelete.orderNumber,
          totalAmount: txToDelete.totalAmount,
          customerName: txToDelete.customerName
        }
      });
      setTxToDelete(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'transactions');
    } finally {
      setDeletingTx(false);
    }
  };

  const getTxDateString = (t: Transaction): string => {
    const ts = t.inputDate || t.createdAt;
    if (!ts) return '';
    try {
      if ('toDate' in ts && typeof ts.toDate === 'function') {
        const d = ts.toDate();
        return isValid(d) ? format(d, 'yyyy-MM-dd') : '';
      }
      if ('toMillis' in ts && typeof ts.toMillis === 'function') {
        const d = new Date(ts.toMillis());
        return isValid(d) ? format(d, 'yyyy-MM-dd') : '';
      }
      const d = new Date(ts as unknown as string | number);
      return isValid(d) ? format(d, 'yyyy-MM-dd') : '';
    } catch {
      return '';
    }
  };

  const dateFilteredTransactions = useMemo(() => {
    if (!selectedDate) return transactions;
    return transactions.filter(t => getTxDateString(t) === selectedDate);
  }, [transactions, selectedDate]);

  const paymentStats = useMemo(() => {
    let cashTotal = 0;
    let cashCount = 0;
    let qrisTotal = 0;
    let qrisCount = 0;
    let allTotal = 0;

    dateFilteredTransactions.forEach(t => {
      allTotal += t.totalAmount;
      if (t.paymentMethod === 'qris') {
        qrisTotal += t.totalAmount;
        qrisCount++;
      } else {
        cashTotal += t.totalAmount;
        cashCount++;
      }
    });

    return { 
      cashTotal, 
      cashCount, 
      qrisTotal, 
      qrisCount, 
      allTotal, 
      totalCount: dateFilteredTransactions.length 
    };
  }, [dateFilteredTransactions]);

  const filteredTransactions = useMemo(() => {
    return dateFilteredTransactions
      .filter(t => {
        if (paymentFilter === 'cash' && t.paymentMethod !== 'cash') return false;
        if (paymentFilter === 'qris' && t.paymentMethod !== 'qris') return false;
        const s = searchTerm.toLowerCase();
        if (!s) return true;
        return (
          (t.orderNumber?.toLowerCase().includes(s)) ||
          (t.customerName?.toLowerCase().includes(s)) ||
          (t.items.some(i => i.name.toLowerCase().includes(s)))
        );
      })
      .sort((a, b) => {
        let comparison = 0;
        if (sortBy === 'date') {
          const timeA = (a.inputDate || a.createdAt)?.toMillis?.() || 0;
          const timeB = (b.inputDate || b.createdAt)?.toMillis?.() || 0;
          comparison = timeA - timeB;
        } else {
          comparison = a.totalAmount - b.totalAmount;
        }
        return sortOrder === 'asc' ? comparison : -comparison;
      });
  }, [dateFilteredTransactions, paymentFilter, searchTerm, sortBy, sortOrder]);

  const dateFilterLabel = useMemo(() => {
    if (!selectedDate) return 'Semua Riwayat Tanggal';
    if (selectedDate === todayStr) return `Hari Ini (${format(new Date(), 'dd MMM yyyy')})`;
    if (selectedDate === yesterdayStr) return `Kemarin (${format(subDays(new Date(), 1), 'dd MMM yyyy')})`;
    try {
      const parsed = new Date(`${selectedDate}T00:00:00`);
      if (isValid(parsed)) {
        return format(parsed, 'dd MMMM yyyy');
      }
    } catch {
      // fallback
    }
    return selectedDate;
  }, [selectedDate, todayStr, yesterdayStr]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-50">
        <div className="animate-spin text-emerald-600">
          <Coffee className="w-12 h-12" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-3.5 sm:p-6 md:p-8 max-w-6xl w-full mx-auto space-y-4 sm:space-y-6 bg-slate-50 min-h-full overflow-x-hidden">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Riwayat Order</h1>
          <p className="text-slate-500 mt-1 text-xs sm:text-sm">Daftar semua orderan masuk, klasifikasi pembayaran, dan cetak ulang struk.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 max-w-lg w-full">
          <div className="relative flex-1">
            <input
              type="text"
              placeholder="Cari order, nama pelanggan, menu..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 sm:py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 outline-none text-xs sm:text-sm"
            />
            <Search className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          </div>
          
          <div className="flex gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'date' | 'amount')}
              className="px-3 py-2.5 sm:py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 outline-none bg-white text-xs sm:text-sm"
            >
              <option value="date">Urut Tanggal</option>
              <option value="amount">Urut Nominal</option>
            </select>
            
            <button
              onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
              className="px-3 py-2.5 sm:py-3 rounded-xl border border-slate-300 hover:bg-slate-50 outline-none bg-white flex items-center justify-center shrink-0"
              title={sortOrder === 'desc' ? 'Terbaru / Terbesar' : 'Terlama / Terkecil'}
            >
              <Filter className={`w-4 h-4 sm:w-5 sm:h-5 text-slate-600 transition-transform ${sortOrder === 'asc' ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Date Selector Toolbar */}
      <div className="bg-white p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 text-slate-800 font-bold text-xs sm:text-sm mr-1">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
            <span>Pilih Tanggal:</span>
          </div>

          <button
            type="button"
            onClick={() => setSelectedDate(todayStr)}
            className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1 ${
              selectedDate === todayStr
                ? 'bg-rose-600 text-white shadow-sm ring-2 ring-rose-600/30'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <span>Hari Ini</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedDate(yesterdayStr)}
            className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1 ${
              selectedDate === yesterdayStr
                ? 'bg-rose-600 text-white shadow-sm ring-2 ring-rose-600/30'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <span>Kemarin</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedDate('')}
            className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1 ${
              selectedDate === ''
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <span>Semua Tanggal</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-auto min-w-0">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full sm:w-auto px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-semibold rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 outline-none bg-slate-50 hover:bg-white text-slate-800 transition-colors"
            />
          </div>

          {selectedDate && (
            <button
              type="button"
              onClick={() => setSelectedDate('')}
              className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs text-rose-600 hover:bg-rose-50 rounded-xl font-bold border border-rose-200 transition-colors flex items-center gap-1 shrink-0"
              title="Tampilkan Semua Tanggal"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Date Indicator Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-slate-500 px-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-700 flex items-center gap-1.5">
            <CalendarDays className="w-4 h-4 text-rose-500" />
            {dateFilterLabel}
          </span>
          <span className="text-slate-300">•</span>
          <span>{dateFilteredTransactions.length} order ditemukan</span>
        </div>
        {!isAdmin && (
          <span className="text-slate-500 font-medium bg-slate-100 px-2 py-0.5 rounded-md inline-block w-fit text-[11px]">
            Akses Kasir (Lihat & Cetak Struk)
          </span>
        )}
      </div>

      {/* Payment Classification Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-sm flex items-center gap-3.5 sm:gap-4">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-slate-100 text-slate-700 rounded-2xl flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5 sm:w-6 sm:h-6 text-slate-700" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Total Penjualan</div>
            <div className="text-lg sm:text-xl font-black text-slate-900 mt-0.5">Rp. {formatIDR(paymentStats.allTotal)}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">{paymentStats.totalCount} total transaksi</div>
          </div>
        </div>

        <div 
          onClick={() => setPaymentFilter(paymentFilter === 'cash' ? 'all' : 'cash')}
          className={`p-4 sm:p-5 rounded-2xl sm:rounded-3xl border transition-all cursor-pointer shadow-sm flex items-center gap-3.5 sm:gap-4 ${
            paymentFilter === 'cash' 
              ? 'bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-500/20' 
              : 'bg-white border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center shrink-0">
            <Banknote className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
              <span>Pembayaran TUNAI</span>
              {paymentFilter === 'cash' && <span className="text-[10px] bg-emerald-600 text-white px-1.5 py-0.2 rounded font-bold">Aktif</span>}
            </div>
            <div className="text-lg sm:text-xl font-black text-emerald-700 mt-0.5">Rp. {formatIDR(paymentStats.cashTotal)}</div>
            <div className="text-[11px] text-emerald-600 mt-0.5">{paymentStats.cashCount} transaksi tunai</div>
          </div>
        </div>

        <div 
          onClick={() => setPaymentFilter(paymentFilter === 'qris' ? 'all' : 'qris')}
          className={`p-4 sm:p-5 rounded-2xl sm:rounded-3xl border transition-all cursor-pointer shadow-sm flex items-center gap-3.5 sm:gap-4 ${
            paymentFilter === 'qris' 
              ? 'bg-purple-50/80 border-purple-500 ring-2 ring-purple-500/20' 
              : 'bg-white border-slate-200 hover:border-purple-300'
          }`}
        >
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-purple-100 text-purple-600 rounded-2xl flex items-center justify-center shrink-0">
            <QrCode className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-purple-800 flex items-center gap-1.5">
              <span>Pembayaran QRIS</span>
              {paymentFilter === 'qris' && <span className="text-[10px] bg-purple-600 text-white px-1.5 py-0.2 rounded font-bold">Aktif</span>}
            </div>
            <div className="text-lg sm:text-xl font-black text-purple-700 mt-0.5">Rp. {formatIDR(paymentStats.qrisTotal)}</div>
            <div className="text-[11px] text-purple-600 mt-0.5">{paymentStats.qrisCount} transaksi QRIS</div>
          </div>
        </div>
      </div>

      {/* Filter Tabs for Quick Selection */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full">
        <button
          onClick={() => setPaymentFilter('all')}
          className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
            paymentFilter === 'all'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
          }`}
        >
          Semua Metode ({paymentStats.totalCount})
        </button>
        <button
          onClick={() => setPaymentFilter('cash')}
          className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
            paymentFilter === 'cash'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50'
          }`}
        >
          <Banknote className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span>Tunai / Cash ({paymentStats.cashCount})</span>
        </button>
        <button
          onClick={() => setPaymentFilter('qris')}
          className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
            paymentFilter === 'qris'
              ? 'bg-purple-600 text-white shadow-sm'
              : 'bg-white text-purple-700 border border-purple-200 hover:bg-purple-50'
          }`}
        >
          <QrCode className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span>QRIS ({paymentStats.qrisCount})</span>
        </button>
      </div>

      {/* Structured Card Container for Orders List (Mirrors Laporan Keuangan format) */}
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
        {/* Card Header with Counter & Hint */}
        <div className="p-4 sm:p-5 bg-white border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4 text-slate-700" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">Daftar Riwayat Order</h3>
              <p className="text-xs text-slate-400">
                Menampilkan {filteredTransactions.length} transaksi ({dateFilterLabel})
              </p>
            </div>
          </div>
          {filteredTransactions.length > 0 && (
            <div className="text-[11px] font-medium text-slate-500 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg self-start sm:self-auto">
              Scroll di dalam daftar ini ↓
            </div>
          )}
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="text-center text-slate-500 p-8 sm:p-14 space-y-3">
            <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
              <Calendar className="w-6 h-6" />
            </div>
            <div className="font-bold text-slate-800 text-base">
              Tidak ada riwayat order pada {dateFilterLabel}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {paymentFilter !== 'all' ? `Metode pembayaran ${paymentFilter.toUpperCase()} tidak ditemukan. ` : ''}
              {searchTerm ? `Pencarian "${searchTerm}" tidak ditemukan. ` : ''}
              Silakan pilih tanggal lain di menu atas atau tekan tombol di bawah untuk melihat seluruh data.
            </p>
            {selectedDate && (
              <button
                type="button"
                onClick={() => setSelectedDate('')}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors shadow-sm cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Tampilkan Semua Riwayat Tanggal</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 overflow-y-auto max-h-[500px] sm:max-h-[580px] lg:max-h-[640px] scrollbar-thin">
            {filteredTransactions.map(t => (
              <div key={t.id} className="p-3.5 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 hover:bg-slate-50/70 transition-colors">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1.5">
                    <span className="bg-slate-100 text-slate-800 font-bold px-2.5 py-0.5 rounded-lg text-xs sm:text-sm border border-slate-200">
                      {t.orderNumber || 'No Order'}
                    </span>

                    {/* Method Classification Badge */}
                    {t.paymentMethod === 'qris' ? (
                      <span className="bg-purple-100 text-purple-700 border border-purple-200 font-bold px-2 py-0.5 rounded-md text-[11px] sm:text-xs flex items-center gap-1">
                        <QrCode className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> QRIS
                      </span>
                    ) : (
                      <span className="bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold px-2 py-0.5 rounded-md text-[11px] sm:text-xs flex items-center gap-1">
                        <Banknote className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> TUNAI
                      </span>
                    )}

                    {t.orderType === 'grabfood' && (
                      <span className="bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded-md text-[11px] border border-emerald-200">
                        Online Aplikasi
                      </span>
                    )}
                    {t.orderType === 'takeaway' && (
                      <span className="bg-amber-100 text-amber-700 font-bold px-2 py-0.5 rounded-md text-[11px]">
                        Dibungkus
                      </span>
                    )}
                    {(!t.orderType || t.orderType === 'dine-in') && (
                      <span className="bg-rose-100 text-rose-700 font-bold px-2 py-0.5 rounded-md text-[11px]">
                        Dine-In
                      </span>
                    )}

                    {/* Customer Name */}
                    <span className="font-bold text-slate-800 flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-lg text-xs">
                      <User className="w-3 h-3 text-slate-500" />
                      {t.customerName || 'Pelanggan Umum'}
                    </span>

                    <span className="text-[11px] text-slate-400">
                      • {t.createdAt ? format((t.inputDate || t.createdAt).toDate(), 'dd MMM, HH:mm') : '-'}
                    </span>
                  </div>

                  <div className="text-xs sm:text-sm text-slate-600 font-medium line-clamp-2">
                    {t.items.map(i => `${i.qty}x ${i.name}`).join(', ')}
                  </div>
                </div>
                
                <div className="flex items-center justify-between md:justify-end gap-3 border-t md:border-t-0 pt-2.5 md:pt-0 border-slate-100 shrink-0">
                  <div className="text-left md:text-right mr-0 md:mr-3">
                    <div className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider">
                      {t.paymentMethod === 'qris' ? 'VIA QRIS' : 'VIA TUNAI'}
                    </div>
                    <div className="text-base sm:text-lg font-black text-emerald-600">
                      Rp. {formatIDR(t.totalAmount)}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <button
                      onClick={() => setViewingTx(t)}
                      className="flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-xs font-semibold transition-colors active:scale-95 cursor-pointer"
                      title="Lihat Struk"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Lihat</span>
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          onClick={() => startEditing(t)}
                          className="flex items-center gap-1 bg-amber-100 hover:bg-amber-200 text-amber-700 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-xs font-semibold transition-colors active:scale-95 cursor-pointer"
                          title="Edit Pesanan (Admin)"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Edit</span>
                        </button>
                        <button
                          onClick={() => promptDeleteTx(t)}
                          className="flex items-center gap-1 bg-rose-100 hover:bg-rose-200 text-rose-700 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-xs font-semibold transition-colors active:scale-95 cursor-pointer"
                          title="Hapus Transaksi (Admin)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Hapus</span>
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => handlePrint(t)}
                      disabled={printingId === t.id}
                      className="flex items-center gap-1 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-xs font-bold transition-colors shadow-sm active:scale-95 cursor-pointer"
                      title="Cetak Struk"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{printingId === t.id ? '...' : 'Cetak'}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Receipt Preview Modal */}
      {viewingTx && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-4 sm:p-5 bg-emerald-500 text-white text-center shrink-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
              <h3 className="text-lg sm:text-xl font-bold mb-0.5">Detail Order</h3>
              <p className="text-emerald-100 text-xs sm:text-sm">Order: {viewingTx.orderNumber}</p>
            </div>
            
            <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 max-h-[44vh] sm:max-h-[50vh] overflow-y-auto flex-1 min-h-0">
              <div className="text-center mb-3">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-wide">KEDAI CLE AND GEMA</h2>
                <p className="text-xs text-slate-600 font-medium">Masakan Penuh Cinta</p>
                <p className="text-[11px] text-slate-500 mt-0.5 whitespace-pre-line leading-relaxed">{getCafeAddress()}</p>
              </div>
              
              <div className="text-xs sm:text-sm text-slate-600 space-y-1 mb-3">
                <div className="flex justify-between">
                  <span>No Order:</span>
                  <span className="font-bold text-slate-900">{viewingTx.orderNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tipe:</span>
                  <span className="font-bold text-slate-900">{viewingTx.orderType === 'grabfood' ? 'Pesanan Online Aplikasi' : viewingTx.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Pelanggan:</span>
                  <span className="font-bold text-slate-900">{viewingTx.customerName || 'Pelanggan Umum'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Waktu:</span>
                  <span>{viewingTx.createdAt ? format((viewingTx.inputDate || viewingTx.createdAt).toDate(), 'dd/MM/yyyy HH:mm') : '-'}</span>
                </div>
              </div>
              
              <div className="border-t border-dashed border-slate-300 py-3 my-3 space-y-2.5">
                {viewingTx.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-xs sm:text-sm">
                    <div>
                      <span className="font-medium text-slate-900">{item.name}</span>
                      <div className="text-slate-500 text-[11px] sm:text-xs">{item.qty}x @ Rp. {formatIDR(item.price)}</div>
                      {item.notes && <div className="text-amber-600 text-[11px] italic mt-0.5">Catatan: {item.notes}</div>}
                    </div>
                    <span className="font-medium text-slate-900">Rp. {formatIDR(item.subtotal)}</span>
                  </div>
                ))}
              </div>
              
              <div className="flex justify-between items-center font-bold text-base sm:text-lg text-slate-900">
                <span>TOTAL</span>
                <span>Rp. {formatIDR(viewingTx.totalAmount)}</span>
              </div>
              <div className="flex justify-between items-center text-xs sm:text-sm text-slate-500 mt-1">
                <span>METODE</span>
                <span className={`uppercase font-bold px-2 py-0.5 rounded text-xs ${
                  viewingTx.paymentMethod === 'qris' ? 'bg-purple-100 text-purple-700' : 'bg-emerald-100 text-emerald-700'
                }`}>
                  {viewingTx.paymentMethod === 'qris' ? 'QRIS' : 'TUNAI'}
                </span>
              </div>

              {viewingTx.paymentMethod === 'cash' && (
                <div className="mt-2.5 p-2.5 sm:p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs sm:text-sm space-y-1">
                  <div className="flex justify-between items-center text-slate-700">
                    <span>Nominal Dibayar:</span>
                    <span className="font-bold text-slate-900">
                      Rp. {formatIDR(viewingTx.cashPaid !== undefined ? viewingTx.cashPaid : viewingTx.totalAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-emerald-800 border-t border-emerald-200/60 pt-1">
                    <span className="font-bold">Kembalian:</span>
                    <span className="font-extrabold text-sm sm:text-base text-emerald-700">
                      Rp. {formatIDR(viewingTx.changeAmount !== undefined ? viewingTx.changeAmount : Math.max(0, (viewingTx.cashPaid ?? viewingTx.totalAmount) - viewingTx.totalAmount))}
                    </span>
                  </div>
                </div>
              )}

              <div className="text-center text-xs text-slate-400 mt-3 sm:mt-4">
                Terima Kasih Atas Kunjungannya!<br />Datang Lagi Ya! :)
              </div>
            </div>
            
            <div className="p-3 sm:p-4 bg-white flex flex-col gap-2 shrink-0">
              <div className="flex gap-2 sm:gap-3">
                <button
                  onClick={() => setViewingTx(null)}
                  className="flex-1 py-2.5 sm:py-3 px-3 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors text-xs sm:text-sm"
                >
                  Tutup
                </button>
                <button
                  onClick={() => setViewingKitchenTx(viewingTx)}
                  className="flex-1 py-2.5 sm:py-3 px-2 rounded-xl font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors flex items-center justify-center gap-1.5 text-xs sm:text-sm"
                >
                  <Eye className="w-4 h-4 text-amber-600" />
                  <span>Struk Dapur</span>
                </button>
                <button
                  onClick={() => handlePrint(viewingTx)}
                  disabled={printingId === viewingTx.id}
                  className="flex-1 py-2.5 sm:py-3 px-2 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-1.5 text-xs sm:text-sm shadow-md shadow-emerald-600/20"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Kasir</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  printReceiptBrowser(viewingTx);
                }}
                className="w-full py-1.5 sm:py-2 px-3 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-50 border border-slate-200 transition-colors flex items-center justify-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Browser / USB
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kitchen Receipt Preview Modal */}
      {viewingKitchenTx && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-4 sm:p-5 bg-slate-900 text-white text-center shrink-0">
              <h3 className="text-base sm:text-lg font-bold tracking-wider">STRUK DAPUR</h3>
              <p className="text-slate-400 text-xs mt-0.5">Pesanan untuk Dapur / Barista (Tanpa Harga)</p>
            </div>
            
            <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 max-h-[55vh] overflow-y-auto flex-1 min-h-0">
              <div className="text-xs sm:text-sm text-slate-600 space-y-1 mb-3">
                <div className="flex justify-between">
                  <span>No Order:</span>
                  <span className="font-bold text-slate-900">{viewingKitchenTx.orderNumber || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tipe:</span>
                  <span className="font-bold text-slate-900">
                    {viewingKitchenTx.orderType === 'grabfood' ? 'Pesanan Online Aplikasi' : viewingKitchenTx.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Pelanggan:</span>
                  <span className="font-bold text-slate-900">{viewingKitchenTx.customerName || 'Pelanggan Umum'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Waktu:</span>
                  <span>{viewingKitchenTx.createdAt ? format((viewingKitchenTx.inputDate || viewingKitchenTx.createdAt).toDate(), 'dd/MM/yyyy HH:mm') : '-'}</span>
                </div>
              </div>
              
              <div className="border-t-2 border-dashed border-slate-300 py-3 my-2 space-y-2">
                <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Daftar Menu:</div>
                {viewingKitchenTx.items.map((item, idx) => (
                  <div key={idx} className="p-2.5 sm:p-3 bg-white rounded-xl border border-slate-200 shadow-2xs">
                    <div className="flex items-start gap-2.5">
                      <span className="bg-slate-900 text-white font-extrabold text-xs px-2.5 py-1 rounded-md shrink-0">
                        {item.qty}x
                      </span>
                      <div className="flex-1 font-bold text-slate-900 text-xs sm:text-sm leading-snug">
                        {item.name}
                      </div>
                    </div>
                    {item.notes && (
                      <div className="text-amber-700 text-xs italic mt-1.5 pl-8">
                        *Catatan: {item.notes}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {viewingKitchenTx.notes && (
                <div className="mt-3 p-2.5 sm:p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-800">
                  <span className="font-bold">Catatan Khusus: </span>
                  {viewingKitchenTx.notes}
                </div>
              )}

              <div className="text-center text-[11px] text-slate-400 mt-3 border-t border-dashed border-slate-200 pt-2.5">
                Harap siapkan pesanan sesuai urutan tiket dapur
              </div>
            </div>
            
            <div className="p-3 sm:p-4 bg-white flex gap-2.5 sm:gap-3 shrink-0">
              <button
                onClick={() => setViewingKitchenTx(null)}
                className="flex-1 py-2.5 sm:py-3 px-3 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors text-xs sm:text-sm"
              >
                Tutup
              </button>
              <button
                onClick={() => handlePrintKitchen(viewingKitchenTx)}
                disabled={printingId === `kitchen-${viewingKitchenTx.id}`}
                className="flex-1 py-2.5 sm:py-3 px-3 rounded-xl font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 transition-colors text-xs sm:text-sm flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Dapur</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Edit Transaction Modal */}
      {editingTx && isAdmin && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[92vh]">
            <div className="p-4 sm:p-6 bg-amber-500 text-white flex items-center justify-between shrink-0">
              <h3 className="text-lg sm:text-xl font-bold">Edit Pesanan</h3>
              <div className="bg-white/20 px-3 py-1 rounded-lg text-xs sm:text-sm font-bold">
                {editingTx.orderNumber}
              </div>
            </div>
            
            <div className="p-4 sm:p-6 overflow-y-auto flex-1">
              <div className="space-y-3 sm:space-y-4 mb-4 sm:mb-6">
                {editCart.map((item, idx) => (
                  <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 p-3 sm:p-4 border border-slate-200 rounded-xl">
                    <div className="flex-1">
                      <div className="font-bold text-slate-900 text-xs sm:text-sm">{item.name}</div>
                      <div className="text-xs text-slate-500">Rp. {formatIDR(item.price)} / item</div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-3">
                      <div className="flex items-center bg-slate-100 rounded-lg p-1">
                        <button onClick={() => updateEditQty(item.name, -1)} className="w-7 h-7 rounded bg-white shadow-xs flex items-center justify-center text-rose-600 hover:bg-rose-50">
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center font-bold text-slate-900 text-xs sm:text-sm">{item.qty}</span>
                        <button onClick={() => updateEditQty(item.name, 1)} className="w-7 h-7 rounded bg-white shadow-xs flex items-center justify-center text-emerald-600 hover:bg-emerald-50">
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="w-20 text-right font-bold text-slate-900 text-xs sm:text-sm">
                        Rp. {formatIDR(item.subtotal)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mb-4 sm:mb-6">
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1.5">Tambah Item Baru</label>
                <select 
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none text-xs sm:text-sm bg-white"
                  onChange={(e) => {
                    const selected = catalog.find(c => c.id === e.target.value);
                    if (selected) {
                      addEditItem(selected);
                      e.target.value = '';
                    }
                  }}
                  defaultValue=""
                >
                  <option value="" disabled>-- Pilih Menu --</option>
                  {catalog.map(c => (
                    <option key={c.id} value={c.id}>{c.name} - Rp. {formatIDR(c.price)}</option>
                  ))}
                </select>
              </div>

              <div className="border-t border-slate-200 pt-4 sm:pt-6">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-slate-600 font-medium text-xs sm:text-sm">Metode Pembayaran</span>
                  <select
                    value={editPaymentMethod}
                    onChange={(e) => setEditPaymentMethod(e.target.value as 'cash' | 'qris')}
                    className="px-3 py-1.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 font-medium text-slate-900 text-xs sm:text-sm bg-white"
                  >
                    <option value="cash">TUNAI</option>
                    <option value="qris">QRIS</option>
                  </select>
                </div>
                <div className="flex justify-between items-center text-lg sm:text-xl">
                  <span className="font-bold text-slate-900">TOTAL</span>
                  <span className="font-black text-amber-600">Rp. {formatIDR(editCart.reduce((sum, item) => sum + item.subtotal, 0))}</span>
                </div>
              </div>
            </div>
            
            <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-200 flex gap-2.5 sm:gap-3 shrink-0">
              <button
                onClick={() => setEditingTx(null)}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-100 transition-colors text-xs sm:text-sm"
              >
                Batal
              </button>
              <button
                onClick={saveEdit}
                disabled={savingEdit || editCart.length === 0}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-bold text-white bg-amber-500 hover:bg-amber-600 disabled:opacity-50 transition-colors text-xs sm:text-sm shadow-xs"
              >
                {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Transaction Confirmation Modal (In-app) */}
      {txToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-sm w-full max-h-[90vh] overflow-y-auto text-center shadow-2xl animate-in zoom-in-95 duration-200 border border-slate-100">
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-3 sm:mb-4">
              <AlertTriangle className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-1.5">Hapus Transaksi?</h3>
            <p className="text-slate-600 mb-5 sm:mb-6 text-xs sm:text-sm leading-relaxed">
              Apakah Anda yakin ingin menghapus transaksi <strong className="text-slate-900 font-bold">{txToDelete.orderNumber || txToDelete.id}</strong> senilai <strong className="text-emerald-600 font-bold">Rp. {formatIDR(txToDelete.totalAmount)}</strong> secara permanen?
            </p>
            <div className="flex gap-2.5 sm:gap-3">
              <button
                type="button"
                disabled={deletingTx}
                onClick={() => setTxToDelete(null)}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors text-xs sm:text-sm"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingTx}
                onClick={confirmDeleteTx}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 transition-colors text-xs sm:text-sm shadow-xs"
              >
                {deletingTx ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

