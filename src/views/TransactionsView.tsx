import React, { useState, useEffect, useMemo } from 'react';
import { collection, addDoc, serverTimestamp, Timestamp, query, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Wallet, Check, ArrowDownToLine, ArrowUpFromLine, Users, Search, Filter, Calendar, Edit, Trash2, User, AlertTriangle, TrendingUp, TrendingDown, Coins } from 'lucide-react';
import { format } from 'date-fns';
import { formatIDR, parseIDR } from '../lib/format';
import { Transaction } from '../types';
import { FEATURE_FLAGS } from '../config/features';
import { logActivity } from '../lib/logger';

type TransType = 'capital_in' | 'capital_out' | 'salary';

export function TransactionsView() {
  const [type, setType] = useState<TransType>(
    FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT ? 'capital_in' : 'capital_out'
  );
  const [amount, setAmount] = useState('');
  const [personName, setPersonName] = useState('');
  const [notes, setNotes] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [inputDate, setInputDate] = useState(() => {
    return format(new Date(), "yyyy-MM-dd'T'HH:mm");
  });

  const [processing, setProcessing] = useState(false);
  const [success, setSuccess] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editPersonName, setEditPersonName] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [insufficientBalance, setInsufficientBalance] = useState<{show: boolean, currentSaldo: number}>({show: false, currentSaldo: 0});
  const [txToDelete, setTxToDelete] = useState<string | null>(null);

  useEffect(() => {
    // Listen to all transactions for accurate, real-time cash balance
    const q = query(collection(db, 'transactions'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: Transaction[] = [];
      snapshot.forEach(doc => {
        fetched.push({ id: doc.id, ...doc.data() } as Transaction);
      });
      setAllTransactions(fetched);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'transactions');
    });
    return () => unsubscribe();
  }, []);

  // Compute live laba / keuntungan
  const { labaSaatIni, totalOmset, totalKeluar } = useMemo(() => {
    let omset = 0;
    let keluar = 0;
    allTransactions.forEach(t => {
      if (t.type === 'sale') omset += t.totalAmount;
      if (FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT && t.type === 'capital_in') omset += t.totalAmount;
      if (t.type === 'purchase' || t.type === 'capital_out' || t.type === 'salary') keluar += t.totalAmount;
    });
    return {
      labaSaatIni: omset - keluar,
      totalOmset: omset,
      totalKeluar: keluar
    };
  }, [allTransactions]);

  const transactions = useMemo(() => {
    return allTransactions.filter(t => {
      if (!FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT && t.type === 'capital_in') return false;
      return ['capital_in', 'capital_out', 'salary'].includes(t.type);
    });
  }, [allTransactions]);

  const parsedAmount = parseFloat(parseIDR(amount)) || 0;
  const isOverBalance = (type === 'capital_out' || type === 'salary') && parsedAmount > labaSaatIni;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || parsedAmount <= 0) return;

    if (isOverBalance) {
      setInsufficientBalance({ show: true, currentSaldo: labaSaatIni });
      return;
    }

    setConfirmSubmit(true);
  };

  const confirmAndSubmit = async () => {
    setConfirmSubmit(false);
    setProcessing(true);
    const selectedDate = new Date(inputDate);

    if (type === 'capital_out' || type === 'salary') {
      if (labaSaatIni < parsedAmount) {
        setProcessing(false);
        setInsufficientBalance({ show: true, currentSaldo: labaSaatIni });
        return;
      }
    }

    let category: 'Modal' | 'Penarikan' | 'Gaji' = 'Modal';
    let itemName = 'Penambahan Modal';
    if (type === 'capital_out') {
      category = 'Penarikan';
      itemName = 'Penarikan Dana';
    } else if (type === 'salary') {
      category = 'Gaji';
      itemName = 'Pembayaran Gaji';
    }

    try {
      const docRef = await addDoc(collection(db, 'transactions'), {
        type,
        category,
        customerName: personName.trim() || undefined,
        notes,
        totalAmount: parsedAmount,
        paymentMethod: 'cash',
        items: [{
          name: itemName,
          qty: 1,
          price: parsedAmount,
          subtotal: parsedAmount
        }],
        createdAt: serverTimestamp(),
        inputDate: Timestamp.fromDate(selectedDate)
      });

      const transLabel = type === 'capital_in' ? 'Penambahan Modal' : type === 'capital_out' ? 'Penarikan Modal' : 'Pembayaran Gaji';
      logActivity({
        action: 'CAPITAL_TRANSACTION',
        category: 'pengeluaran',
        description: `Mencatat transaksi kas: ${transLabel} sebesar Rp. ${formatIDR(parsedAmount)}${personName ? ` a.n. ${personName}` : ''}${notes ? ` (${notes})` : ''}`,
        details: { type, category, personName, amount: parsedAmount, notes }
      });
      
      setAmount('');
      setPersonName('');
      setNotes('');
      setType(FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT ? 'capital_in' : 'capital_out');
      setInputDate(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (error: any) {
      handleFirestoreError(error, OperationType.CREATE, 'transactions');
    } finally {
      setProcessing(false);
    }
  };

  const saveEdit = async () => {
    if (!editingTx) return;
    setSavingEdit(true);
    try {
      const updatedAmount = parseFloat(parseIDR(editAmount));
      await updateDoc(doc(db, 'transactions', editingTx.id), {
        customerName: editPersonName.trim() || undefined,
        notes: editNotes,
        totalAmount: updatedAmount,
        items: [{
          ...editingTx.items[0],
          price: updatedAmount,
          subtotal: updatedAmount
        }]
      });

      logActivity({
        action: 'TRANSACTION_EDIT',
        category: 'pengeluaran',
        description: `Mengubah transaksi kas ${editingTx.category || editingTx.type} (Nominal: Rp. ${formatIDR(editingTx.totalAmount)} -> Rp. ${formatIDR(updatedAmount)})`,
        details: { id: editingTx.id, oldAmount: editingTx.totalAmount, newAmount: updatedAmount }
      });

      setEditingTx(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'transactions');
    } finally {
      setSavingEdit(false);
    }
  };

  const deleteTx = async () => {
    if (txToDelete) {
      const target = allTransactions.find(t => t.id === txToDelete);
      try {
        await deleteDoc(doc(db, 'transactions', txToDelete));
        logActivity({
          action: 'TRANSACTION_DELETE',
          category: 'pengeluaran',
          description: `Menghapus transaksi kas: ${target?.category || target?.type || 'Kas'} senilai Rp. ${formatIDR(target?.totalAmount || 0)}${target?.customerName ? ` a.n. ${target.customerName}` : ''}`,
          details: { id: txToDelete, amount: target?.totalAmount }
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, 'transactions');
      } finally {
        setTxToDelete(null);
      }
    }
  };

  const filteredTransactions = transactions
    .filter(t => {
      const s = searchTerm.toLowerCase();
      return (
        t.items[0]?.name.toLowerCase().includes(s) ||
        t.category?.toLowerCase().includes(s) ||
        (t.customerName?.toLowerCase().includes(s)) ||
        t.notes?.toLowerCase().includes(s)
      );
    })
    .sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'date') {
        const timeA = (a.inputDate || a.createdAt)?.toMillis() || 0;
        const timeB = (b.inputDate || b.createdAt)?.toMillis() || 0;
        comparison = timeA - timeB;
      } else {
        comparison = a.totalAmount - b.totalAmount;
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });

  return (
    <div className="p-3.5 sm:p-6 md:p-8 max-w-6xl w-full mx-auto h-full flex flex-col space-y-4 sm:space-y-6 overflow-x-hidden">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-slate-900 text-white rounded-2xl flex items-center justify-center shrink-0 shadow-sm">
            <Coins className="w-6 h-6 text-amber-400" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Transaksi & Laba Usaha</h1>
            <p className="text-slate-500 mt-1 text-sm sm:text-base">Pantau laba/keuntungan kafe, tarik dana pemilik, dan bayar gaji karyawan.</p>
          </div>
        </div>
      </div>

      {/* Prominent Laba / Keuntungan Display */}
      <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-800 text-white rounded-3xl p-5 sm:p-7 shadow-lg border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className={`w-16 h-16 ${labaSaatIni >= 0 ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-rose-500/20 text-rose-400 border-rose-500/30'} border rounded-2xl flex items-center justify-center shrink-0 shadow-inner`}>
              <Coins className="w-8 h-8" />
            </div>
            <div>
              <span className={`text-xs sm:text-sm font-semibold ${labaSaatIni >= 0 ? 'text-emerald-400' : 'text-rose-400'} uppercase tracking-wider block`}>
                {FEATURE_FLAGS.ENABLE_CASH_BALANCE ? 'SALDO KAS SAAT INI' : 'LABA / KEUNTUNGAN SAAT INI'}
              </span>
              <div className="text-3xl sm:text-4xl font-black text-white mt-1 tracking-tight">
                {labaSaatIni < 0 ? '-' : ''}Rp. {formatIDR(Math.abs(labaSaatIni))}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {labaSaatIni >= 0
                  ? 'Akumulasi laba bersih dari seluruh omset dikurangi pengeluaran.'
                  : 'Total pengeluaran kafe saat ini melebihi total omset.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 border-t md:border-t-0 pt-4 md:pt-0 border-slate-800">
            <div className="bg-slate-800/80 p-3.5 rounded-2xl border border-slate-700/80">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                <span>Total Omset</span>
              </div>
              <div className="text-base sm:text-lg font-black text-emerald-400 mt-1">
                + Rp. {formatIDR(totalOmset)}
              </div>
            </div>

            <div className="bg-slate-800/80 p-3.5 rounded-2xl border border-slate-700/80">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                <TrendingDown className="w-3.5 h-3.5 text-rose-400" />
                <span>Pengeluaran</span>
              </div>
              <div className="text-base sm:text-lg font-black text-rose-400 mt-1">
                - Rp. {formatIDR(totalKeluar)}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 flex-1">
        <div className="lg:col-span-1">
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200 p-4 sm:p-6 relative overflow-hidden">
            {success && (
              <div className="absolute inset-0 bg-emerald-500 flex flex-col items-center justify-center text-white z-10 animate-in fade-in duration-300">
                <Check className="w-12 h-12 mb-4" />
                <h2 className="text-xl font-bold text-center">Transaksi<br/>Tersimpan</h2>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className={`grid ${FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT ? 'grid-cols-3' : 'grid-cols-2'} gap-2`}>
                {FEATURE_FLAGS.ENABLE_CAPITAL_MANAGEMENT && (
                  <button
                    type="button"
                    onClick={() => setType('capital_in')}
                    className={`p-2 sm:p-3 rounded-xl border-2 transition-all flex flex-col items-center justify-center gap-1 sm:gap-2 ${
                      type === 'capital_in'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 hover:border-slate-300 text-slate-600'
                    }`}
                  >
                    <ArrowDownToLine className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span className="font-bold text-[10px] sm:text-xs text-center leading-tight">Tambah Modal</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setType('capital_out')}
                  className={`p-2 sm:p-3 rounded-xl border-2 transition-all flex flex-col items-center justify-center gap-1 sm:gap-2 ${
                    type === 'capital_out'
                      ? 'border-rose-500 bg-rose-50 text-rose-700'
                      : 'border-slate-200 hover:border-slate-300 text-slate-600'
                  }`}
                >
                  <ArrowUpFromLine className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="font-bold text-[10px] sm:text-xs text-center leading-tight">Tarik Dana</span>
                </button>
                <button
                  type="button"
                  onClick={() => setType('salary')}
                  className={`p-2 sm:p-3 rounded-xl border-2 transition-all flex flex-col items-center justify-center gap-1 sm:gap-2 ${
                    type === 'salary'
                      ? 'border-sky-500 bg-sky-50 text-sky-700'
                      : 'border-slate-200 hover:border-slate-300 text-slate-600'
                  }`}
                >
                  <Users className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="font-bold text-[10px] sm:text-xs text-center leading-tight">Bayar Gaji</span>
                </button>
              </div>

              <div className="space-y-4 pt-4 border-t border-slate-100">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Waktu Transaksi</label>
                  <input
                    type="datetime-local"
                    required
                    value={inputDate}
                    onChange={e => setInputDate(e.target.value)}
                    className="w-full px-3 py-2 sm:px-4 sm:py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-slate-900 focus:border-slate-900 outline-none transition-all text-sm sm:text-base bg-white"
                  />
                </div>
                
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs sm:text-sm font-medium text-slate-700">Total Dana (Rp)</label>
                    {(type === 'capital_out' || type === 'salary') && (
                      <span className="text-[11px] text-slate-500">
                        Maksimal: <strong className="text-slate-800">Rp. {formatIDR(labaSaatIni)}</strong>
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    value={amount}
                    onChange={e => setAmount(formatIDR(e.target.value))}
                    className={`w-full px-3 py-2 sm:px-4 sm:py-3 rounded-xl border outline-none transition-all text-base sm:text-lg font-bold ${
                      isOverBalance ? 'border-rose-500 ring-2 ring-rose-200' : 'border-slate-300 focus:ring-2 focus:ring-slate-900'
                    }`}
                    placeholder="0"
                  />
                  {isOverBalance && (
                    <p className="text-xs text-rose-600 font-semibold mt-1 flex items-center gap-1 animate-in fade-in">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Nominal melebihi laba/keuntungan saat ini (Rp. {formatIDR(labaSaatIni)})</span>
                    </p>
                  )}
                </div>

                {/* Person / Customer Name */}
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">
                    {type === 'capital_in' ? 'Nama Penyetor / Sumber (Opsional)' :
                     type === 'salary' ? 'Nama Karyawan / Penerima Gaji' :
                     'Nama Penarik / Penerima Dana'}
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={personName}
                      onChange={e => setPersonName(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 sm:px-4 sm:pl-10 sm:py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-slate-900 outline-none text-sm sm:text-base bg-white"
                      placeholder={`Misal: ${
                        type === 'capital_in' ? 'Owner / Kasir' :
                        type === 'salary' ? 'Budi / Siti' :
                        'Owner'
                      }`}
                    />
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Catatan Keterangan</label>
                  <textarea
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    rows={2}
                    className="w-full px-3 py-2 sm:px-4 sm:py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-slate-900 focus:border-slate-900 outline-none transition-all resize-none text-sm sm:text-base"
                    placeholder={`Misal: ${
                      type === 'capital_in' ? 'Tambahan modal operasional' :
                      type === 'capital_out' ? 'Tarik tunai' :
                      'Gaji bulan ini'
                    }`}
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={processing || !amount}
                  className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-4 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors text-sm sm:text-base shadow-sm"
                >
                  <Wallet className="w-5 h-5" />
                  {processing ? 'Memproses...' : 'Simpan Transaksi'}
                </button>
              </div>
            </form>
          </div>
        </div>

        <div className="lg:col-span-2 flex flex-col h-full min-h-[500px]">
          <div className="flex flex-col sm:flex-row gap-2 mb-4">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Cari transaksi, nama orang, catatan..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-slate-900 outline-none text-sm sm:text-base"
              />
              <Search className="w-5 h-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
            
            <div className="flex gap-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'date' | 'amount')}
                className="px-3 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-slate-900 outline-none bg-white text-sm sm:text-base"
              >
                <option value="date">Urut Tanggal</option>
                <option value="amount">Urut Nominal</option>
              </select>
              
              <button
                onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                className="px-3 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 outline-none bg-white flex items-center justify-center"
                title={sortOrder === 'desc' ? 'Terbaru / Terbesar' : 'Terlama / Terkecil'}
              >
                <Filter className={`w-5 h-5 text-slate-600 transition-transform ${sortOrder === 'asc' ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex-1">
            {loading ? (
              <div className="p-8 text-center text-slate-500 animate-pulse">Memuat data...</div>
            ) : filteredTransactions.length === 0 ? (
              <div className="p-8 text-center text-slate-500">Belum ada riwayat transaksi khusus.</div>
            ) : (
              <div className="divide-y divide-slate-100 overflow-y-auto max-h-[600px] lg:max-h-[calc(100vh-320px)]">
                {filteredTransactions.map(t => (
                  <div key={t.id} className="group p-4 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row justify-between gap-3 sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-semibold text-slate-900 text-sm sm:text-base">{t.items[0]?.name || 'Transaksi'}</span>
                        {t.type === 'capital_in' && (
                          <span className="text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700">
                            Masuk
                          </span>
                        )}
                        {t.type === 'capital_out' && (
                          <span className="text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-700">
                            Keluar
                          </span>
                        )}
                        {t.type === 'salary' && (
                          <span className="text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-md bg-sky-100 text-sky-700">
                            Gaji
                          </span>
                        )}

                        {/* Customer / Actor Name */}
                        {t.customerName && (
                          <span className="text-xs bg-slate-100 text-slate-700 font-semibold px-2 py-0.5 rounded-md flex items-center gap-1 border border-slate-200">
                            <User className="w-3 h-3 text-slate-500" />
                            {t.customerName}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500">
                        <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {format((t.inputDate || t.createdAt).toDate(), 'dd MMM yyyy, HH:mm')}</span>
                      </div>
                      {t.notes && <div className="text-xs text-slate-500 mt-1 italic">"{t.notes}"</div>}
                    </div>
                    <div className="flex items-center gap-4 justify-between sm:justify-end">
                      <div className={`font-bold text-sm sm:text-base text-right ${
                        t.type === 'capital_in' ? 'text-emerald-600' : 'text-rose-600'
                      }`}>
                        {t.type === 'capital_in' ? '+' : '-'} Rp. {formatIDR(t.totalAmount)}
                      </div>
                      <div className="flex items-center gap-2 opacity-100">
                        <button
                          onClick={() => {
                            setEditingTx(t);
                            setEditAmount(formatIDR(t.totalAmount));
                            setEditPersonName(t.customerName || '');
                            setEditNotes(t.notes || '');
                          }}
                          className="p-2 text-slate-600 bg-amber-100 hover:bg-amber-200 hover:text-amber-700 rounded-lg transition-colors flex items-center justify-center"
                          title="Edit"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setTxToDelete(t.id!)}
                          className="p-2 text-slate-600 bg-rose-100 hover:bg-rose-200 hover:text-rose-700 rounded-lg transition-colors flex items-center justify-center"
                          title="Hapus"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Submit Modal */}
      {confirmSubmit && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-sm w-full max-h-[90vh] overflow-y-auto text-center shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-2 sm:mb-3">Konfirmasi Transaksi</h3>
            <p className="text-slate-600 mb-5 sm:mb-6 text-xs sm:text-sm">
              Apakah Anda yakin akan melakukan transaksi ini sebesar <strong className="text-slate-900">Rp. {amount}</strong>?
            </p>
            <div className="flex gap-2.5 sm:gap-3">
              <button
                onClick={() => setConfirmSubmit(false)}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors text-xs sm:text-sm"
              >
                Batal
              </button>
              <button
                onClick={confirmAndSubmit}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-medium text-white bg-slate-900 hover:bg-slate-800 transition-colors text-xs sm:text-sm shadow-xs"
              >
                Ya, Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingTx && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-md w-full max-h-[92vh] overflow-y-auto shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-4 sm:mb-6">Edit Transaksi</h3>
            
            <div className="space-y-3 sm:space-y-4 mb-5 sm:mb-6">
              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1.5">Jumlah (Rp)</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 font-medium text-sm sm:text-base">Rp.</span>
                  <input
                    type="text"
                    value={editAmount}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      setEditAmount(val ? formatIDR(parseInt(val)) : '');
                    }}
                    className="w-full pl-12 pr-4 py-2.5 sm:py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-slate-900 outline-none text-base sm:text-lg font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1.5">Nama Pelanggan / Penyetor / Penerima</label>
                <input
                  type="text"
                  value={editPersonName}
                  onChange={(e) => setEditPersonName(e.target.value)}
                  className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-slate-900 outline-none text-xs sm:text-sm"
                  placeholder="Nama orang..."
                />
              </div>
              
              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1.5">Catatan</label>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-slate-900 outline-none resize-none text-xs sm:text-sm"
                  rows={3}
                />
              </div>
            </div>

            <div className="flex gap-2.5 sm:gap-3">
              <button
                onClick={() => setEditingTx(null)}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors text-xs sm:text-sm"
              >
                Batal
              </button>
              <button
                onClick={saveEdit}
                disabled={savingEdit || !editAmount}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-medium text-white bg-amber-500 hover:bg-amber-600 disabled:opacity-50 transition-colors text-xs sm:text-sm shadow-xs"
              >
                {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {txToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-sm w-full max-h-[90vh] overflow-y-auto text-center shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-2 sm:mb-3">Hapus Riwayat</h3>
            <p className="text-slate-600 mb-5 sm:mb-6 text-xs sm:text-sm">
              Apakah Anda yakin ingin menghapus riwayat transaksi ini?
            </p>
            <div className="flex gap-2.5 sm:gap-3">
              <button
                onClick={() => setTxToDelete(null)}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors text-xs sm:text-sm"
              >
                Batal
              </button>
              <button
                onClick={deleteTx}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-medium text-white bg-rose-600 hover:bg-rose-700 transition-colors text-xs sm:text-sm shadow-xs"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Insufficient Balance Modal */}
      {insufficientBalance.show && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-sm w-full max-h-[90vh] overflow-y-auto text-center shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-3 sm:mb-4">
              <AlertTriangle className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-1.5">Laba Tidak Mencukupi</h3>
            <p className="text-slate-600 mb-5 text-xs sm:text-sm leading-relaxed">
              Transaksi tidak dapat diproses karena nominal melebihi sisa keuntungan bersih saat ini.<br/><br/>
              Laba/Keuntungan saat ini: <strong className="text-rose-600 block text-base sm:text-lg mt-1 font-black">Rp. {formatIDR(insufficientBalance.currentSaldo)}</strong>
            </p>
            <button
              onClick={() => setInsufficientBalance({show: false, currentSaldo: 0})}
              className="w-full py-2.5 sm:py-3 px-4 rounded-xl font-medium text-white bg-slate-900 hover:bg-slate-800 transition-colors text-xs sm:text-sm shadow-xs"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
