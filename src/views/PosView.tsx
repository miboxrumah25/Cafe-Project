import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, getDocs } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { CatalogItem, TransactionItem, Transaction } from '../types';
import { QrCode, Banknote, Trash2, Plus, Minus, Printer, X, CheckCircle2 } from 'lucide-react';
import { format } from 'date-fns';
import { printReceipt, printKitchenReceipt } from '../lib/printer';
import { formatIDR } from '../lib/format';

export function PosView() {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [cart, setCart] = useState<TransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [showQris, setShowQris] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [confirmPayment, setConfirmPayment] = useState<'cash' | 'qris' | null>(null);
  const [orderType, setOrderType] = useState<'dine-in' | 'takeaway' | 'grabfood'>('dine-in');
  const [customerName, setCustomerName] = useState('');
  const [completedTx, setCompletedTx] = useState<Transaction | null>(null);
  const [selectedDrink, setSelectedDrink] = useState<CatalogItem | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'catalog'), where('type', '==', 'sale'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: CatalogItem[] = [];
      snapshot.forEach(doc => {
        fetched.push({ id: doc.id, ...doc.data() } as CatalogItem);
      });
      fetched.sort((a, b) => a.name.localeCompare(b.name));
      setItems(fetched);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'catalog');
    });
    return () => unsubscribe();
  }, []);

  const handleOrderTypeChange = (type: 'dine-in' | 'takeaway' | 'grabfood') => {
    if (cart.length > 0) {
      if (window.confirm('Mengganti tipe order akan mengosongkan keranjang. Lanjutkan?')) {
        setOrderType(type);
        setCart([]);
      }
    } else {
      setOrderType(type);
    }
  };

  const addToCart = (item: CatalogItem, variant?: 'panas' | 'dingin') => {
    if (item.category === 'minuman' && !variant) {
      setSelectedDrink(item);
      return;
    }

    const currentPrice = orderType === 'grabfood' && item.grabFoodPrice ? item.grabFoodPrice : item.price;

    setCart(prev => {
      const nameWithVariant = variant ? `${item.name} (${variant === 'panas' ? 'Panas' : 'Dingin'})` : item.name;
      const existing = prev.find(i => i.name === nameWithVariant);
      if (existing) {
        return prev.map(i => 
          i.name === nameWithVariant 
            ? { ...i, qty: i.qty + 1, subtotal: (i.qty + 1) * existing.price }
            : i
        );
      }
      return [...prev, { name: nameWithVariant, price: currentPrice, qty: 1, subtotal: currentPrice, ...(variant ? { variant } : {}) }];
    });
    setSelectedDrink(null);
  };

  const updateQty = (name: string, delta: number) => {
    setCart(prev => prev.map(i => {
      if (i.name === name) {
        const newQty = Math.max(0, i.qty + delta);
        return { ...i, qty: newQty, subtotal: newQty * i.price };
      }
      return i;
    }).filter(i => i.qty > 0));
  };

  const updateItemNotes = (name: string, notes: string) => {
    setCart(prev => prev.map(i => i.name === name ? { ...i, notes } : i));
  };

  const total = cart.reduce((sum, item) => sum + item.subtotal, 0);

  const processPayment = async (method: 'cash' | 'qris') => {
    if (cart.length === 0) return;
    
    if (method === 'qris') {
      setShowQris(true);
      return; // Will process after QRIS is confirmed
    }

    await finalizeTransaction('cash');
  };

  const finalizeTransaction = async (method: 'cash' | 'qris') => {
    setProcessing(true);
    try {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayDocs = await getDocs(query(collection(db, 'transactions'), where('type', '==', 'sale'), where('createdAt', '>=', todayStart)));
      const orderCount = todayDocs.size + 1;
      const orderNumber = `CLE-${orderCount.toString().padStart(3, '0')}-${format(new Date(), 'ddMMyy')}`;

      const newTxData = {
        type: 'sale',
        totalAmount: total,
        paymentMethod: method,
        items: cart.map(item => {
          const { variant, ...rest } = item;
          return variant ? { ...rest, variant } : rest;
        }),
        createdAt: serverTimestamp(),
        customerName: customerName.trim() || 'Pelanggan Umum',
        orderNumber,
        orderType
      };

      const docRef = await addDoc(collection(db, 'transactions'), newTxData);
      
      setCompletedTx({
        id: docRef.id,
        ...newTxData,
        createdAt: { toDate: () => new Date() } as any // mock timestamp for immediate UI
      } as Transaction);

      setCart([]);
      setCustomerName('');
      setShowQris(false);
      setShowSuccess(true);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'transactions');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="flex flex-col md:flex-row h-full bg-slate-50">
      {/* Left side - Menu */}
      <div className="flex-1 p-3 sm:p-4 md:p-6 overflow-y-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 md:mb-6">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Menu Pesanan</h1>
          <div className="flex bg-white rounded-xl shadow-sm border border-slate-200 p-1 overflow-x-auto shrink-0">
            <button
              onClick={() => handleOrderTypeChange('dine-in')}
              className={`px-2.5 sm:px-3 md:px-4 py-1.5 md:py-2 rounded-lg text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
                orderType === 'dine-in' 
                  ? 'bg-slate-900 text-white shadow-sm' 
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Makan di Tempat
            </button>
            <button
              onClick={() => handleOrderTypeChange('takeaway')}
              className={`px-2.5 sm:px-3 md:px-4 py-1.5 md:py-2 rounded-lg text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
                orderType === 'takeaway' 
                  ? 'bg-slate-900 text-white shadow-sm' 
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Dibungkus
            </button>
            <button
              onClick={() => handleOrderTypeChange('grabfood')}
              className={`px-2.5 sm:px-3 md:px-4 py-1.5 md:py-2 rounded-lg text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
                orderType === 'grabfood' 
                  ? 'bg-slate-900 text-white shadow-sm' 
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              GrabFood
            </button>
          </div>
        </div>
        
        {loading ? (
          <div className="text-slate-400 animate-pulse text-sm">Memuat menu...</div>
        ) : items.length === 0 ? (
          <div className="text-slate-500 bg-white p-6 sm:p-8 rounded-2xl text-center shadow-sm border border-slate-200 text-sm">
            Belum ada menu. Silakan tambahkan menu di halaman Katalog terlebih dahulu.
          </div>
        ) : (
          <div className="space-y-6 md:space-y-8">
            {items.filter(i => i.category === 'makanan' || !i.category).length > 0 && (
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-slate-500"></span>
                  Makanan
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3 md:gap-4">
                  {items.filter(i => i.category === 'makanan' || !i.category).map(item => (
                    <button
                      key={item.id}
                      onClick={() => addToCart(item)}
                      className="bg-white p-3 md:p-3 rounded-xl sm:rounded-2xl shadow-sm border border-slate-200 hover:border-orange-500 hover:shadow-md transition-all text-left flex flex-col relative cursor-pointer active:scale-[0.98] h-full"
                    >
                      {item.image ? (
                        <img src={item.image} alt={item.name} className="w-full aspect-video object-cover rounded-lg mb-2 bg-slate-100" />
                      ) : (
                        <div className="w-full aspect-video bg-slate-50 rounded-lg mb-2 flex items-center justify-center border border-slate-100">
                          <span className="text-slate-300 text-xs font-medium">Tanpa Foto</span>
                        </div>
                      )}
                      <div className="flex flex-col justify-between flex-1 w-full">
                        <span className="font-semibold text-slate-800 text-xs sm:text-sm md:text-base line-clamp-2 leading-snug">{item.name}</span>
                        <span className="text-emerald-700 font-bold text-xs sm:text-sm mt-1">
                          Rp. {formatIDR(orderType === 'grabfood' && item.grabFoodPrice ? item.grabFoodPrice : item.price)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {items.filter(i => i.category === 'minuman').length > 0 && (
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-rose-500"></span>
                  Minuman
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3 md:gap-4">
                  {items.filter(i => i.category === 'minuman').map(item => (
                    <button
                      key={item.id}
                      onClick={() => addToCart(item)}
                      className="bg-white p-3 md:p-3 rounded-xl sm:rounded-2xl shadow-sm border border-slate-200 hover:border-blue-500 hover:shadow-md transition-all text-left flex flex-col relative cursor-pointer active:scale-[0.98] h-full"
                    >
                      {item.image ? (
                        <img src={item.image} alt={item.name} className="w-full aspect-video object-cover rounded-lg mb-2 bg-slate-100" />
                      ) : (
                        <div className="w-full aspect-video bg-slate-50 rounded-lg mb-2 flex items-center justify-center border border-slate-100">
                          <span className="text-slate-300 text-xs font-medium">Tanpa Foto</span>
                        </div>
                      )}
                      <div className="flex flex-col justify-between flex-1 w-full">
                        <span className="font-semibold text-slate-800 text-xs sm:text-sm md:text-base line-clamp-2 leading-snug">{item.name}</span>
                        <span className="text-emerald-700 font-bold text-xs sm:text-sm mt-1">
                          Rp. {formatIDR(orderType === 'grabfood' && item.grabFoodPrice ? item.grabFoodPrice : item.price)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right side - Cart */}
      <div className="w-full md:w-72 lg:w-88 xl:w-96 bg-white md:border-l border-t md:border-t-0 border-slate-200 flex flex-col shadow-xl z-10 shrink-0 h-[28vh] min-h-[200px] md:h-auto">
        <div className="p-3 md:p-5 border-b border-slate-100 hidden md:block">
          <h2 className="text-lg md:text-xl font-bold text-slate-900">Pesanan Saat Ini</h2>
        </div>
        
        <div className="flex-1 overflow-y-auto p-2.5 md:p-5 space-y-2 md:space-y-4 bg-white">
          <div className="mb-2">
            <input
              type="text"
              placeholder="Nama Pelanggan (Opsional)"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full px-2.5 md:px-4 py-1.5 md:py-2.5 rounded-lg md:rounded-xl border border-slate-300 focus:ring-2 focus:ring-green-600 outline-none text-xs md:text-sm"
            />
          </div>
          
          {cart.length === 0 ? (
            <div className="text-center text-slate-400 my-3 md:my-8 text-xs md:text-sm">Belum ada pesanan</div>
          ) : (
            cart.map((item, idx) => (
              <div key={idx} className="flex flex-col group border-b border-slate-100 pb-2 md:pb-3">
                <div className="flex justify-between items-center">
                  <div className="flex-1 pr-2">
                    <div className="font-medium text-slate-800 text-xs md:text-sm leading-tight">{item.name}</div>
                    <div className="text-slate-500 text-[11px] md:text-xs">Rp. {formatIDR(item.price)}</div>
                  </div>
                  <div className="flex items-center gap-1.5 md:gap-2">
                    <button onClick={() => updateQty(item.name, -1)} className="w-6 h-6 md:w-7 md:h-7 rounded-full bg-slate-100 flex items-center justify-center hover:bg-slate-200 text-slate-600">
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-4 text-center font-semibold text-slate-900 text-xs md:text-sm">{item.qty}</span>
                    <button onClick={() => updateQty(item.name, 1)} className="w-6 h-6 md:w-7 md:h-7 rounded-full bg-emerald-100 flex items-center justify-center hover:bg-emerald-200 text-emerald-700">
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Catatan (Opsional)"
                  value={item.notes || ''}
                  onChange={(e) => updateItemNotes(item.name, e.target.value)}
                  className="mt-1 w-full text-[11px] md:text-xs px-2 py-1 rounded bg-slate-50 border border-slate-200 focus:bg-white focus:border-green-500 outline-none transition-colors"
                />
              </div>
            ))
          )}
        </div>

        <div className="p-2.5 sm:p-3 md:p-5 bg-slate-50 border-t border-slate-200 shrink-0">
          <div className="flex justify-between items-center mb-2 md:mb-4">
            <span className="text-slate-600 font-medium text-xs md:text-sm">Total Tagihan</span>
            <span className="text-base sm:text-lg md:text-2xl font-black text-slate-900">Rp. {formatIDR(total)}</span>
          </div>
          
          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={cart.length === 0 || processing}
              onClick={() => setConfirmPayment('cash')}
              className="bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed text-white py-2 md:py-3 rounded-lg md:rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors text-xs md:text-sm"
            >
              <Banknote className="w-4 h-4" />
              <span>Tunai</span>
            </button>
            <button
              disabled={cart.length === 0 || processing}
              onClick={() => setConfirmPayment('qris')}
              className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white py-2 md:py-3 rounded-lg md:rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors text-xs md:text-sm"
            >
              <QrCode className="w-4 h-4" />
              <span>QRIS</span>
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirmPayment && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-xl font-bold text-slate-900 mb-4">Konfirmasi Pembayaran</h3>
            <p className="text-slate-600 mb-8">
              Apakah anda yakin melakukan pembayaran ini menggunakan {confirmPayment === 'cash' ? 'Tunai' : 'Qris'}?
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmPayment(null)}
                className="flex-1 py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
              >
                Batal
              </button>
              <button
                onClick={() => {
                  const method = confirmPayment;
                  setConfirmPayment(null);
                  processPayment(method);
                }}
                className="flex-1 py-3 px-4 rounded-xl font-medium text-white bg-emerald-600 hover:bg-emerald-700 transition-colors"
              >
                Ya, Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Variant Selection Modal */}
      {selectedDrink && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-2xl font-bold text-slate-900 mb-2">Pilih Varian</h3>
            <p className="text-slate-500 mb-6 font-medium">{selectedDrink.name}</p>
            
            <div className="grid grid-cols-2 gap-4 mb-6">
              <button
                onClick={() => addToCart(selectedDrink, 'panas')}
                className="py-6 px-4 rounded-2xl font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors"
              >
                Panas
              </button>
              <button
                onClick={() => addToCart(selectedDrink, 'dingin')}
                className="py-6 px-4 rounded-2xl font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors"
              >
                Dingin
              </button>
            </div>

            <button
              onClick={() => setSelectedDrink(null)}
              className="w-full py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {/* QRIS Modal */}
      {showQris && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full text-center shadow-2xl">
            <h3 className="text-2xl font-bold text-slate-900 mb-2">Scan QRIS</h3>
            <p className="text-slate-500 mb-6">Total: <strong className="text-slate-900">Rp. {formatIDR(total)}</strong></p>
            
            <div className="w-full bg-slate-100 rounded-2xl mb-8 border-2 border-dashed border-slate-300 p-2 overflow-hidden">
              <img src="/qris.jpeg" alt="QRIS Kedai Cle & Gema" className="w-full h-auto object-contain" />
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowQris(false)}
                className="flex-1 py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
              >
                Batal
              </button>
              <button
                onClick={() => finalizeTransaction('qris')}
                disabled={processing}
                className="flex-1 py-3 px-4 rounded-xl font-medium text-white bg-rose-600 hover:bg-rose-700 transition-colors flex items-center justify-center gap-2"
              >
                {processing ? 'Memproses...' : 'Selesai'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success / Receipt Modal */}
      {showSuccess && completedTx && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 bg-emerald-500 text-white text-center">
              <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold mb-1">Pembayaran Berhasil!</h3>
              <p className="text-emerald-100 text-sm">Order: {completedTx.orderNumber}</p>
            </div>
            
            <div className="p-6 bg-slate-50 border-b border-slate-200">
              <div className="text-center mb-6">
                <h4 className="font-bold text-slate-900">KEDAI CLE AND GEMA</h4>
                <p className="text-sm text-slate-500">Masakan Penuh Cinta</p>
              </div>
              
              <div className="text-sm text-slate-600 space-y-1 mb-4">
                <div className="flex justify-between">
                  <span>No Order:</span>
                  <span className="font-bold text-slate-900">{completedTx.orderNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tipe:</span>
                  <span className="font-bold text-slate-900">{completedTx.orderType === 'grabfood' ? 'GrabFood' : completedTx.orderType === 'takeaway' ? 'Dibungkus' : 'Dine-In'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Pelanggan:</span>
                  <span className="font-bold text-slate-900">{completedTx.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span>Waktu:</span>
                  <span>{format(new Date(), 'dd/MM/yyyy HH:mm')}</span>
                </div>
              </div>
              
              <div className="border-t border-dashed border-slate-300 py-4 my-4 space-y-3">
                {completedTx.items.map((item, idx) => (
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
                <span>Rp. {formatIDR(completedTx.totalAmount)}</span>
              </div>
              <div className="flex justify-between items-center text-sm text-slate-500 mt-1">
                <span>METODE</span>
                <span className="uppercase">{completedTx.paymentMethod}</span>
              </div>
            </div>
            
            <div className="p-4 bg-white flex gap-3">
              <button
                onClick={() => setShowSuccess(false)}
                className="flex-1 py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
              >
                Tutup
              </button>
              <button
                onClick={() => printKitchenReceipt(completedTx)}
                className="flex-1 py-3 px-2 rounded-xl font-medium text-white bg-slate-900 hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
              >
                <Printer className="w-5 h-5" />
                <span className="hidden sm:inline">Struk</span> Dapur
              </button>
              <button
                onClick={() => printReceipt(completedTx)}
                className="flex-1 py-3 px-2 rounded-xl font-medium text-white bg-slate-900 hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
              >
                <Printer className="w-5 h-5" />
                <span className="hidden sm:inline">Struk</span> Kasir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
