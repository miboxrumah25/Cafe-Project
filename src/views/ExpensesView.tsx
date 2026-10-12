import React, { useState, useEffect } from 'react';
import { collection, addDoc, serverTimestamp, Timestamp, query, where, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Receipt, Check, Search, Calendar, Filter } from 'lucide-react';
import { format } from 'date-fns';
import { formatIDR, parseIDR } from '../lib/format';
import { Transaction } from '../types';
import { logActivity } from '../lib/logger';

export function ExpensesView() {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'Bahan Baku' | 'Operasional'>('Bahan Baku');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  
  const [expenses, setExpenses] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  // Default to current local datetime for the input
  const [inputDate, setInputDate] = useState(() => {
    return format(new Date(), "yyyy-MM-dd'T'HH:mm");
  });

  const [processing, setProcessing] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'transactions'), where('type', '==', 'purchase'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: Transaction[] = [];
      snapshot.forEach(doc => {
        fetched.push({ id: doc.id, ...doc.data() } as Transaction);
      });
      setExpenses(fetched);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'transactions');
    });
    return () => unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !amount) return;

    setProcessing(true);
    const parsedAmount = parseFloat(parseIDR(amount));
    const selectedDate = new Date(inputDate);

    try {
      await addDoc(collection(db, 'transactions'), {
        type: 'purchase',
        category,
        notes,
        totalAmount: parsedAmount,
        paymentMethod: 'cash',
        items: [{
          name,
          price: parsedAmount,
          qty: 1,
          subtotal: parsedAmount
        }],
        createdAt: serverTimestamp(),
        inputDate: Timestamp.fromDate(selectedDate)
      });
      
      setName('');
      setAmount('');
      setNotes('');
      setCategory('Bahan Baku');
      setInputDate(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
      setSuccess(true);

      logActivity({
        action: 'EXPENSE_CREATE',
        category: 'pengeluaran',
        description: `Mencatat belanja ${category}: "${name}" senilai Rp. ${formatIDR(parsedAmount)}${notes ? ` (${notes})` : ''}`,
        details: { name, category, amount: parsedAmount, notes }
      });

      setTimeout(() => setSuccess(false), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'transactions');
    } finally {
      setProcessing(false);
    }
  };

  const filteredExpenses = expenses
    .filter(t => {
      const s = searchTerm.toLowerCase();
      return (
        t.items[0]?.name.toLowerCase().includes(s) ||
        t.category?.toLowerCase().includes(s) ||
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
    <div className="p-3.5 sm:p-6 md:p-8 max-w-6xl w-full mx-auto overflow-x-hidden">
      <div className="mb-6 md:mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center shrink-0">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Catat Pengeluaran</h1>
            <p className="text-slate-500 mt-1 text-sm sm:text-base">Catat pembelian bahan baku atau operasional lainnya.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
        <div className="lg:col-span-1">
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200 p-4 sm:p-6 relative overflow-hidden">
            {success && (
              <div className="absolute inset-0 bg-emerald-500 flex flex-col items-center justify-center text-white z-10 animate-in fade-in duration-300">
                <Check className="w-12 h-12 mb-4" />
                <h2 className="text-xl font-bold text-center">Pengeluaran<br/>Tersimpan</h2>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Nama Pengeluaran</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full px-3 py-2 sm:px-4 sm:py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none transition-all text-sm sm:text-base"
                  placeholder="Contoh: Beli Kopi 5kg"
                />
              </div>
              
              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Kategori</label>
                <select
                  value={category}
                  onChange={e => setCategory(e.target.value as 'Bahan Baku' | 'Operasional')}
                  className="w-full px-3 py-2 sm:px-4 sm:py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none transition-all bg-white text-sm sm:text-base"
                >
                  <option value="Bahan Baku">Bahan Baku</option>
                  <option value="Operasional">Operasional</option>
                </select>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Total Harga (Rp)</label>
                <input
                  type="text"
                  required
                  value={amount}
                  onChange={e => setAmount(formatIDR(e.target.value))}
                  className="w-full px-3 py-2 sm:px-4 sm:py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none transition-all text-sm sm:text-base"
                  placeholder="0"
                />
              </div>
              
              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Tanggal & Waktu</label>
                <input
                  type="datetime-local"
                  required
                  value={inputDate}
                  onChange={e => setInputDate(e.target.value)}
                  className="w-full px-3 py-2 sm:px-4 sm:py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none transition-all bg-white text-sm sm:text-base"
                />
              </div>
              
              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Catatan (Opsional)</label>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 sm:px-4 sm:py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none transition-all resize-none text-sm sm:text-base"
                  placeholder="Tambahkan detail..."
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex flex-col gap-3">
                <div>
                  <div className="text-xs text-slate-500 mb-1">Total Pengeluaran</div>
                  <div className="text-2xl font-bold text-slate-900">
                    Rp. {formatIDR(amount || '0')}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={processing || !name || !amount}
                  className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-4 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors text-sm sm:text-base"
                >
                  Simpan Data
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
                placeholder="Cari pengeluaran..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 outline-none text-sm sm:text-base"
              />
              <Search className="w-5 h-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
            
            <div className="flex gap-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'date' | 'amount')}
                className="px-3 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 outline-none bg-white text-sm sm:text-base"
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
            ) : filteredExpenses.length === 0 ? (
              <div className="p-8 text-center text-slate-500">Belum ada riwayat pengeluaran.</div>
            ) : (
              <div className="divide-y divide-slate-100 overflow-y-auto max-h-[600px] lg:max-h-[calc(100vh-250px)]">
                {filteredExpenses.map(t => (
                  <div key={t.id} className="p-4 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row justify-between gap-3 sm:items-center">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-semibold text-slate-900 text-sm sm:text-base">{t.items[0]?.name || 'Pengeluaran'}</span>
                        {t.category && (
                          <span className="text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                            {t.category}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500">
                        <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {format((t.inputDate || t.createdAt).toDate(), 'dd MMM yyyy, HH:mm')}</span>
                      </div>
                      {t.notes && <div className="text-xs text-slate-500 mt-1 italic">"{t.notes}"</div>}
                    </div>
                    <div className="text-rose-600 font-bold text-sm sm:text-base text-left sm:text-right">
                      Rp. {formatIDR(t.totalAmount)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
