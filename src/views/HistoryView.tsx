import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Transaction, TransactionItem, CatalogItem } from '../types';
import { format } from 'date-fns';
import { Coffee, Printer, Search, Eye, CheckCircle2, Filter, Edit, Trash2, Plus, Minus } from 'lucide-react';
import { printReceipt, printKitchenReceipt } from '../lib/printer';
import { formatIDR } from '../lib/format';

export function HistoryView({ isAdmin = false }: { isAdmin?: boolean }) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [viewingTx, setViewingTx] = useState<Transaction | null>(null);
  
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
    await printReceipt(tx);
    setPrintingId(null);
  };

  const handlePrintKitchen = async (tx: Transaction) => {
    setPrintingId(`kitchen-${tx.id}`);
    await printKitchenReceipt(tx);
    setPrintingId(null);
  };

  const startEditing = (tx: Transaction) => {
    setEditingTx(tx);
    setEditCart([...tx.items]);
    setEditPaymentMethod(tx.paymentMethod as 'cash' | 'qris' || 'cash');
  };

  const updateEditQty = (name: string, delta: number) => {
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
    if (!editingTx) return;
    setSavingEdit(true);
    try {
      const totalAmount = editCart.reduce((sum, item) => sum + item.subtotal, 0);
      await updateDoc(doc(db, 'transactions', editingTx.id), {
        items: editCart,
        totalAmount,
        paymentMethod: editPaymentMethod
      });
      setEditingTx(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'transactions');
    } finally {
      setSavingEdit(false);
    }
  };

  const deleteTx = async (txId: string) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus transaksi ini secara permanen?')) {
      try {
        await deleteDoc(doc(db, 'transactions', txId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, 'transactions');
      }
    }
  };

  const filteredTransactions = transactions
    .filter(t => {
      const s = searchTerm.toLowerCase();
      return (
        (t.orderNumber?.toLowerCase().includes(s)) ||
        (t.customerName?.toLowerCase().includes(s)) ||
        (t.items.some(i => i.name.toLowerCase().includes(s)))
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
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-6 bg-slate-50 min-h-full">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Riwayat Order</h1>
          <p className="text-slate-500 mt-1">Daftar semua orderan masuk dan cetak ulang struk.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 max-w-lg w-full">
          <div className="relative flex-1">
            <input
              type="text"
              placeholder="Cari order..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 outline-none"
            />
            <Search className="w-5 h-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          </div>
          
          <div className="flex gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'date' | 'amount')}
              className="px-3 py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-rose-500 outline-none bg-white"
            >
              <option value="date">Urut Tanggal</option>
              <option value="amount">Urut Nominal</option>
            </select>
            
            <button
              onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
              className="px-3 py-3 rounded-xl border border-slate-300 hover:bg-slate-50 outline-none bg-white flex items-center justify-center"
              title={sortOrder === 'desc' ? 'Terbaru / Terbesar' : 'Terlama / Terkecil'}
            >
              <Filter className={`w-5 h-5 text-slate-600 transition-transform ${sortOrder === 'asc' ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
        {filteredTransactions.length === 0 ? (
          <div className="text-center text-slate-500 p-12">Belum ada riwayat order.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredTransactions.map(t => (
              <div key={t.id} className="p-4 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2 md:gap-3 mb-2">
                    <span className="bg-emerald-100 text-emerald-700 font-bold px-3 py-1 rounded-lg text-sm">
                      {t.orderNumber || 'No Order'}
                    </span>
                    {t.orderType === 'grabfood' && (
                      <span className="bg-emerald-100 text-emerald-700 font-bold px-2 py-0.5 rounded-md text-xs">
                        GrabFood
                      </span>
                    )}
                    {t.orderType === 'takeaway' && (
                      <span className="bg-amber-100 text-amber-700 font-bold px-2 py-0.5 rounded-md text-xs">
                        Dibungkus
                      </span>
                    )}
                    {(!t.orderType || t.orderType === 'dine-in') && (
                      <span className="bg-rose-100 text-rose-700 font-bold px-2 py-0.5 rounded-md text-xs">
                        Dine-In
                      </span>
                    )}
                    <span className="font-medium text-slate-900">
                      {t.customerName || 'Pelanggan Umum'}
                    </span>
                    <span className="text-sm text-slate-500">
                      • {t.createdAt ? format((t.inputDate || t.createdAt).toDate(), 'dd MMM yyyy, HH:mm') : '-'}
                    </span>
                  </div>
                  <div className="text-sm text-slate-600 font-medium">
                    {t.items.map(i => `${i.qty}x ${i.name}`).join(', ')}
                  </div>
                </div>
                
                <div className="flex items-center justify-between md:justify-end gap-2 md:gap-4 border-t md:border-t-0 pt-4 md:pt-0 border-slate-100">
                  <div className="text-right mr-2 md:mr-4">
                    <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                      {t.paymentMethod === 'qris' ? 'QRIS' : 'TUNAI'}
                    </div>
                    <div className="text-xl font-black text-emerald-600">
                      Rp. {formatIDR(t.totalAmount)}
                    </div>
                  </div>
                  <button
                    onClick={() => setViewingTx(t)}
                    className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-xl font-medium transition-colors"
                  >
                    <Eye className="w-4 h-4" />
                    <span className="hidden lg:inline">Lihat</span>
                  </button>
                  <button
                    onClick={() => startEditing(t)}
                    className="flex items-center gap-2 bg-amber-100 hover:bg-amber-200 text-amber-700 px-4 py-2 rounded-xl font-medium transition-colors"
                  >
                    <Edit className="w-4 h-4" />
                    <span className="hidden lg:inline">Edit</span>
                  </button>
                  <button
                    onClick={() => deleteTx(t.id!)}
                    className="flex items-center gap-2 bg-rose-100 hover:bg-rose-200 text-rose-700 px-4 py-2 rounded-xl font-medium transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span className="hidden lg:inline">Hapus</span>
                  </button>
                  <button
                    onClick={() => handlePrint(t)}
                    disabled={printingId === t.id}
                    className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-4 py-2 rounded-xl font-medium transition-colors"
                  >
                    <Printer className="w-4 h-4" />
                    <span className="hidden lg:inline">{printingId === t.id ? 'Mencetak...' : 'Cetak'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Receipt Modal */}
      {viewingTx && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 bg-emerald-500 text-white text-center">
              <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold mb-1">Detail Order</h3>
              <p className="text-emerald-100 text-sm">Order: {viewingTx.orderNumber}</p>
            </div>
            
            <div className="p-6 bg-slate-50 border-b border-slate-200 max-h-[50vh] overflow-y-auto">
              <div className="text-center mb-6">
                <h4 className="font-bold text-slate-900">KEDAI CLE AND GEMA</h4>
                <p className="text-sm text-slate-500">Masakan Penuh Cinta</p>
              </div>
              
              <div className="text-sm text-slate-600 space-y-1 mb-4">
                <div className="flex justify-between">
                  <span>No Order:</span>
                  <span className="font-bold text-slate-900">{viewingTx.orderNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tipe:</span>
                  <span className="font-bold text-slate-900">{viewingTx.orderType === 'grabfood' ? 'GrabFood' : viewingTx.orderType === 'takeaway' ? 'Dibungkus' : 'Dine-In'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Pelanggan:</span>
                  <span className="font-bold text-slate-900">{viewingTx.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span>Waktu:</span>
                  <span>{viewingTx.createdAt ? format((viewingTx.inputDate || viewingTx.createdAt).toDate(), 'dd/MM/yyyy HH:mm') : '-'}</span>
                </div>
              </div>
              
              <div className="border-t border-dashed border-slate-300 py-4 my-4 space-y-3">
                {viewingTx.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-sm">
                    <div>
                      <span className="font-medium text-slate-900">{item.name}</span>
                      <div className="text-slate-500">{item.qty}x @ Rp. {formatIDR(item.price)}</div>
                      {item.notes && <div className="text-amber-600 text-xs italic mt-0.5">Catatan: {item.notes}</div>}
                    </div>
                    <span className="font-medium text-slate-900">Rp. {formatIDR(item.subtotal)}</span>
                  </div>
                ))}
              </div>
              
              <div className="flex justify-between items-center font-bold text-lg text-slate-900">
                <span>TOTAL</span>
                <span>Rp. {formatIDR(viewingTx.totalAmount)}</span>
              </div>
              <div className="flex justify-between items-center text-sm text-slate-500 mt-1">
                <span>METODE</span>
                <span className="uppercase">{viewingTx.paymentMethod}</span>
              </div>
            </div>
            
            <div className="p-4 bg-white flex gap-3">
              <button
                onClick={() => setViewingTx(null)}
                className="flex-1 py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
              >
                Tutup
              </button>
              <button
                onClick={() => handlePrintKitchen(viewingTx)}
                disabled={printingId === `kitchen-${viewingTx.id}`}
                className="flex-1 py-3 px-2 rounded-xl font-medium text-white bg-slate-800 hover:bg-slate-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                <Printer className="w-5 h-5" />
                <span className="hidden sm:inline">Struk</span> Dapur
              </button>
              <button
                onClick={() => handlePrint(viewingTx)}
                disabled={printingId === viewingTx.id}
                className="flex-1 py-3 px-2 rounded-xl font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                <Printer className="w-5 h-5" />
                <span className="hidden sm:inline">Struk</span> Kasir
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Edit Transaction Modal */}
      {editingTx && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh]">
            <div className="p-6 bg-amber-500 text-white flex items-center justify-between shrink-0">
              <h3 className="text-xl font-bold">Edit Pesanan</h3>
              <div className="bg-white/20 px-3 py-1 rounded-lg text-sm font-bold">
                {editingTx.orderNumber}
              </div>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1">
              <div className="space-y-4 mb-6">
                {editCart.map((item, idx) => (
                  <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border border-slate-200 rounded-xl">
                    <div className="flex-1">
                      <div className="font-bold text-slate-900">{item.name}</div>
                      <div className="text-sm text-slate-500">Rp. {formatIDR(item.price)} / item</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center bg-slate-100 rounded-lg p-1">
                        <button onClick={() => updateEditQty(item.name, -1)} className="w-8 h-8 rounded bg-white shadow-sm flex items-center justify-center text-rose-600 hover:bg-rose-50">
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-10 text-center font-bold text-slate-900">{item.qty}</span>
                        <button onClick={() => updateEditQty(item.name, 1)} className="w-8 h-8 rounded bg-white shadow-sm flex items-center justify-center text-emerald-600 hover:bg-emerald-50">
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="w-24 text-right font-bold text-slate-900">
                        Rp. {formatIDR(item.subtotal)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mb-6">
                <label className="block text-sm font-medium text-slate-700 mb-2">Tambah Item Baru</label>
                <select 
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none"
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

              <div className="border-t border-slate-200 pt-6">
                <div className="flex justify-between items-center mb-4">
                  <span className="text-slate-600 font-medium">Metode Pembayaran</span>
                  <select
                    value={editPaymentMethod}
                    onChange={(e) => setEditPaymentMethod(e.target.value as 'cash' | 'qris')}
                    className="px-4 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 font-medium text-slate-900"
                  >
                    <option value="cash">TUNAI</option>
                    <option value="qris">QRIS</option>
                  </select>
                </div>
                <div className="flex justify-between items-center text-xl">
                  <span className="font-bold text-slate-900">TOTAL</span>
                  <span className="font-black text-amber-600">Rp. {formatIDR(editCart.reduce((sum, item) => sum + item.subtotal, 0))}</span>
                </div>
              </div>
            </div>
            
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex gap-3 shrink-0">
              <button
                onClick={() => setEditingTx(null)}
                className="flex-1 py-3 px-4 rounded-xl font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-100 transition-colors"
              >
                Batal
              </button>
              <button
                onClick={saveEdit}
                disabled={savingEdit || editCart.length === 0}
                className="flex-1 py-3 px-4 rounded-xl font-bold text-white bg-amber-500 hover:bg-amber-600 disabled:opacity-50 transition-colors"
              >
                {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

