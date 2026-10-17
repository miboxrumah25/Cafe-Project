import React, { useState, useEffect, useRef } from 'react';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, getDocs, doc, updateDoc, deleteDoc, Timestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { CatalogItem, TransactionItem, Transaction, OpenBill, OpenBillItem, AppUser } from '../types';
import { QrCode, Banknote, Trash2, Plus, Minus, Printer, X, CheckCircle2, User, AlertCircle, ArrowRight, Utensils, ShoppingBag, Smartphone, ShoppingCart, Coins, Bluetooth, RefreshCw, Zap, Check, Search, Percent, Tag, Receipt, Clock, ClipboardList, Edit3, Ban, Table as TableIcon, CalendarClock, Calendar } from 'lucide-react';
import { format, formatDistanceToNow, subDays } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import {
  printReceipt,
  printKitchenReceipt,
  printReceiptBrowser,
  printKitchenReceiptBrowser,
  printTemporaryBill,
  printTemporaryBillBrowser,
  openCashDrawer,
  getCafeAddress,
  CAFE_INFO,
  getPrinterStatus,
  subscribePrinterStatus,
  pairBluetoothPrinter,
  disconnectBluetoothPrinter,
  testPrintReceipt,
  isBluetoothSupported,
  PrinterStatus,
} from '../lib/printer';
import { formatIDR, parseIDR } from '../lib/format';
import { logActivity } from '../lib/logger';
import { FOOD_SUBCATEGORIES, FOOD_CATEGORY_CONFIG, getFoodSubCategory } from '../lib/categories';

export function PosView({ currentUser }: { currentUser?: AppUser | null } = {}) {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [cart, setCart] = useState<TransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Diskon Pembayaran Custom
  const [showDiscountInput, setShowDiscountInput] = useState<boolean>(false);
  const [discountType, setDiscountType] = useState<'nominal' | 'percent'>('nominal');
  const [discountInput, setDiscountInput] = useState<string>('');
  const [discountReason, setDiscountReason] = useState<string>('');
  
  const [showQris, setShowQris] = useState(false);
  const [showCashModal, setShowCashModal] = useState(false);
  const [cashPaidInput, setCashPaidInput] = useState<string>('');
  const [showSuccess, setShowSuccess] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [openingDrawer, setOpeningDrawer] = useState(false);
  const [drawerStatus, setDrawerStatus] = useState<{ type: 'success' | 'info' | 'error'; message: string } | null>(null);
  const [orderType, setOrderType] = useState<'dine-in' | 'takeaway' | 'grabfood' | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [nameError, setNameError] = useState(false);
  const customerInputRef = useRef<HTMLInputElement>(null);
  const [completedTx, setCompletedTx] = useState<Transaction | null>(null);
  const [selectedDrink, setSelectedDrink] = useState<CatalogItem | null>(null);
  const [pendingOrderType, setPendingOrderType] = useState<'dine-in' | 'takeaway' | 'grabfood' | null>(null);

  // Back Date Mode State (Input Pesanan Tanggal Lampau)
  const [isBackdateMode, setIsBackdateMode] = useState<boolean>(false);
  const [backdateDate, setBackdateDate] = useState<string>(() => format(new Date(), 'yyyy-MM-dd'));
  const [backdateTime, setBackdateTime] = useState<string>(() => format(new Date(), 'HH:mm'));
  const [backdateReason, setBackdateReason] = useState<string>('');

  // Open Bill State (Pesan-Makan-Bayar)
  const [openBills, setOpenBills] = useState<OpenBill[]>([]);
  const [showOpenBillsModal, setShowOpenBillsModal] = useState(false);
  const [activeOpenBill, setActiveOpenBill] = useState<OpenBill | null>(null);
  const [openBillNotice, setOpenBillNotice] = useState<{ type: 'success' | 'info' | 'error'; message: string } | null>(null);
  
  // Settlement state for Open Bill payment
  const [settlingBill, setSettlingBill] = useState<OpenBill | null>(null);
  const [settlingDiscountType, setSettlingDiscountType] = useState<'nominal' | 'percent'>('nominal');
  const [settlingDiscountInput, setSettlingDiscountInput] = useState<string>('');
  const [settlingDiscountReason, setSettlingDiscountReason] = useState<string>('');
  const [showSettlingDiscountInput, setShowSettlingDiscountInput] = useState(false);
  const [settlingPaymentMethod, setSettlingPaymentMethod] = useState<'cash' | 'qris' | null>(null);
  const [settlingCashPaidInput, setSettlingCashPaidInput] = useState<string>('');
  const [billToCancel, setBillToCancel] = useState<OpenBill | null>(null);

  // Status Printer Bluetooth Auto-Print
  const [printerStatus, setPrinterStatus] = useState<PrinterStatus>(() => getPrinterStatus());
  const [showPrinterModal, setShowPrinterModal] = useState(false);
  const [isPairingPrinter, setIsPairingPrinter] = useState(false);
  const [isTestingPrinter, setIsTestingPrinter] = useState(false);
  const [printerActionNotice, setPrinterActionNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  useEffect(() => {
    const unsub = subscribePrinterStatus((status) => {
      setPrinterStatus(status);
    });
    return unsub;
  }, []);

  // Real-time listener for active Open Bills
  useEffect(() => {
    const colRef = collection(db, 'open_bills');
    const unsub = onSnapshot(colRef, (snapshot) => {
      const list: OpenBill[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (!data.status || data.status === 'open') {
          list.push({ id: docSnap.id, ...data } as OpenBill);
        }
      });
      list.sort((a, b) => {
        const getMs = (val: any) => {
          if (!val) return 0;
          if (typeof val.toMillis === 'function') return val.toMillis();
          if (typeof val.toDate === 'function') return val.toDate().getTime();
          if (val.seconds) return val.seconds * 1000;
          if (val instanceof Date) return val.getTime();
          return 0;
        };
        return getMs(b.createdAt) - getMs(a.createdAt);
      });
      setOpenBills(list);
    }, (error) => {
      console.warn('Error listening to open_bills', error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'open_bills');
      } catch {}
    });
    return () => unsub();
  }, []);

  const handlePairPrinter = async () => {
    setIsPairingPrinter(true);
    setPrinterActionNotice(null);
    try {
      const res = await pairBluetoothPrinter(true);
      if (res.success) {
        setPrinterActionNotice({ type: 'success', text: res.message });
      } else {
        setPrinterActionNotice({ type: 'error', text: res.message });
      }
    } catch (err: any) {
      setPrinterActionNotice({ type: 'error', text: err.message || 'Gagal pairing printer.' });
    } finally {
      setIsPairingPrinter(false);
    }
  };

  const handleDisconnectPrinter = () => {
    disconnectBluetoothPrinter();
    setPrinterActionNotice({ type: 'info', text: 'Printer Bluetooth telah diputus / di-reset.' });
  };

  const handleTestPrint = async () => {
    setIsTestingPrinter(true);
    setPrinterActionNotice(null);
    try {
      const res = await testPrintReceipt();
      if (res.success) {
        setPrinterActionNotice({ type: 'success', text: res.message });
      } else {
        setPrinterActionNotice({ type: 'error', text: res.message });
      }
    } catch (err: any) {
      setPrinterActionNotice({ type: 'error', text: err.message || 'Tes cetak gagal.' });
    } finally {
      setIsTestingPrinter(false);
    }
  };

  const handleOpenCashDrawer = async () => {
    if (openingDrawer) return;
    setOpeningDrawer(true);
    try {
      const res = await openCashDrawer();
      if (res.success) {
        setDrawerStatus({ type: 'success', message: res.message });
        logActivity({
          action: 'CASH_DRAWER_OPEN',
          category: 'transaksi',
          description: 'Membuka laci kasir manual (Open Cash Drawer)',
          details: { time: new Date().toISOString() }
        });
      } else {
        setDrawerStatus({ type: 'info', message: res.message });
      }
    } catch {
      setDrawerStatus({ type: 'error', message: 'Gagal membuka laci kasir.' });
    } finally {
      setOpeningDrawer(false);
      setTimeout(() => setDrawerStatus(null), 4500);
    }
  };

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
    if (orderType === type) return;
    if (cart.length > 0) {
      setPendingOrderType(type);
    } else {
      setOrderType(type);
    }
  };

  const isTehTawarSpecial = (item: CatalogItem) => {
    const normalizedName = (item.name || '').trim().toLowerCase();
    return (
      normalizedName === 'teh tawar' &&
      (orderType === 'dine-in' || orderType === 'takeaway')
    );
  };

  const getDrinkPrice = (item: CatalogItem, variant?: 'panas' | 'dingin') => {
    if (isTehTawarSpecial(item)) {
      if (variant === 'dingin') return 3000;
      return 2000;
    }
    return orderType === 'grabfood' && item.grabFoodPrice ? item.grabFoodPrice : item.price;
  };

  const addToCart = (item: CatalogItem, variant?: 'panas' | 'dingin') => {
    if (item.category === 'minuman' && !variant) {
      setSelectedDrink(item);
      return;
    }

    const currentPrice = getDrinkPrice(item, variant);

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

  const subtotal = cart.reduce((sum, item) => sum + item.subtotal, 0);

  // Kalkulasi Diskon Otomatis (Rupiah atau Persen)
  const calculateDiscountAmount = (): number => {
    if (!discountInput || subtotal === 0) return 0;
    if (discountType === 'percent') {
      const pct = Math.min(100, Math.max(0, parseFloat(discountInput) || 0));
      return Math.min(subtotal, Math.round((subtotal * pct) / 100));
    } else {
      const nom = Math.max(0, Number(parseIDR(discountInput)) || 0);
      return Math.min(subtotal, nom);
    }
  };

  const discountAmount = calculateDiscountAmount();
  const total = Math.max(0, subtotal - discountAmount);

  const openCashPayment = () => {
    if (cart.length === 0) return;
    if (!customerName.trim()) {
      setNameError(true);
      customerInputRef.current?.focus();
      return;
    }
    setNameError(false);
    setCashPaidInput(formatIDR(total));
    setShowCashModal(true);
  };

  const openQrisPayment = () => {
    if (cart.length === 0) return;
    if (!customerName.trim()) {
      setNameError(true);
      customerInputRef.current?.focus();
      return;
    }
    setNameError(false);
    setShowQris(true);
  };

  const finalizeTransaction = async (method: 'cash' | 'qris', cashAmount?: number) => {
    if (!customerName.trim()) {
      setNameError(true);
      customerInputRef.current?.focus();
      return;
    }

    setProcessing(true);
    try {
      let orderCount = 1;
      let orderDateSuffix = format(new Date(), 'ddMMyy');
      let txCreatedAt: any = serverTimestamp();
      let targetBackdate: Date | null = null;

      if (isBackdateMode && backdateDate) {
        try {
          const [year, month, day] = backdateDate.split('-').map(Number);
          const [hours, minutes] = (backdateTime || '12:00').split(':').map(Number);
          targetBackdate = new Date(year, month - 1, day, hours || 12, minutes || 0, 0);
          txCreatedAt = Timestamp.fromDate(targetBackdate);
          orderDateSuffix = format(targetBackdate, 'ddMMyy');

          const dayStart = new Date(year, month - 1, day, 0, 0, 0);
          const dayEnd = new Date(year, month - 1, day, 23, 59, 59, 999);
          const dayDocs = await getDocs(query(collection(db, 'transactions'), where('createdAt', '>=', dayStart), where('createdAt', '<=', dayEnd)));
          orderCount = dayDocs.docs.filter(d => d.data().type === 'sale').length + 1;
        } catch (err) {
          console.warn('Fallback sequence for backdate order number', err);
          orderCount = Math.floor(Date.now() % 1000) + 1;
        }
      } else {
        try {
          const todayStart = new Date();
          todayStart.setHours(0, 0, 0, 0);
          // Single field range query does not require composite index
          const todayDocs = await getDocs(query(collection(db, 'transactions'), where('createdAt', '>=', todayStart)));
          orderCount = todayDocs.docs.filter(d => d.data().type === 'sale').length + 1;
        } catch (err) {
          console.warn('Fallback sequence for order number', err);
          orderCount = Math.floor(Date.now() % 1000) + 1;
        }
      }

      const orderNumber = `CLE-${orderCount.toString().padStart(3, '0')}-${orderDateSuffix}`;

      // Clean items to ensure no undefined fields exist
      const cleanItems = cart.map(item => {
        const itemObj: Record<string, any> = {
          name: item.name,
          qty: item.qty,
          price: item.price,
          subtotal: item.subtotal
        };
        if (item.variant) {
          itemObj.variant = item.variant;
        }
        if (item.notes && item.notes.trim()) {
          itemObj.notes = item.notes.trim();
        }
        return itemObj;
      });

      const newTxData: Record<string, any> = {
        type: 'sale',
        billType: 'close_bill',
        subtotal: subtotal,
        totalAmount: total,
        paymentMethod: method,
        items: cleanItems,
        createdAt: txCreatedAt,
        customerName: customerName.trim(),
        orderNumber,
        orderType: orderType || 'dine-in'
      };

      if (isBackdateMode && targetBackdate) {
        newTxData.isBackdate = true;
        newTxData.backdateReason = backdateReason.trim() || 'Transaksi Susulan (Back Date)';
        newTxData.actualCreatedAt = serverTimestamp();
        newTxData.inputBy = currentUser?.name || 'Kasir';
      }

      if (tableNumber.trim()) {
        newTxData.tableNumber = tableNumber.trim();
      }

      if (discountAmount > 0) {
        newTxData.discountAmount = discountAmount;
        newTxData.discountType = discountType;
        if (discountType === 'percent') {
          newTxData.discountValue = parseFloat(discountInput) || 0;
        } else {
          newTxData.discountValue = discountAmount;
        }
        if (discountReason.trim()) {
          newTxData.discountReason = discountReason.trim();
        }
      }

      // Only add cash fields if payment method is cash to avoid undefined values in Firestore
      if (method === 'cash') {
        const finalCashPaid = cashAmount !== undefined ? cashAmount : total;
        const finalChange = Math.max(0, finalCashPaid - total);
        newTxData.cashPaid = finalCashPaid;
        newTxData.changeAmount = finalChange;
      }

      const docRef = await addDoc(collection(db, 'transactions'), newTxData);
      
      const createdTx: Transaction = {
        id: docRef.id,
        ...newTxData,
        createdAt: targetBackdate ? ({ toDate: () => targetBackdate } as any) : ({ toDate: () => new Date() } as any)
      } as Transaction;

      // Close payment modals immediately and display success receipt modal
      setShowQris(false);
      setShowCashModal(false);
      setIsMobileCartOpen(false);
      setCompletedTx(createdTx);
      setShowSuccess(true);

      const typeLabel = orderType === 'grabfood' ? 'Pesanan Online Aplikasi' : orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat';
      const discNote = discountAmount > 0 ? ` [Diskon: Rp. ${formatIDR(discountAmount)}]` : '';

      if (isBackdateMode && targetBackdate) {
        logActivity({
          action: 'BACKDATE_TRANSACTION_CREATE',
          category: 'transaksi',
          description: `Membuat transaksi susulan (Back Date: ${format(targetBackdate, 'dd/MM/yyyy HH:mm')}) ${orderNumber} (${typeLabel}) a.n. ${customerName.trim()} senilai Rp. ${formatIDR(total)}${discNote} [Alasan: ${backdateReason.trim() || '-'}]`,
          details: {
            orderNumber,
            orderType: orderType || 'dine-in',
            customerName: customerName.trim(),
            tableNumber: tableNumber.trim() || '-',
            subtotal,
            discountAmount: discountAmount > 0 ? discountAmount : 0,
            totalAmount: total,
            paymentMethod: method,
            isBackdate: true,
            backdate: format(targetBackdate, 'yyyy-MM-dd HH:mm'),
            backdateReason: backdateReason.trim() || '-',
            itemsCount: cleanItems.length
          }
        });
      } else {
        logActivity({
          action: 'TRANSACTION_CREATE',
          category: 'transaksi',
          description: `Membuat pesanan baru ${orderNumber} (${typeLabel}) a.n. ${customerName.trim()} senilai Rp. ${formatIDR(total)}${discNote} (${method === 'cash' ? 'TUNAI' : 'QRIS'})`,
          details: {
            orderNumber,
            orderType: orderType || 'dine-in',
            customerName: customerName.trim(),
            tableNumber: tableNumber.trim() || '-',
            subtotal,
            discountAmount: discountAmount > 0 ? discountAmount : 0,
            totalAmount: total,
            paymentMethod: method,
            itemsCount: cleanItems.length
          }
        });
      }

      // Reset cart, customer name, and table number for next order
      setCart([]);
      setCustomerName('');
      setTableNumber('');
      setActiveOpenBill(null);
      setNameError(false);
      setShowDiscountInput(false);
      setDiscountInput('');
      setDiscountReason('');
      setIsBackdateMode(false);
      setBackdateReason('');
    } catch (error) {
      console.error('Failed to finalize transaction:', error);
      handleFirestoreError(error, OperationType.WRITE, 'transactions');
    } finally {
      setProcessing(false);
    }
  };

  // ==========================================
  // OPEN BILL HANDLERS (Pesan - Makan - Bayar)
  // ==========================================

  const sanitizeTransactionItems = (itemList: (TransactionItem | OpenBillItem)[]): TransactionItem[] => {
    return (itemList || []).map(item => {
      const cleanItem: TransactionItem = {
        name: item.name,
        qty: Number(item.qty) || 1,
        price: Number(item.price) || 0,
        subtotal: Number(item.subtotal) || ((Number(item.qty) || 1) * (Number(item.price) || 0)),
      };
      if (item.variant) {
        cleanItem.variant = item.variant;
      }
      if (item.notes && item.notes.trim()) {
        cleanItem.notes = item.notes.trim();
      }
      return cleanItem;
    });
  };

  const handleSaveOpenBill = async () => {
    if (cart.length === 0) return;
    if (!customerName.trim()) {
      setNameError(true);
      customerInputRef.current?.focus();
      return;
    }
    setNameError(false);
    setProcessing(true);

    try {
      if (activeOpenBill) {
        // MENAMBAH MENU PADA OPEN BILL YANG SEDANG AKTIF
        const prevItemMap: Record<string, number> = {};
        (activeOpenBill.items || []).forEach(item => {
          prevItemMap[item.name] = (prevItemMap[item.name] || 0) + item.qty;
        });

        // Deteksi item baru untuk dicetak ke dapur
        const newOrAdditionalItems: TransactionItem[] = [];
        cart.forEach(item => {
          const prevQty = prevItemMap[item.name] || 0;
          if (item.qty > prevQty) {
            const addQty = item.qty - prevQty;
            const addItem: TransactionItem = {
              name: item.name,
              qty: addQty,
              price: item.price,
              subtotal: addQty * item.price,
            };
            if (item.variant) addItem.variant = item.variant;
            if (item.notes && item.notes.trim()) addItem.notes = item.notes.trim();
            newOrAdditionalItems.push(addItem);
          }
        });

        const updatedItems = sanitizeTransactionItems(cart);

        const updatedData: Record<string, any> = {
          customerName: customerName.trim(),
          orderType: orderType || 'dine-in',
          items: updatedItems,
          subtotal,
          totalAmount: total,
          updatedAt: serverTimestamp(),
        };

        if (tableNumber.trim()) {
          updatedData.tableNumber = tableNumber.trim();
        } else {
          updatedData.tableNumber = '';
        }

        if (discountAmount > 0) {
          updatedData.discountAmount = discountAmount;
          updatedData.discountType = discountType;
          updatedData.discountValue = discountType === 'percent' ? (parseFloat(discountInput) || 0) : discountAmount;
          if (discountReason.trim()) {
            updatedData.discountReason = discountReason.trim();
          }
        } else {
          updatedData.discountAmount = 0;
        }

        await updateDoc(doc(db, 'open_bills', activeOpenBill.id), updatedData);

        // Cetak struk dapur khusus menu tambahan
        if (newOrAdditionalItems.length > 0) {
          try {
            await printKitchenReceipt({
              orderNumber: activeOpenBill.orderNumber,
              orderType: orderType || 'dine-in',
              customerName: customerName.trim(),
              tableNumber: tableNumber.trim() || activeOpenBill.tableNumber,
              items: newOrAdditionalItems,
              notes: `Tambahan Menu: ${activeOpenBill.orderNumber}`,
            }, '--- DAPUR (TAMBAHAN MENU) ---');
          } catch (printErr) {
            console.warn('Gagal cetak tiket dapur tambahan:', printErr);
          }
        }

        logActivity({
          action: 'OPEN_BILL_UPDATE',
          category: 'transaksi',
          description: `Menambah menu pada Open Bill ${activeOpenBill.orderNumber} a.n. ${customerName.trim()} (${newOrAdditionalItems.length} menu tambahan)`,
          details: {
            orderNumber: activeOpenBill.orderNumber,
            customerName: customerName.trim(),
            tableNumber: tableNumber.trim() || activeOpenBill.tableNumber || '-',
            totalAmount: total,
            addedCount: newOrAdditionalItems.length,
          }
        });

        setOpenBillNotice({
          type: 'success',
          message: `Tambahan menu untuk ${customerName.trim()} (${activeOpenBill.orderNumber}) berhasil disimpan & struk dapur dikirim!`
        });
      } else {
        // MEMBUKA OPEN BILL BARU
        let orderCount = 1;
        let billCreatedAt: any = serverTimestamp();
        let orderDateSuffix = format(new Date(), 'ddMMyy');
        let targetBackdate: Date | null = null;

        if (isBackdateMode && backdateDate) {
          try {
            const [year, month, day] = backdateDate.split('-').map(Number);
            const [hours, minutes] = (backdateTime || '12:00').split(':').map(Number);
            targetBackdate = new Date(year, month - 1, day, hours || 12, minutes || 0, 0);
            billCreatedAt = Timestamp.fromDate(targetBackdate);
            orderDateSuffix = format(targetBackdate, 'ddMMyy');
          } catch {
            // fallback
          }
        }

        try {
          const todayStart = new Date();
          todayStart.setHours(0, 0, 0, 0);
          const todayDocs = await getDocs(query(collection(db, 'transactions'), where('createdAt', '>=', todayStart)));
          orderCount = todayDocs.docs.length + openBills.length + 1;
        } catch {
          orderCount = openBills.length + 1;
        }

        const orderNumber = `CLE-${orderCount.toString().padStart(3, '0')}-${orderDateSuffix}`;
        const cleanItems = sanitizeTransactionItems(cart);

        const newBillData: Record<string, any> = {
          orderNumber,
          orderType: orderType || 'dine-in',
          customerName: customerName.trim(),
          items: cleanItems,
          subtotal,
          totalAmount: total,
          status: 'open',
          createdAt: billCreatedAt,
          openedBy: currentUser?.name || 'Kasir',
        };

        if (isBackdateMode && targetBackdate) {
          newBillData.isBackdate = true;
          newBillData.backdateReason = backdateReason.trim() || 'Open Bill Susulan (Back Date)';
          newBillData.actualCreatedAt = serverTimestamp();
        }

        if (tableNumber.trim()) {
          newBillData.tableNumber = tableNumber.trim();
        }

        if (discountAmount > 0) {
          newBillData.discountAmount = discountAmount;
          newBillData.discountType = discountType;
          newBillData.discountValue = discountType === 'percent' ? (parseFloat(discountInput) || 0) : discountAmount;
          if (discountReason.trim()) {
            newBillData.discountReason = discountReason.trim();
          }
        }

        await addDoc(collection(db, 'open_bills'), newBillData);

        // Cetak struk dapur agar langsung diproses koki
        try {
          await printKitchenReceipt({
            orderNumber,
            orderType: orderType || 'dine-in',
            customerName: customerName.trim(),
            tableNumber: tableNumber.trim() || undefined,
            items: cleanItems,
            notes: 'Open Bill (Pesan-Makan-Bayar)',
          }, '--- STRUK DAPUR ---');
        } catch (printErr) {
          console.warn('Gagal cetak tiket dapur open bill:', printErr);
        }

        logActivity({
          action: 'OPEN_BILL_CREATE',
          category: 'transaksi',
          description: `Membuka Open Bill ${orderNumber} a.n. ${customerName.trim()} (${tableNumber.trim() ? `Meja ${tableNumber.trim()}` : 'Tanpa Meja'}) senilai Rp. ${formatIDR(total)}`,
          details: {
            orderNumber,
            customerName: customerName.trim(),
            tableNumber: tableNumber.trim() || '-',
            totalAmount: total,
            itemsCount: cleanItems.length,
          }
        });

        setOpenBillNotice({
          type: 'success',
          message: `Open Bill ${orderNumber} a.n. ${customerName.trim()}${tableNumber.trim() ? ` (${tableNumber.trim()})` : ''} berhasil dibuka & struk dapur dicetak!`
        });
      }

      // Reset form & keranjang
      setCart([]);
      setCustomerName('');
      setTableNumber('');
      setActiveOpenBill(null);
      setNameError(false);
      setShowDiscountInput(false);
      setDiscountInput('');
      setDiscountReason('');
      setIsMobileCartOpen(false);
      setTimeout(() => setOpenBillNotice(null), 5000);
    } catch (err: any) {
      console.error('Failed to save open bill:', err);
      setOpenBillNotice({
        type: 'error',
        message: 'Gagal menyimpan Open Bill: ' + (err.message || 'Error')
      });
      handleFirestoreError(err, OperationType.WRITE, 'open_bills');
    } finally {
      setProcessing(false);
    }
  };

  const handleEditOpenBill = (bill: OpenBill) => {
    setActiveOpenBill(bill);
    setCustomerName(bill.customerName);
    setTableNumber(bill.tableNumber || '');
    setOrderType(bill.orderType);
    setCart((bill.items || []).map(i => ({
      name: i.name,
      qty: i.qty,
      price: i.price,
      subtotal: i.subtotal,
      variant: i.variant,
      notes: i.notes,
    })));
    if (bill.discountAmount && bill.discountAmount > 0) {
      setDiscountType(bill.discountType || 'nominal');
      setDiscountInput(bill.discountType === 'percent' ? String(bill.discountValue || '') : formatIDR(bill.discountAmount));
      setDiscountReason(bill.discountReason || '');
    } else {
      setDiscountInput('');
      setDiscountReason('');
    }
    setShowOpenBillsModal(false);
  };

  const startSettlingBill = (bill: OpenBill) => {
    setSettlingBill(bill);
    setSettlingDiscountType(bill.discountType || 'nominal');
    setSettlingDiscountInput(bill.discountType === 'percent' ? String(bill.discountValue || '') : (bill.discountAmount ? formatIDR(bill.discountAmount) : ''));
    setSettlingDiscountReason(bill.discountReason || '');
    setShowSettlingDiscountInput(!!(bill.discountAmount && bill.discountAmount > 0));
    setSettlingPaymentMethod(null);
    setSettlingCashPaidInput('');
    setShowOpenBillsModal(false);
  };

  const settlingSubtotal = settlingBill ? settlingBill.subtotal : 0;
  const calculateSettlingDiscount = (): number => {
    if (!settlingDiscountInput || settlingSubtotal === 0) return 0;
    if (settlingDiscountType === 'percent') {
      const pct = Math.min(100, Math.max(0, parseFloat(settlingDiscountInput) || 0));
      return Math.min(settlingSubtotal, Math.round((settlingSubtotal * pct) / 100));
    } else {
      const nom = Math.max(0, Number(parseIDR(settlingDiscountInput)) || 0);
      return Math.min(settlingSubtotal, nom);
    }
  };
  const settlingDiscountAmount = calculateSettlingDiscount();
  const settlingTotal = Math.max(0, settlingSubtotal - settlingDiscountAmount);

  const finalizeSettlingBill = async (method: 'cash' | 'qris', cashAmount?: number) => {
    if (!settlingBill) return;
    setProcessing(true);

    try {
      const cleanItems = sanitizeTransactionItems(settlingBill.items || []);

      const newTxData: Record<string, any> = {
        type: 'sale',
        billType: 'open_bill',
        subtotal: settlingSubtotal,
        totalAmount: settlingTotal,
        paymentMethod: method,
        items: cleanItems,
        createdAt: serverTimestamp(),
        customerName: settlingBill.customerName,
        orderNumber: settlingBill.orderNumber,
        orderType: settlingBill.orderType || 'dine-in',
      };

      if (settlingBill.tableNumber) {
        newTxData.tableNumber = settlingBill.tableNumber;
      }

      if (settlingDiscountAmount > 0) {
        newTxData.discountAmount = settlingDiscountAmount;
        newTxData.discountType = settlingDiscountType;
        newTxData.discountValue = settlingDiscountType === 'percent' ? (parseFloat(settlingDiscountInput) || 0) : settlingDiscountAmount;
        if (settlingDiscountReason.trim()) {
          newTxData.discountReason = settlingDiscountReason.trim();
        }
      }

      if (method === 'cash') {
        const finalCashPaid = cashAmount !== undefined ? cashAmount : settlingTotal;
        const finalChange = Math.max(0, finalCashPaid - settlingTotal);
        newTxData.cashPaid = finalCashPaid;
        newTxData.changeAmount = finalChange;
      }

      // 1. Simpan ke transaksi penjualan resmi (omset diakui sekarang setelah lunas)
      const docRef = await addDoc(collection(db, 'transactions'), newTxData);

      // 2. Hapus dari koleksi open_bills
      await deleteDoc(doc(db, 'open_bills', settlingBill.id));

      const createdTx: Transaction = {
        id: docRef.id,
        ...newTxData,
        createdAt: { toDate: () => new Date() } as any,
      } as Transaction;

      // 3. Tampilkan struk lunas & tutup modal settlement
      setSettlingBill(null);
      setSettlingPaymentMethod(null);
      setSettlingCashPaidInput('');
      setShowSettlingDiscountInput(false);
      setSettlingDiscountInput('');
      setSettlingDiscountReason('');
      setCompletedTx(createdTx);
      setShowSuccess(true);

      const typeLabel = settlingBill.orderType === 'grabfood' ? 'Pesanan Online Aplikasi' : settlingBill.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat';
      const discNote = settlingDiscountAmount > 0 ? ` [Diskon: Rp. ${formatIDR(settlingDiscountAmount)}]` : '';
      logActivity({
        action: 'OPEN_BILL_PAY',
        category: 'transaksi',
        description: `Menyelesaikan pembayaran Open Bill ${settlingBill.orderNumber} a.n. ${settlingBill.customerName} senilai Rp. ${formatIDR(settlingTotal)}${discNote} (${method === 'cash' ? 'TUNAI' : 'QRIS'})`,
        details: {
          orderNumber: settlingBill.orderNumber,
          customerName: settlingBill.customerName,
          tableNumber: settlingBill.tableNumber || '-',
          totalAmount: settlingTotal,
          paymentMethod: method,
          itemsCount: cleanItems.length,
        }
      });
    } catch (err: any) {
      console.error('Failed to finalize settling open bill:', err);
      handleFirestoreError(err, OperationType.WRITE, 'transactions');
    } finally {
      setProcessing(false);
    }
  };

  const handlePrintTemporaryBill = async (bill: OpenBill) => {
    try {
      await printTemporaryBill({
        orderNumber: bill.orderNumber,
        orderType: bill.orderType,
        customerName: bill.customerName,
        tableNumber: bill.tableNumber,
        items: bill.items,
        subtotal: bill.subtotal,
        discountAmount: bill.discountAmount,
        discountType: bill.discountType,
        discountValue: bill.discountValue,
        discountReason: bill.discountReason,
        totalAmount: bill.totalAmount,
      });
      setOpenBillNotice({
        type: 'info',
        message: `Slip tagihan sementara ${bill.orderNumber} (${bill.tableNumber ? `${bill.tableNumber} - ` : ''}${bill.customerName}) berhasil dicetak!`
      });
      setTimeout(() => setOpenBillNotice(null), 4000);
    } catch (err: any) {
      console.warn('Gagal cetak slip tagihan:', err);
    }
  };

  const handlePrintKitchenBill = async (bill: OpenBill) => {
    try {
      await printKitchenReceipt({
        orderNumber: bill.orderNumber,
        orderType: bill.orderType,
        customerName: bill.customerName,
        tableNumber: bill.tableNumber,
        items: bill.items,
        notes: 'Tiket Pesanan Kasir / Dapur (Open Bill)',
      }, '--- TIKET DAPUR / PESANAN ---');
      setOpenBillNotice({
        type: 'info',
        message: `Tiket pesanan dapur ${bill.orderNumber} (${bill.tableNumber ? `${bill.tableNumber} - ` : ''}${bill.customerName}) berhasil dicetak!`
      });
      setTimeout(() => setOpenBillNotice(null), 4000);
    } catch (err: any) {
      console.warn('Gagal cetak tiket dapur:', err);
    }
  };

  const handleCancelOpenBill = async () => {
    if (!billToCancel) return;
    setProcessing(true);
    try {
      await deleteDoc(doc(db, 'open_bills', billToCancel.id));
      logActivity({
        action: 'OPEN_BILL_CANCEL',
        category: 'transaksi',
        description: `Membatalkan Open Bill ${billToCancel.orderNumber} a.n. ${billToCancel.customerName}`,
        details: {
          orderNumber: billToCancel.orderNumber,
          customerName: billToCancel.customerName,
          tableNumber: billToCancel.tableNumber || '-',
          totalAmount: billToCancel.totalAmount,
        }
      });
      setOpenBillNotice({
        type: 'info',
        message: `Open Bill ${billToCancel.orderNumber} telah dibatalkan.`
      });
      setBillToCancel(null);
      setTimeout(() => setOpenBillNotice(null), 4000);
    } catch (err: any) {
      console.error('Failed to cancel bill:', err);
      setOpenBillNotice({
        type: 'error',
        message: 'Gagal membatalkan bill: ' + (err.message || 'Error')
      });
    } finally {
      setProcessing(false);
    }
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const matchesSearch = (item: CatalogItem) => {
    if (!normalizedSearch) return true;
    const nameMatch = (item.name || '').toLowerCase().includes(normalizedSearch);
    const catMatch = (item.category || '').toLowerCase().includes(normalizedSearch);
    const subMatch = (item.subCategory || '').toLowerCase().includes(normalizedSearch);
    return nameMatch || catMatch || subMatch;
  };

  const matchingItems = items.filter(matchesSearch);

  const renderDiscountSection = () => (
    <div className="space-y-1.5 mb-2.5">
      <div className="flex justify-between items-center text-xs text-slate-500">
        <span>Subtotal Menu</span>
        <span className="font-semibold text-slate-700">Rp. {formatIDR(subtotal)}</span>
      </div>

      {/* Baris Diskon Aktif atau Tombol Tambah Diskon */}
      {discountAmount > 0 ? (
        <div className="flex justify-between items-center text-xs bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-1.5 rounded-xl font-medium">
          <div className="flex items-center gap-1.5 truncate">
            <Tag className="w-3.5 h-3.5 shrink-0 text-rose-600" />
            <span className="truncate">
              Diskon{discountType === 'percent' ? ` (${discountInput}%)` : ''}
              {discountReason ? `: ${discountReason}` : ''}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="font-bold">-Rp. {formatIDR(discountAmount)}</span>
            <button
              type="button"
              onClick={() => setShowDiscountInput(!showDiscountInput)}
              className="text-[11px] underline hover:text-rose-900 ml-1 cursor-pointer"
            >
              Ubah
            </button>
            <button
              type="button"
              onClick={() => {
                setDiscountInput('');
                setDiscountReason('');
                setShowDiscountInput(false);
              }}
              className="p-0.5 rounded text-rose-500 hover:text-rose-800 hover:bg-rose-100 cursor-pointer"
              title="Hapus Diskon"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex justify-between items-center">
          <button
            type="button"
            onClick={() => setShowDiscountInput(!showDiscountInput)}
            disabled={cart.length === 0}
            className="text-xs text-emerald-700 hover:text-emerald-800 font-bold flex items-center gap-1 py-1 px-1.5 rounded-lg hover:bg-emerald-50 transition-colors disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer"
          >
            <Percent className="w-3.5 h-3.5" />
            <span>+ Tambah Diskon</span>
          </button>
          <span className="text-xs text-slate-400">Rp. 0</span>
        </div>
      )}

      {/* Panel Form Diskon */}
      {showDiscountInput && (
        <div className="p-2.5 sm:p-3 bg-white border border-amber-300 rounded-xl shadow-xs space-y-2 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1">
              <Tag className="w-3.5 h-3.5 text-amber-500" />
              Atur Diskon Pembayaran
            </span>
            <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
              <button
                type="button"
                onClick={() => {
                  setDiscountType('nominal');
                  setDiscountInput('');
                }}
                className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${discountType === 'nominal' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}
              >
                Rupiah (Rp)
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiscountType('percent');
                  setDiscountInput('');
                }}
                className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${discountType === 'percent' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}
              >
                Persen (%)
              </button>
            </div>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                {discountType === 'nominal' ? 'Rp' : '%'}
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={discountInput}
                onChange={(e) => {
                  if (discountType === 'percent') {
                    const cleaned = e.target.value.replace(/[^0-9.]/g, '');
                    setDiscountInput(cleaned);
                  } else {
                    setDiscountInput(formatIDR(e.target.value));
                  }
                }}
                placeholder={discountType === 'nominal' ? 'Contoh: 5.000' : 'Contoh: 10'}
                className="w-full pl-8 pr-2.5 py-1.5 text-xs sm:text-sm font-bold border border-slate-300 rounded-lg outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                autoFocus
              />
            </div>

            <button
              type="button"
              onClick={() => setShowDiscountInput(false)}
              className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Terapkan
            </button>
          </div>

          {/* Quick presets */}
          <div className="flex items-center gap-1 overflow-x-auto pt-0.5 scrollbar-none">
            {discountType === 'percent' ? (
              [5, 10, 15, 20, 50].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setDiscountInput(String(pct))}
                  className="px-2 py-0.5 bg-slate-100 hover:bg-amber-50 hover:text-amber-800 border border-slate-200 rounded text-[11px] font-semibold text-slate-600 transition-colors cursor-pointer"
                >
                  {pct}%
                </button>
              ))
            ) : (
              [2000, 5000, 10000, 15000, 20000].map((nom) => (
                <button
                  key={nom}
                  type="button"
                  onClick={() => setDiscountInput(formatIDR(nom))}
                  className="px-1.5 py-0.5 bg-slate-100 hover:bg-amber-50 hover:text-amber-800 border border-slate-200 rounded text-[11px] font-semibold text-slate-600 transition-colors cursor-pointer"
                >
                  {formatIDR(nom)}
                </button>
              ))
            )}
          </div>

          {/* Alasan Diskon (Opsional) */}
          <div>
            <input
              type="text"
              value={discountReason}
              onChange={(e) => setDiscountReason(e.target.value)}
              placeholder="Alasan / catatan diskon (opsional, cth: Promo, Teman, Member)"
              className="w-full px-2.5 py-1 text-[11px] border border-slate-200 rounded-lg outline-none focus:border-amber-500 text-slate-700 bg-slate-50 focus:bg-white transition-colors"
            />
          </div>
        </div>
      )}
    </div>
  );

  const renderBackdatePanel = () => {
    return (
      <div className="mb-2">
        {!isBackdateMode ? (
          <button
            type="button"
            onClick={() => {
              setIsBackdateMode(true);
              if (!backdateDate) setBackdateDate(format(new Date(), 'yyyy-MM-dd'));
              if (!backdateTime) setBackdateTime(format(new Date(), 'HH:mm'));
            }}
            className="w-full py-2 px-3 rounded-xl border border-dashed border-violet-300 bg-violet-50/60 hover:bg-violet-100 text-violet-800 text-xs font-bold transition-all flex items-center justify-between group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-violet-600" />
              <span>Input Pesanan Back Date?</span>
            </div>
            <span className="text-[10px] bg-violet-200 text-violet-800 px-2 py-0.5 rounded-md font-extrabold group-hover:bg-violet-300 transition-colors">
              + Aktifkan
            </span>
          </button>
        ) : (
          <div className="p-3 rounded-2xl bg-violet-50/90 border-2 border-violet-400 space-y-2.5 animate-in fade-in zoom-in-95 duration-150 shadow-sm">
            <div className="flex items-center justify-between pb-1.5 border-b border-violet-200">
              <div className="flex items-center gap-1.5 text-xs font-black text-violet-900">
                <CalendarClock className="w-4 h-4 text-violet-600" />
                <span>Mode Back Date Aktif</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsBackdateMode(false);
                  setBackdateReason('');
                }}
                className="text-[10px] text-rose-600 hover:text-rose-800 font-bold bg-white px-2 py-0.5 rounded-lg border border-rose-200 hover:bg-rose-50 transition-colors cursor-pointer"
              >
                Matikan
              </button>
            </div>

            {/* Quick Presets: Hari Ini, Kemarin, 2 Hari Lalu */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setBackdateDate(format(subDays(new Date(), 1), 'yyyy-MM-dd'))}
                className={`flex-1 py-1 px-1.5 text-[10px] font-bold rounded-lg border transition-colors cursor-pointer ${
                  backdateDate === format(subDays(new Date(), 1), 'yyyy-MM-dd')
                    ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                    : 'bg-white border-violet-200 text-violet-800 hover:bg-violet-100'
                }`}
              >
                Kemarin
              </button>
              <button
                type="button"
                onClick={() => setBackdateDate(format(subDays(new Date(), 2), 'yyyy-MM-dd'))}
                className={`flex-1 py-1 px-1.5 text-[10px] font-bold rounded-lg border transition-colors cursor-pointer ${
                  backdateDate === format(subDays(new Date(), 2), 'yyyy-MM-dd')
                    ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                    : 'bg-white border-violet-200 text-violet-800 hover:bg-violet-100'
                }`}
              >
                2 Hari Lalu
              </button>
              <button
                type="button"
                onClick={() => setBackdateDate(format(new Date(), 'yyyy-MM-dd'))}
                className={`flex-1 py-1 px-1.5 text-[10px] font-bold rounded-lg border transition-colors cursor-pointer ${
                  backdateDate === format(new Date(), 'yyyy-MM-dd')
                    ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                    : 'bg-white border-violet-200 text-violet-800 hover:bg-violet-100'
                }`}
              >
                Hari Ini
              </button>
            </div>

            {/* Date & Time Picker */}
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="text-[10px] font-bold text-violet-900 block mb-0.5">
                  Tanggal Lampau:
                </label>
                <input
                  type="date"
                  value={backdateDate}
                  max={format(new Date(), 'yyyy-MM-dd')}
                  onChange={(e) => setBackdateDate(e.target.value)}
                  className="w-full px-2 py-1 text-xs rounded-lg border border-violet-300 bg-white text-slate-800 font-semibold focus:ring-1 focus:ring-violet-500 outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-violet-900 block mb-0.5">
                  Jam Pesanan:
                </label>
                <input
                  type="time"
                  value={backdateTime}
                  onChange={(e) => setBackdateTime(e.target.value)}
                  className="w-full px-2 py-1 text-xs rounded-lg border border-violet-300 bg-white text-slate-800 font-semibold focus:ring-1 focus:ring-violet-500 outline-none"
                />
              </div>
            </div>

            {/* Input Alasan Back Date */}
            <div>
              <input
                type="text"
                value={backdateReason}
                onChange={(e) => setBackdateReason(e.target.value)}
                placeholder="Alasan (cth: Nota manual kertas, mati lampu)..."
                className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-violet-300 bg-white text-slate-800 focus:ring-1 focus:ring-violet-500 outline-none placeholder:text-slate-400"
              />
            </div>

            <div className="text-[10px] text-violet-800 bg-violet-100/70 p-2 rounded-xl leading-tight flex items-start gap-1.5">
              <span className="shrink-0 text-violet-600 font-bold">ℹ️</span>
              <span>
                Pesanan akan tercatat di laporan tanggal <strong>{backdateDate || 'pilihan'} {backdateTime || ''}</strong>.
              </span>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (!orderType && !showSuccess) {
    return (
      <div className="flex-1 h-full bg-gradient-to-br from-slate-50 via-amber-50/20 to-slate-100 flex items-center justify-center p-4 overflow-y-auto">
        <div className="max-w-xl w-full bg-white rounded-3xl p-6 sm:p-8 md:p-10 shadow-xl border border-slate-200/80 text-center animate-in fade-in zoom-in-95 duration-200">
          {/* Banner Akses Cepat Tagihan Berjalan (Open Bill) */}
          {openBills.length > 0 && (
            <div className="mb-6 p-4 rounded-2xl bg-amber-500 text-white flex items-center justify-between shadow-lg text-left gap-3 animate-in fade-in slide-in-from-top-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center font-bold shrink-0">
                  <Receipt className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-sm sm:text-base leading-tight truncate">
                    {openBills.length} Tagihan Berjalan (Open Bill) Aktif
                  </div>
                  <div className="text-xs text-amber-100 truncate">
                    Cek pesanan meja, cetak slip kasir/dapur, atau lunasi
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOrderType('dine-in');
                  setShowOpenBillsModal(true);
                }}
                className="px-3.5 py-2 bg-white hover:bg-amber-50 text-amber-800 font-extrabold rounded-xl text-xs sm:text-sm shadow-sm transition-all shrink-0 cursor-pointer active:scale-95"
              >
                Buka Tagihan ({openBills.length})
              </button>
            </div>
          )}

          <div className="w-16 h-16 sm:w-20 sm:h-20 bg-amber-500/10 text-amber-600 rounded-3xl flex items-center justify-center mx-auto mb-4 sm:mb-5 shadow-inner">
            <Utensils className="w-8 h-8 sm:w-10 sm:h-10 text-amber-600" />
          </div>
          <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 mb-2">
            Pilih Tipe Pesanan
          </h2>
          <p className="text-slate-500 text-xs sm:text-sm md:text-base mb-6 sm:mb-8 max-w-md mx-auto">
            Silakan tentukan jenis pesanan terlebih dahulu sebelum melanjutkan memilih menu kasir:
          </p>

          <div className="grid grid-cols-1 gap-3.5 sm:gap-4 text-left">
            <button
              onClick={() => setOrderType('dine-in')}
              className="group p-4 sm:p-5 rounded-2xl border-2 border-slate-200 hover:border-slate-900 bg-white hover:bg-slate-50 transition-all shadow-sm hover:shadow-md flex items-center justify-between cursor-pointer active:scale-[0.99]"
            >
              <div className="flex items-center gap-3.5 sm:gap-4">
                <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center group-hover:bg-slate-900 group-hover:text-white transition-colors shrink-0">
                  <Utensils className="w-6 h-6" />
                </div>
                <div>
                  <div className="font-bold text-slate-900 text-sm sm:text-base">Makan di Tempat</div>
                  <div className="text-xs text-slate-500">Pesanan dinikmati di meja kafe (Dine-in)</div>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-slate-900 group-hover:translate-x-1 transition-all shrink-0" />
            </button>

            <button
              onClick={() => setOrderType('takeaway')}
              className="group p-4 sm:p-5 rounded-2xl border-2 border-slate-200 hover:border-amber-600 bg-white hover:bg-amber-50/30 transition-all shadow-sm hover:shadow-md flex items-center justify-between cursor-pointer active:scale-[0.99]"
            >
              <div className="flex items-center gap-3.5 sm:gap-4">
                <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center group-hover:bg-amber-600 group-hover:text-white transition-colors shrink-0">
                  <ShoppingBag className="w-6 h-6" />
                </div>
                <div>
                  <div className="font-bold text-slate-900 text-sm sm:text-base">Dibungkus</div>
                  <div className="text-xs text-slate-500">Pesanan dibawa pulang / Takeaway</div>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-amber-600 group-hover:translate-x-1 transition-all shrink-0" />
            </button>

            <button
              onClick={() => setOrderType('grabfood')}
              className="group p-4 sm:p-5 rounded-2xl border-2 border-emerald-200 hover:border-emerald-600 bg-emerald-50/30 hover:bg-emerald-50 transition-all shadow-sm hover:shadow-md flex items-center justify-between cursor-pointer active:scale-[0.99]"
            >
              <div className="flex items-center gap-3.5 sm:gap-4">
                <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors shrink-0">
                  <Smartphone className="w-6 h-6" />
                </div>
                <div>
                  <div className="font-bold text-slate-900 text-sm sm:text-base">
                    Pesanan Online Aplikasi
                  </div>
                  <div className="text-xs text-emerald-700 font-medium">
                    (grab, gojek, atau shopee)
                  </div>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-emerald-600 group-hover:translate-x-1 transition-all shrink-0" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col md:flex-row h-full min-h-0 w-full max-w-full overflow-x-hidden bg-slate-50">
      {/* Left side - Menu */}
      <div className="flex-1 p-3 sm:p-4 md:p-5 lg:p-6 overflow-y-auto pb-28 md:pb-6 min-h-0 min-w-0 max-w-full">
        <div className="flex flex-col gap-2.5 sm:gap-3 mb-3 sm:mb-4 md:mb-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-slate-900 leading-tight">Menu Pesanan</h1>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate max-w-[280px] sm:max-w-md">
                Tipe: <strong className="text-slate-800">{orderType === 'grabfood' ? 'Pesanan Online Aplikasi (Grab/Gojek/Shopee)' : orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}</strong>
              </p>
            </div>
            
            {/* Quick Action Buttons (Open Bill, Printer & Open Cash Drawer) */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Tombol Tagihan Berjalan (Open Bill) */}
              <button
                type="button"
                onClick={() => setShowOpenBillsModal(true)}
                className={`px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all shrink-0 cursor-pointer ${
                  openBills.length > 0
                    ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600 shadow-sm animate-pulse'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 shadow-xs'
                }`}
                title="Daftar Tagihan Berjalan (Open Bill: Pesan Dulu - Bayar Nanti)"
              >
                <Receipt className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="hidden xs:inline sm:inline">Open Bill</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  openBills.length > 0 ? 'bg-white text-amber-700' : 'bg-slate-200 text-slate-700'
                }`}>
                  {openBills.length}
                </span>
              </button>

              {/* Tombol Status & Pengaturan Printer */}
              <button
                type="button"
                onClick={() => setShowPrinterModal(true)}
                className={`px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all shrink-0 cursor-pointer ${
                  printerStatus.isConnected
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100 shadow-xs'
                    : printerStatus.isPaired
                    ? 'bg-blue-50 text-blue-900 border-blue-300 hover:bg-blue-100 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 shadow-xs'
                }`}
                title="Pengaturan & Status Printer Bluetooth Auto-Print"
              >
                <div className="relative">
                  <Printer className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${printerStatus.isConnected ? 'text-emerald-600' : printerStatus.isPaired ? 'text-blue-600' : 'text-slate-500'}`} />
                  {printerStatus.isConnected && (
                    <span className="absolute -top-1 -right-1 w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                  )}
                </div>
                <span className="truncate max-w-[90px] sm:max-w-[130px]">
                  {printerStatus.isConnected
                    ? printerStatus.deviceName || 'Printer Aktif'
                    : printerStatus.isPaired
                    ? printerStatus.deviceName || 'Printer Siap'
                    : 'Pair Printer'}
                </span>
              </button>

              {/* Tombol Open Cash Drawer */}
              <button
                type="button"
                onClick={handleOpenCashDrawer}
                disabled={openingDrawer}
                className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 active:scale-95 text-white shadow-xs flex items-center gap-1.5 transition-all shrink-0 cursor-pointer disabled:opacity-50"
                title="Buka Laci Kasir (Cash Drawer)"
              >
                <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>{openingDrawer ? 'Buka...' : 'Open Cash Drawer'}</span>
              </button>
            </div>
          </div>

          {/* Order Type Toggle Tabs */}
          <div className="flex bg-white rounded-xl shadow-xs border border-slate-200 p-1 overflow-x-auto max-w-full shrink-0">
            <button
              type="button"
              onClick={() => handleOrderTypeChange('dine-in')}
              className={`flex-1 min-w-fit px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-bold transition-all whitespace-nowrap text-center ${
                orderType === 'dine-in' 
                  ? 'bg-slate-900 text-white shadow-xs' 
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Makan di Tempat
            </button>
            <button
              type="button"
              onClick={() => handleOrderTypeChange('takeaway')}
              className={`flex-1 min-w-fit px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-bold transition-all whitespace-nowrap text-center ${
                orderType === 'takeaway' 
                  ? 'bg-slate-900 text-white shadow-xs' 
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Dibungkus
            </button>
            <button
              type="button"
              onClick={() => handleOrderTypeChange('grabfood')}
              className={`flex-1 min-w-fit px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-bold transition-all whitespace-nowrap text-center ${
                orderType === 'grabfood' 
                  ? 'bg-emerald-700 text-white shadow-xs' 
                  : 'text-emerald-700 hover:bg-emerald-50'
              }`}
            >
              Online (Grab/Gojek/Shopee)
            </button>
          </div>
        </div>
        
        {/* Search Bar for Menu */}
        <div className="mb-3">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama menu (contoh: nasi goreng, teh, baso, ayam)..."
              className="w-full pl-10 pr-9 py-2 sm:py-2.5 bg-white border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 rounded-xl text-xs sm:text-sm font-medium text-slate-800 placeholder-slate-400 outline-none shadow-xs transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Hapus pencarian"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          {searchQuery.trim() && (
            <div className="flex items-center justify-between mt-1.5 px-1 text-xs">
              <span className="text-slate-500">
                Menemukan <strong className="text-slate-900">{matchingItems.length}</strong> menu untuk &quot;<span className="text-amber-700 font-semibold">{searchQuery}</span>&quot;
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-amber-600 hover:text-amber-800 font-bold underline cursor-pointer"
              >
                Reset
              </button>
            </div>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-3 md:mb-5 scrollbar-none">
          <button
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
              selectedCategory === 'ALL'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            Semua ({matchingItems.length})
          </button>
          {FOOD_SUBCATEGORIES.map(sub => {
            const count = matchingItems.filter(i => (i.category === 'makanan' || !i.category) && (i.subCategory === sub || getFoodSubCategory(i.name) === sub)).length;
            if (count === 0) return null;
            const config = FOOD_CATEGORY_CONFIG[sub];
            return (
              <button
                key={sub}
                onClick={() => setSelectedCategory(sub)}
                className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  selectedCategory === sub
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {config ? config.label : sub} ({count})
              </button>
            );
          })}
          {matchingItems.filter(i => i.category === 'minuman').length > 0 && (
            <button
              onClick={() => setSelectedCategory('MINUMAN')}
              className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
                selectedCategory === 'MINUMAN'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              Minuman ({matchingItems.filter(i => i.category === 'minuman').length})
            </button>
          )}
        </div>
        
        {loading ? (
          <div className="text-slate-400 animate-pulse text-sm">Memuat menu...</div>
        ) : items.length === 0 ? (
          <div className="text-slate-500 bg-white p-6 sm:p-8 rounded-2xl text-center shadow-sm border border-slate-200 text-sm">
            Belum ada menu. Silakan tambahkan menu di halaman Katalog terlebih dahulu.
          </div>
        ) : searchQuery.trim() && matchingItems.length === 0 ? (
          <div className="bg-white p-8 rounded-2xl text-center shadow-xs border border-slate-200">
            <Search className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <h3 className="text-base font-bold text-slate-800">Menu Tidak Ditemukan</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Tidak ada menu yang sesuai dengan kata kunci &quot;<span className="font-semibold text-slate-700">{searchQuery}</span>&quot;. Coba kata kunci lainnya.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-3.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
            >
              Reset Pencarian
            </button>
          </div>
        ) : (
          <div className="space-y-6 md:space-y-8">
            {/* Food Subcategories */}
            {FOOD_SUBCATEGORIES.map(sub => {
              if (selectedCategory !== 'ALL' && selectedCategory !== sub) return null;
              const catItems = matchingItems.filter(
                i => (i.category === 'makanan' || !i.category) && (i.subCategory === sub || getFoodSubCategory(i.name) === sub)
              );
              if (catItems.length === 0) return null;
              const config = FOOD_CATEGORY_CONFIG[sub] || { label: sub, dot: 'bg-slate-500', hover: 'hover:border-slate-500', countBadge: 'bg-slate-100 text-slate-700' };

              return (
                <div key={sub}>
                  <h2 className="text-base sm:text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full ${config.dot}`}></span>
                    {config.label}
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-600">
                      {catItems.length}
                    </span>
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3 md:gap-3.5">
                    {catItems.map(item => (
                      <button
                        key={item.id}
                        onClick={() => addToCart(item)}
                        className={`bg-white p-2.5 sm:p-3 rounded-xl sm:rounded-2xl shadow-xs border border-slate-200 ${config.hover} hover:shadow-md transition-all text-left flex flex-col relative cursor-pointer active:scale-[0.98] h-full`}
                      >
                        {item.image ? (
                          <img src={item.image} alt={item.name} className="w-full aspect-video object-cover rounded-lg mb-2 bg-slate-100" />
                        ) : (
                          <div className="w-full aspect-video bg-slate-50 rounded-lg mb-2 flex items-center justify-center border border-slate-100">
                            <span className="text-slate-300 text-xs font-medium">Tanpa Foto</span>
                          </div>
                        )}
                        <div className="flex flex-col justify-between flex-1 w-full">
                          <span className="font-semibold text-slate-800 text-xs sm:text-sm line-clamp-2 leading-snug">{item.name}</span>
                          <span className="text-emerald-700 font-bold text-xs sm:text-sm mt-1">
                            Rp. {formatIDR(orderType === 'grabfood' && item.grabFoodPrice ? item.grabFoodPrice : item.price)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Minuman Category */}
            {(selectedCategory === 'ALL' || selectedCategory === 'MINUMAN') && matchingItems.filter(i => i.category === 'minuman').length > 0 && (
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-blue-500"></span>
                  Minuman
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-600">
                    {matchingItems.filter(i => i.category === 'minuman').length}
                  </span>
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3 md:gap-3.5">
                  {matchingItems.filter(i => i.category === 'minuman').map(item => {
                    const isTehTawar = isTehTawarSpecial(item);
                    return (
                      <button
                        key={item.id}
                        onClick={() => addToCart(item)}
                        className="bg-white p-2.5 sm:p-3 rounded-xl sm:rounded-2xl shadow-xs border border-slate-200 hover:border-blue-500 hover:shadow-md transition-all text-left flex flex-col relative cursor-pointer active:scale-[0.98] h-full"
                      >
                        {item.image ? (
                          <img src={item.image} alt={item.name} className="w-full aspect-video object-cover rounded-lg mb-2 bg-slate-100" />
                        ) : (
                          <div className="w-full aspect-video bg-slate-50 rounded-lg mb-2 flex items-center justify-center border border-slate-100">
                            <span className="text-slate-300 text-xs font-medium">Tanpa Foto</span>
                          </div>
                        )}
                        <div className="flex flex-col justify-between flex-1 w-full">
                          <span className="font-semibold text-slate-800 text-xs sm:text-sm line-clamp-2 leading-snug">{item.name}</span>
                          {isTehTawar ? (
                            <div className="mt-1 flex flex-col gap-0.5">
                              <span className="text-emerald-700 font-bold text-xs sm:text-sm">
                                Rp. 2.000 <span className="text-[10px] font-normal text-slate-500">(Panas)</span>
                              </span>
                              <span className="text-sky-700 font-bold text-xs sm:text-sm">
                                Rp. 3.000 <span className="text-[10px] font-normal text-slate-500">(Dingin)</span>
                              </span>
                            </div>
                          ) : (
                            <span className="text-emerald-700 font-bold text-xs sm:text-sm mt-1">
                              Rp. {formatIDR(orderType === 'grabfood' && item.grabFoodPrice ? item.grabFoodPrice : item.price)}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Desktop & Tablet Sidebar - Cart */}
      <div className="hidden md:flex w-72 lg:w-80 xl:w-96 bg-white border-l border-slate-200 flex-col shadow-xl z-10 shrink-0 h-full max-h-full min-h-0">
        <div className="p-3 md:p-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h2 className="text-base md:text-lg font-bold text-slate-900">Pesanan Saat Ini</h2>
          <button
            type="button"
            onClick={handleOpenCashDrawer}
            disabled={openingDrawer}
            className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors flex items-center gap-1.5 active:scale-95 cursor-pointer disabled:opacity-50"
            title="Buka Laci Kasir (Cash Drawer)"
          >
            <Coins className="w-3.5 h-3.5 text-amber-600" />
            <span>Open Drawer</span>
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto min-h-0 p-3 md:p-4 space-y-3 bg-white">
          {/* Active Open Bill Banner (saat kasir sedang menambah menu ke open bill tertentu) */}
          {activeOpenBill && (
            <div className="bg-amber-500 text-white p-3 rounded-2xl shadow-sm border border-amber-600 flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <div className="text-[10px] uppercase font-bold tracking-wider text-amber-100 flex items-center gap-1">
                  <Receipt className="w-3 h-3" />
                  <span>Mode Tambah Menu</span>
                </div>
                <div className="font-bold text-xs truncate mt-0.5">
                  {activeOpenBill.orderNumber} • {activeOpenBill.customerName}
                </div>
                <div className="text-[11px] text-amber-100 font-medium">
                  {activeOpenBill.tableNumber ? `Meja: ${activeOpenBill.tableNumber}` : 'Tanpa No. Meja'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveOpenBill(null);
                  setCart([]);
                  setCustomerName('');
                  setTableNumber('');
                  setNameError(false);
                  setShowDiscountInput(false);
                  setDiscountInput('');
                  setDiscountReason('');
                }}
                className="px-2 py-1 rounded-lg bg-black/20 hover:bg-black/30 text-white text-[10px] font-bold transition-all shrink-0 cursor-pointer"
                title="Batal edit dan buat pesanan baru"
              >
                Batal Edit
              </button>
            </div>
          )}

          <div className="mb-2">
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-500" />
                <span>Nama Pelanggan</span>
                <span className="text-rose-500 font-black">*</span>
              </label>
              {!customerName.trim() && cart.length > 0 && (
                <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                  Wajib Diisi
                </span>
              )}
            </div>
            <input
              ref={customerInputRef}
              type="text"
              placeholder="Masukkan nama pelanggan..."
              value={customerName}
              onChange={(e) => {
                setCustomerName(e.target.value);
                if (nameError && e.target.value.trim()) setNameError(false);
              }}
              className={`w-full px-3 md:px-4 py-2 md:py-2.5 rounded-xl border ${
                nameError || (!customerName.trim() && cart.length > 0)
                  ? 'border-rose-400 bg-rose-50/30 focus:ring-2 focus:ring-rose-500 focus:bg-white'
                  : 'border-slate-300 focus:ring-2 focus:ring-emerald-600'
              } outline-none text-xs md:text-sm transition-all`}
            />
            {nameError && (
              <p className="text-[11px] text-rose-600 mt-1 font-semibold flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Nama pelanggan wajib diisi!</span>
              </p>
            )}
          </div>

          {/* Input No. Meja (Bebas / Opsional) */}
          <div className="mb-2">
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <TableIcon className="w-3.5 h-3.5 text-slate-500" />
                <span>No. Meja</span>
                <span className="text-slate-400 font-normal text-[10px]">(Opsional)</span>
              </label>
              {tableNumber.trim() && (
                <button
                  type="button"
                  onClick={() => setTableNumber('')}
                  className="text-[10px] text-slate-400 hover:text-slate-600"
                >
                  Hapus
                </button>
              )}
            </div>
            <input
              type="text"
              placeholder="Cth: Meja 03, Lesehan 1, dll..."
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              className="w-full px-3 md:px-4 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 outline-none text-xs md:text-sm transition-all"
            />
          </div>

          {/* Panel Back Date (Input Pesanan Tanggal Lampau) */}
          {renderBackdatePanel()}
          
          {cart.length === 0 ? (
            <div className="text-center text-slate-400 my-8 text-xs md:text-sm">Belum ada pesanan</div>
          ) : (
            cart.map((item, idx) => (
              <div key={idx} className="flex flex-col group border-b border-slate-100 pb-3">
                <div className="flex justify-between items-center">
                  <div className="flex-1 pr-2">
                    <div className="font-medium text-slate-800 text-xs md:text-sm leading-tight">{item.name}</div>
                    <div className="text-slate-500 text-[11px] md:text-xs">Rp. {formatIDR(item.price)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => updateQty(item.name, -1)} className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center hover:bg-slate-200 text-slate-600">
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-5 text-center font-semibold text-slate-900 text-xs md:text-sm">{item.qty}</span>
                    <button onClick={() => updateQty(item.name, 1)} className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center hover:bg-emerald-200 text-emerald-700">
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Catatan (Opsional)"
                  value={item.notes || ''}
                  onChange={(e) => updateItemNotes(item.name, e.target.value)}
                  className="mt-1.5 w-full text-[11px] md:text-xs px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 focus:bg-white focus:border-green-500 outline-none transition-colors"
                />
              </div>
            ))
          )}
        </div>

        <div className="p-3 md:p-5 bg-slate-50 border-t border-slate-200 shrink-0">
          {renderDiscountSection()}

          <div className="flex justify-between items-center mb-3">
            <span className="text-slate-600 font-bold text-xs md:text-sm">Total Tagihan</span>
            <span className="text-xl md:text-2xl font-black text-slate-900">Rp. {formatIDR(total)}</span>
          </div>
          
          {cart.length > 0 && !customerName.trim() && (
            <div className="mb-2.5 p-2 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-[11px] font-semibold flex items-center gap-1.5 animate-in fade-in duration-150">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600" />
              <span>Wajib mengisi <strong>Nama Pelanggan</strong> untuk melanjutkan.</span>
            </div>
          )}

          {/* OPSI 1: OPEN BILL (Pesan Dulu - Makan - Bayar Nanti) */}
          <button
            type="button"
            disabled={cart.length === 0 || processing || !customerName.trim()}
            onClick={handleSaveOpenBill}
            className="w-full mb-2 bg-amber-500 hover:bg-amber-600 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed text-white py-2.5 md:py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all text-xs md:text-sm shadow-sm cursor-pointer"
            title={!customerName.trim() ? "Wajib mengisi nama pelanggan" : activeOpenBill ? "Simpan Perubahan & Tambahan Menu" : "Simpan Tagihan Berjalan (Open Bill: Pesan Dulu)"}
          >
            <ClipboardList className="w-4 h-4" />
            <span>{activeOpenBill ? 'Simpan Tambahan & Cetak Dapur' : 'Buka Open Bill (Pesan Dulu)'}</span>
          </button>

          {/* Pembatas OPSI 2 */}
          <div className="relative flex items-center justify-center my-2.5">
            <div className="border-t border-slate-200 w-full" />
            <span className="bg-slate-50 px-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider absolute">
              Atau Bayar Langsung (Close Bill)
            </span>
          </div>

          {/* OPSI 2: CLOSE BILL (Bayar Langsung Saat Pesan) */}
          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={cart.length === 0 || processing || !customerName.trim()}
              onClick={openCashPayment}
              className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white py-2.5 md:py-3 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors text-xs md:text-sm shadow-sm active:scale-[0.98]"
              title={!customerName.trim() ? "Wajib mengisi nama pelanggan" : "Bayar Langsung Tunai"}
            >
              <Banknote className="w-4 h-4" />
              <span>Tunai</span>
            </button>
            <button
              disabled={cart.length === 0 || processing || !customerName.trim()}
              onClick={openQrisPayment}
              className="bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white py-2.5 md:py-3 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors text-xs md:text-sm shadow-sm active:scale-[0.98]"
              title={!customerName.trim() ? "Wajib mengisi nama pelanggan" : "Bayar Langsung QRIS"}
            >
              <QrCode className="w-4 h-4" />
              <span>QRIS</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Floating Cart Action Bar */}
      {cart.length > 0 && (
        <div className="md:hidden fixed bottom-3 left-3 right-3 z-30 animate-in slide-in-from-bottom duration-200">
          <button
            type="button"
            onClick={() => setIsMobileCartOpen(true)}
            className="w-full bg-slate-900 hover:bg-slate-800 text-white p-3.5 rounded-2xl shadow-2xl border border-slate-700/60 flex items-center justify-between active:scale-[0.98] transition-all cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-emerald-500 text-white rounded-xl flex items-center justify-center font-black text-sm shadow">
                {cart.reduce((sum, item) => sum + item.qty, 0)}
              </div>
              <div className="text-left">
                <div className="text-[11px] text-slate-300 font-medium leading-none">
                  {customerName.trim() ? customerName : 'Pesanan Aktif'}
                </div>
                <div className="text-base font-extrabold text-white leading-tight mt-1">
                  Rp. {formatIDR(total)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-bold bg-white/10 px-3.5 py-2 rounded-xl text-emerald-400">
              <span>Lihat & Bayar</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </button>
        </div>
      )}

      {/* Mobile Cart Bottom Sheet Modal Drawer */}
      {isMobileCartOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm flex flex-col justify-end animate-in fade-in duration-200">
          <div 
            className="absolute inset-0"
            onClick={() => setIsMobileCartOpen(false)}
          />
          <div className="relative bg-white rounded-t-3xl max-h-[85vh] flex flex-col shadow-2xl z-10 animate-in slide-in-from-bottom duration-300">
            {/* Sheet Handle & Header */}
            <div className="pt-3 pb-3 px-4 border-b border-slate-100 flex items-center justify-between relative">
              <div className="w-12 h-1 bg-slate-300 rounded-full mx-auto absolute top-2 left-1/2 -translate-x-1/2" />
              <div className="flex items-center gap-2 mt-1">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs">
                  {cart.reduce((sum, item) => sum + item.qty, 0)}
                </div>
                <h2 className="text-base font-bold text-slate-900">Keranjang Pesanan</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileCartOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 mt-1"
                title="Tutup & Kembali ke Menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Cart Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-white">
              {/* Active Open Bill Banner */}
              {activeOpenBill && (
                <div className="bg-amber-500 text-white p-3 rounded-2xl shadow-sm border border-amber-600 flex items-center justify-between">
                  <div className="min-w-0 pr-2">
                    <div className="text-[10px] uppercase font-bold tracking-wider text-amber-100 flex items-center gap-1">
                      <Receipt className="w-3 h-3" />
                      <span>Mode Tambah Menu</span>
                    </div>
                    <div className="font-bold text-xs truncate mt-0.5">
                      {activeOpenBill.orderNumber} • {activeOpenBill.customerName}
                    </div>
                    <div className="text-[11px] text-amber-100 font-medium">
                      {activeOpenBill.tableNumber ? `Meja: ${activeOpenBill.tableNumber}` : 'Tanpa No. Meja'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveOpenBill(null);
                      setCart([]);
                      setCustomerName('');
                      setTableNumber('');
                      setNameError(false);
                      setShowDiscountInput(false);
                      setDiscountInput('');
                      setDiscountReason('');
                    }}
                    className="px-2 py-1 rounded-lg bg-black/20 hover:bg-black/30 text-white text-[10px] font-bold transition-all shrink-0 cursor-pointer"
                    title="Batal edit dan buat pesanan baru"
                  >
                    Batal Edit
                  </button>
                </div>
              )}

              <div className="mb-2">
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-500" />
                    <span>Nama Pelanggan</span>
                    <span className="text-rose-500 font-black">*</span>
                  </label>
                  {!customerName.trim() && cart.length > 0 && (
                    <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                      Wajib Diisi
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="Masukkan nama pelanggan..."
                  value={customerName}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    if (nameError && e.target.value.trim()) setNameError(false);
                  }}
                  className={`w-full px-3 py-2 rounded-xl border ${
                    nameError || (!customerName.trim() && cart.length > 0)
                      ? 'border-rose-400 bg-rose-50/30 focus:ring-2 focus:ring-rose-500 focus:bg-white'
                      : 'border-slate-300 focus:ring-2 focus:ring-emerald-600'
                  } outline-none text-sm transition-all`}
                />
                {nameError && (
                  <p className="text-[11px] text-rose-600 mt-1 font-semibold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Nama pelanggan wajib diisi sebelum pembayaran!</span>
                  </p>
                )}
              </div>

              {/* Input No. Meja Mobile (Bebas / Opsional) */}
              <div className="mb-2">
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <TableIcon className="w-3.5 h-3.5 text-slate-500" />
                    <span>No. Meja</span>
                    <span className="text-slate-400 font-normal text-[10px]">(Opsional)</span>
                  </label>
                  {tableNumber.trim() && (
                    <button
                      type="button"
                      onClick={() => setTableNumber('')}
                      className="text-[10px] text-slate-400 hover:text-slate-600"
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="Cth: Meja 03, Lesehan 1, dll..."
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 outline-none text-sm transition-all"
                />
              </div>

              {/* Panel Back Date (Input Pesanan Tanggal Lampau) */}
              {renderBackdatePanel()}

              {cart.map((item, idx) => (
                <div key={idx} className="flex flex-col border-b border-slate-100 pb-2.5">
                  <div className="flex justify-between items-center">
                    <div className="flex-1 pr-2">
                      <div className="font-semibold text-slate-800 text-sm leading-tight">{item.name}</div>
                      <div className="text-slate-500 text-xs">Rp. {formatIDR(item.price)}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button 
                        type="button"
                        onClick={() => updateQty(item.name, -1)} 
                        className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center hover:bg-slate-200 text-slate-600 active:scale-95"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-5 text-center font-bold text-slate-900 text-sm">{item.qty}</span>
                      <button 
                        type="button"
                        onClick={() => updateQty(item.name, 1)} 
                        className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center hover:bg-emerald-200 text-emerald-700 active:scale-95"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Catatan (Opsional)"
                    value={item.notes || ''}
                    onChange={(e) => updateItemNotes(item.name, e.target.value)}
                    className="mt-1 w-full text-xs px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 focus:bg-white focus:border-green-500 outline-none transition-colors"
                  />
                </div>
              ))}
            </div>

            {/* Cart Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 shrink-0">
              {renderDiscountSection()}

              <div className="flex justify-between items-center mb-3">
                <span className="text-slate-600 font-bold text-sm">Total Tagihan</span>
                <span className="text-2xl font-black text-slate-900">Rp. {formatIDR(total)}</span>
              </div>
              
              {cart.length > 0 && !customerName.trim() && (
                <div className="mb-3 p-2 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs font-semibold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>Wajib mengisi <strong>Nama Pelanggan</strong> untuk melanjutkan.</span>
                </div>
              )}

              {/* OPSI 1: OPEN BILL (Pesan Dulu - Makan - Bayar Nanti) */}
              <button
                type="button"
                disabled={cart.length === 0 || processing || !customerName.trim()}
                onClick={handleSaveOpenBill}
                className="w-full mb-2 bg-amber-500 hover:bg-amber-600 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all text-sm shadow-sm cursor-pointer"
                title={!customerName.trim() ? "Wajib mengisi nama pelanggan" : activeOpenBill ? "Simpan Perubahan & Tambahan Menu" : "Simpan Tagihan Berjalan (Open Bill: Pesan Dulu)"}
              >
                <ClipboardList className="w-4 h-4" />
                <span>{activeOpenBill ? 'Simpan Tambahan & Cetak Dapur' : 'Buka Open Bill (Pesan Dulu)'}</span>
              </button>

              {/* Pembatas OPSI 2 */}
              <div className="relative flex items-center justify-center my-2">
                <div className="border-t border-slate-200 w-full" />
                <span className="bg-slate-50 px-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider absolute">
                  Atau Bayar Langsung (Close Bill)
                </span>
              </div>

              {/* OPSI 2: CLOSE BILL (Bayar Langsung Saat Pesan) */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={cart.length === 0 || processing || !customerName.trim()}
                  onClick={() => {
                    openCashPayment();
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white py-3 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors text-sm shadow-sm active:scale-[0.98]"
                >
                  <Banknote className="w-4 h-4" />
                  <span>Tunai</span>
                </button>
                <button
                  type="button"
                  disabled={cart.length === 0 || processing || !customerName.trim()}
                  onClick={() => {
                    openQrisPayment();
                  }}
                  className="bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white py-3 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors text-sm shadow-sm active:scale-[0.98]"
                >
                  <QrCode className="w-4 h-4" />
                  <span>QRIS</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsMobileCartOpen(false)}
                className="w-full mt-2.5 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 text-center"
              >
                + Tambah Menu Lainnya
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cash Payment Modal */}
      {showCashModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-sm sm:max-w-md w-full max-h-[92vh] overflow-y-auto shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-3 sm:mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">Pembayaran Tunai</h3>
                  <p className="text-xs text-slate-500">Hitung nominal bayar & kembalian</p>
                </div>
              </div>
              <button 
                onClick={() => setShowCashModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Total Tagihan */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 sm:p-4 mb-3 sm:mb-4">
              {discountAmount > 0 && (
                <div className="space-y-1 mb-2 pb-2 border-b border-slate-200 text-xs">
                  <div className="flex justify-between text-slate-500">
                    <span>Subtotal Menu:</span>
                    <span className="font-semibold text-slate-700">Rp. {formatIDR(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-rose-600 font-medium">
                    <span>Diskon{discountType === 'percent' ? ` (${discountInput}%)` : ''}{discountReason ? ` - ${discountReason}` : ''}:</span>
                    <span className="font-bold">-Rp. {formatIDR(discountAmount)}</span>
                  </div>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span className="text-xs sm:text-sm font-semibold text-slate-600">Total Tagihan:</span>
                <span className="text-lg sm:text-xl font-black text-slate-900">Rp. {formatIDR(total)}</span>
              </div>
            </div>

            {/* Input Nominal Diterima */}
            <div className="mb-4">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Nominal Uang Diterima (Rp)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm sm:text-base">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={cashPaidInput}
                  onChange={(e) => setCashPaidInput(formatIDR(e.target.value))}
                  placeholder={formatIDR(total)}
                  className="w-full pl-11 pr-3 py-2.5 sm:py-3 bg-white border-2 border-slate-200 focus:border-emerald-500 rounded-xl font-bold text-base sm:text-lg text-slate-900 outline-none transition-all"
                  autoFocus
                />
              </div>

              {/* Quick Presets */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setCashPaidInput(formatIDR(total))}
                  className="px-2 py-1.5 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 transition-colors"
                >
                  Uang Pas
                </button>
                {[
                  10000, 20000, 50000, 100000,
                  Math.ceil(total / 10000) * 10000,
                  Math.ceil(total / 50000) * 50000
                ]
                  .filter((val, idx, arr) => val >= total && arr.indexOf(val) === idx && val !== total)
                  .sort((a, b) => a - b)
                  .slice(0, 5)
                  .map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCashPaidInput(formatIDR(val))}
                      className="px-2 py-1.5 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 transition-colors"
                    >
                      {formatIDR(val)}
                    </button>
                  ))}
              </div>
            </div>

            {/* Kembalian / Status Display */}
            {(() => {
              const paid = Number(parseIDR(cashPaidInput)) || 0;
              const change = paid - total;
              if (cashPaidInput === '' || paid === 0) {
                return null;
              }
              if (change >= 0) {
                return (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 sm:p-4 mb-4">
                    <div className="flex justify-between items-center">
                      <span className="text-xs sm:text-sm font-bold text-emerald-800">Kembalian:</span>
                      <span className="text-xl sm:text-2xl font-black text-emerald-700">
                        Rp. {formatIDR(change)}
                      </span>
                    </div>
                  </div>
                );
              }
              return (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 mb-4 text-rose-700 text-xs font-semibold flex items-center justify-between">
                  <span>Uang masih kurang:</span>
                  <span className="font-bold text-sm">Rp. {formatIDR(Math.abs(change))}</span>
                </div>
              );
            })()}

            {/* Action Buttons */}
            <div className="flex gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setShowCashModal(false)}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors text-xs sm:text-sm"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={processing || (Number(parseIDR(cashPaidInput)) || 0) < total}
                onClick={() => {
                  const paid = Number(parseIDR(cashPaidInput)) || total;
                  finalizeTransaction('cash', paid);
                }}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20"
              >
                {processing ? 'Memproses...' : 'Bayar & Selesai'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Variant Selection Modal */}
      {selectedDrink && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-sm w-full max-h-[90vh] overflow-y-auto text-center shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-xl sm:text-2xl font-bold text-slate-900 mb-1">Pilih Varian</h3>
            <p className="text-slate-500 mb-5 font-medium text-sm sm:text-base">{selectedDrink.name}</p>
            
            <div className="grid grid-cols-2 gap-3 sm:gap-4 mb-5">
              <button
                type="button"
                onClick={() => addToCart(selectedDrink, 'panas')}
                className="py-4 sm:py-5 px-3 rounded-2xl font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border-2 border-amber-200 transition-all flex flex-col items-center justify-center gap-1.5 active:scale-95 shadow-sm cursor-pointer"
              >
                <span className="text-base sm:text-lg font-bold">Panas</span>
                <span className="text-xs font-semibold text-amber-800 bg-white/90 px-2.5 py-0.5 rounded-full border border-amber-200">
                  Rp. {formatIDR(getDrinkPrice(selectedDrink, 'panas'))}
                </span>
              </button>
              <button
                type="button"
                onClick={() => addToCart(selectedDrink, 'dingin')}
                className="py-4 sm:py-5 px-3 rounded-2xl font-bold text-sky-900 bg-sky-50 hover:bg-sky-100 border-2 border-sky-200 transition-all flex flex-col items-center justify-center gap-1.5 active:scale-95 shadow-sm cursor-pointer"
              >
                <span className="text-base sm:text-lg font-bold">Dingin / Es</span>
                <span className="text-xs font-semibold text-sky-800 bg-white/90 px-2.5 py-0.5 rounded-full border border-sky-200">
                  Rp. {formatIDR(getDrinkPrice(selectedDrink, 'dingin'))}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSelectedDrink(null)}
              className="w-full py-2.5 sm:py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors text-sm cursor-pointer"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {/* QRIS Modal */}
      {showQris && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-sm sm:max-w-md w-full max-h-[92vh] overflow-y-auto flex flex-col text-center shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-xl sm:text-2xl font-bold text-slate-900 mb-1">Scan QRIS</h3>
            {discountAmount > 0 ? (
              <div className="mb-3 text-xs bg-rose-50 border border-rose-200 rounded-xl p-2 text-rose-800">
                <span className="line-through text-slate-400 mr-2">Rp. {formatIDR(subtotal)}</span>
                <span className="font-bold">Diskon: -Rp. {formatIDR(discountAmount)}</span>
                <div className="font-black text-sm text-slate-900 mt-0.5">Total Bayar: Rp. {formatIDR(total)}</div>
              </div>
            ) : (
              <p className="text-slate-500 mb-3 sm:mb-4 text-xs sm:text-sm">Total: <strong className="text-slate-900 text-sm sm:text-base">Rp. {formatIDR(total)}</strong></p>
            )}
            
            <div className="w-full max-h-[38vh] sm:max-h-[46vh] bg-slate-50 rounded-2xl mb-4 sm:mb-6 border-2 border-dashed border-slate-300 p-2 flex items-center justify-center overflow-hidden">
              <img src="/qris.jpeg" alt="QRIS Kedai Cle & Gema" className="max-h-[35vh] sm:max-h-[42vh] w-auto max-w-full object-contain" />
            </div>

            <div className="flex gap-2.5 sm:gap-3 mt-auto shrink-0">
              <button
                type="button"
                onClick={() => setShowQris(false)}
                disabled={processing}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 transition-colors text-xs sm:text-sm"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => finalizeTransaction('qris')}
                disabled={processing}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 shadow-md shadow-rose-600/20 active:scale-[0.98] text-xs sm:text-sm"
              >
                {processing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  'Selesai'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success / Receipt Modal */}
      {showSuccess && completedTx && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-4 sm:p-5 bg-emerald-500 text-white text-center shrink-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-2 sm:mb-2.5">
                <CheckCircle2 className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
              <h3 className="text-lg sm:text-xl font-bold mb-0.5">Pembayaran Berhasil!</h3>
              <p className="text-emerald-100 text-xs sm:text-sm">Order: {completedTx.orderNumber}</p>
            </div>
            
            <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 max-h-[44vh] sm:max-h-[48vh] overflow-y-auto flex-1 min-h-0">
              <div className="text-center mb-3">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-wide">KEDAI CLE AND GEMA</h2>
                <p className="text-xs text-slate-600 font-medium">Masakan Penuh Cinta</p>
                <p className="text-[11px] text-slate-500 mt-0.5 whitespace-pre-line leading-relaxed">{getCafeAddress()}</p>
              </div>
              
              <div className="text-xs sm:text-sm text-slate-600 space-y-1 mb-3">
                <div className="flex justify-between">
                  <span>No Order:</span>
                  <span className="font-bold text-slate-900">{completedTx.orderNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tipe:</span>
                  <span className="font-bold text-slate-900">{completedTx.orderType === 'grabfood' ? 'Pesanan Online Aplikasi' : completedTx.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}</span>
                </div>
                {completedTx.billType === 'open_bill' && (
                  <div className="flex justify-between">
                    <span>Alur Order:</span>
                    <span className="font-bold text-amber-800">Open Bill (Pesan-Makan-Bayar)</span>
                  </div>
                )}
                {completedTx.tableNumber && (
                  <div className="flex justify-between">
                    <span>No. Meja:</span>
                    <span className="font-bold text-slate-900">{completedTx.tableNumber}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Pelanggan:</span>
                  <span className="font-bold text-slate-900">{completedTx.customerName}</span>
                </div>
                {completedTx.isBackdate && (
                  <div className="flex justify-between items-center text-violet-800 bg-violet-100/80 px-2 py-1 rounded-lg font-bold text-[11px]">
                    <span className="flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5 text-violet-600" />
                      <span>Back Date:</span>
                    </span>
                    <span className="truncate max-w-[170px]">{completedTx.backdateReason || 'Transaksi Susulan'}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Waktu:</span>
                  <span className="font-semibold text-slate-800">
                    {completedTx.createdAt?.toDate ? format(completedTx.createdAt.toDate(), 'dd/MM/yyyy HH:mm') : format(new Date(), 'dd/MM/yyyy HH:mm')}
                  </span>
                </div>
              </div>
              
              <div className="border-t border-dashed border-slate-300 py-3 my-3 space-y-2.5">
                {completedTx.items.map((item, idx) => (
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
              
              {completedTx.discountAmount && completedTx.discountAmount > 0 ? (
                <div className="space-y-1 mb-2 pb-2 border-b border-slate-200 text-xs">
                  <div className="flex justify-between text-slate-500">
                    <span>Subtotal:</span>
                    <span>Rp. {formatIDR(completedTx.subtotal || (completedTx.totalAmount + completedTx.discountAmount))}</span>
                  </div>
                  <div className="flex justify-between text-rose-600 font-medium">
                    <span>Diskon{completedTx.discountType === 'percent' && completedTx.discountValue ? ` (${completedTx.discountValue}%)` : ''}{completedTx.discountReason ? ` - ${completedTx.discountReason}` : ''}:</span>
                    <span className="font-bold">-Rp. {formatIDR(completedTx.discountAmount)}</span>
                  </div>
                </div>
              ) : null}

              <div className="flex justify-between items-center font-bold text-base sm:text-lg text-slate-900">
                <span>TOTAL</span>
                <span>Rp. {formatIDR(completedTx.totalAmount)}</span>
              </div>
              <div className="flex justify-between items-center text-xs sm:text-sm text-slate-500 mt-1">
                <span>METODE</span>
                <span className="uppercase font-semibold text-slate-700">{completedTx.paymentMethod === 'cash' ? 'TUNAI' : completedTx.paymentMethod.toUpperCase()}</span>
              </div>

              {completedTx.paymentMethod === 'cash' && (
                <div className="mt-2.5 p-2.5 sm:p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs sm:text-sm space-y-1">
                  <div className="flex justify-between items-center text-slate-700">
                    <span>Nominal Dibayar:</span>
                    <span className="font-bold text-slate-900">
                      Rp. {formatIDR(completedTx.cashPaid !== undefined ? completedTx.cashPaid : completedTx.totalAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-emerald-800 border-t border-emerald-200/60 pt-1">
                    <span className="font-bold">Kembalian:</span>
                    <span className="font-extrabold text-sm sm:text-base text-emerald-700">
                      Rp. {formatIDR(completedTx.changeAmount !== undefined ? completedTx.changeAmount : Math.max(0, (completedTx.cashPaid ?? completedTx.totalAmount) - completedTx.totalAmount))}
                    </span>
                  </div>
                </div>
              )}

              {completedTx.paymentMethod === 'qris' && (
                <div className="mt-2.5 p-2.5 sm:p-3 bg-rose-50 rounded-xl border border-rose-200 text-xs sm:text-sm flex items-center justify-between">
                  <span className="font-semibold text-rose-800">Status Pembayaran:</span>
                  <span className="px-2.5 py-1 bg-rose-600 text-white rounded-lg font-bold text-xs tracking-wide">
                    LUNAS (QRIS)
                  </span>
                </div>
              )}

              <div className="text-center text-xs text-slate-400 mt-3 sm:mt-4">
                Terima Kasih Atas Kunjungannya!<br />Datang Lagi Ya! :)
              </div>
            </div>
            
            <div className="p-3 sm:p-4 bg-white flex flex-col gap-2 shrink-0">
              {/* Status Printer Bluetooth Auto-Print */}
              <div className="flex items-center justify-between px-2.5 py-1.5 sm:px-3 sm:py-2 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${printerStatus.isConnected ? 'bg-emerald-500 animate-pulse' : printerStatus.isPaired ? 'bg-blue-500' : 'bg-slate-300'}`} />
                  <div className="truncate text-left">
                    <span className="font-bold text-slate-800 text-[11px] sm:text-xs">
                      {printerStatus.isConnected
                        ? `Printer Aktif (${printerStatus.deviceName || 'Thermal'})`
                        : printerStatus.isPaired
                        ? `Tersimpan: ${printerStatus.deviceName || 'Thermal'}`
                        : 'Belum Terhubung Bluetooth'}
                    </span>
                    <span className="text-slate-500 block text-[10px] sm:text-[11px]">
                      {printerStatus.isPaired ? 'Langsung cetak otomatis tanpa dialog' : 'Cukup pairing 1x di awal'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPrinterModal(true)}
                  className="text-amber-700 font-bold hover:underline shrink-0 text-xs ml-2 cursor-pointer"
                >
                  {printerStatus.isPaired ? 'Kelola' : 'Pair'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    printKitchenReceipt(completedTx).catch(() => {});
                    if (completedTx) {
                      logActivity({
                        action: 'TRANSACTION_PRINT',
                        category: 'transaksi',
                        description: `Mencetak struk dapur untuk order ${completedTx.orderNumber || completedTx.id}`,
                        details: { orderNumber: completedTx.orderNumber }
                      });
                    }
                  }}
                  className="py-2.5 sm:py-3 px-3 rounded-xl font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors flex items-center justify-center gap-1.5 text-xs sm:text-sm active:scale-[0.98]"
                >
                  <Printer className="w-4 h-4 text-slate-600" />
                  Struk Dapur
                </button>
                <button
                  type="button"
                  onClick={() => {
                    printReceipt(completedTx).catch(() => {});
                    if (completedTx) {
                      logActivity({
                        action: 'TRANSACTION_PRINT',
                        category: 'transaksi',
                        description: `Mencetak struk kasir untuk order ${completedTx.orderNumber || completedTx.id}`,
                        details: { orderNumber: completedTx.orderNumber, totalAmount: completedTx.totalAmount }
                      });
                    }
                  }}
                  className="py-2.5 sm:py-3 px-3 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition-colors flex items-center justify-center gap-1.5 text-xs sm:text-sm active:scale-[0.98]"
                >
                  <Printer className="w-4 h-4 text-white" />
                  Struk Kasir
                </button>
              </div>

              <div className="mb-1">
                <button
                  type="button"
                  onClick={handleOpenCashDrawer}
                  disabled={openingDrawer}
                  className="w-full py-2 px-3 rounded-xl text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors flex items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                  title="Buka Laci Kasir (Cash Drawer)"
                >
                  <Coins className="w-3.5 h-3.5 text-amber-600" />
                  <span>{openingDrawer ? 'Membuka Laci...' : 'Open Cash Drawer (Buka Laci)'}</span>
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    printReceiptBrowser(completedTx);
                    if (completedTx) {
                      logActivity({
                        action: 'TRANSACTION_PRINT',
                        category: 'transaksi',
                        description: `Mencetak struk (browser/USB) untuk order ${completedTx.orderNumber || completedTx.id}`,
                        details: { orderNumber: completedTx.orderNumber, totalAmount: completedTx.totalAmount }
                      });
                    }
                  }}
                  className="flex-1 py-1.5 sm:py-2 px-2.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-50 border border-slate-200 transition-colors flex items-center justify-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Browser
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowSuccess(false);
                    setCompletedTx(null);
                    setOrderType(null);
                  }}
                  className="flex-1 py-1.5 sm:py-2 px-2.5 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors text-center"
                >
                  Pesanan Baru
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Modal Konfirmasi Ganti Tipe Order */}
      {pendingOrderType && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-sm w-full max-h-[90vh] overflow-y-auto text-center shadow-2xl animate-in zoom-in-95 duration-200 border border-slate-100">
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-3 sm:mb-4">
              <AlertCircle className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-1.5">Ganti Tipe Order?</h3>
            <p className="text-xs sm:text-sm text-slate-500 mb-5 sm:mb-6 leading-relaxed">
              Mengganti tipe order akan <strong>mengosongkan keranjang pesanan saat ini</strong>. Apakah Anda yakin ingin melanjutkan?
            </p>
            <div className="flex gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setPendingOrderType(null)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold transition-colors text-xs sm:text-sm"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrderType(pendingOrderType);
                  setCart([]);
                  setPendingOrderType(null);
                }}
                className="flex-1 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold transition-colors text-xs sm:text-sm shadow-sm"
              >
                Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pengaturan Printer Bluetooth Auto-Print */}
      {showPrinterModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-md w-full max-h-[92vh] overflow-y-auto shadow-2xl animate-in zoom-in-95 duration-200 border border-slate-100 relative">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold">
                  <Printer className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">Printer Bluetooth Kasir</h3>
                  <p className="text-xs text-slate-500">Cetak otomatis tanpa dialog berulang</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPrinterModal(false);
                  setPrinterActionNotice(null);
                }}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Status Card */}
            <div className={`p-4 rounded-2xl border mb-4 ${
              printerStatus.isConnected
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                : printerStatus.isPaired
                ? 'bg-blue-50/70 border-blue-200 text-blue-900'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Status Perangkat
                </span>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  printerStatus.isConnected
                    ? 'bg-emerald-600 text-white'
                    : printerStatus.isPaired
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-300 text-slate-700'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${printerStatus.isConnected ? 'bg-white animate-ping' : 'bg-white'}`} />
                  {printerStatus.isConnected
                    ? 'Terhubung Aktif'
                    : printerStatus.isPaired
                    ? 'Tersimpan (Siap Auto-Connect)'
                    : 'Belum Terhubung'}
                </span>
              </div>
              <div className="text-sm font-extrabold text-slate-900 truncate">
                {printerStatus.deviceName || 'Belum ada printer yang dipilih'}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {printerStatus.isConnected
                  ? '⚡ Struk kasir, struk dapur, dan laci kasir langsung merespons tanpa dialog pemilihan.'
                  : printerStatus.isPaired
                  ? 'Koneksi akan otomatis disambungkan seketika saat kasir menekan tombol cetak.'
                  : 'Klik tombol Hubungkan di bawah untuk memilih printer Bluetooth Anda satu kali saja.'}
              </div>
            </div>

            {/* Notification alert */}
            {printerActionNotice && (
              <div className={`p-3 rounded-xl text-xs font-semibold mb-4 flex items-center gap-2 ${
                printerActionNotice.type === 'success'
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : printerActionNotice.type === 'info'
                  ? 'bg-blue-100 text-blue-800 border border-blue-200'
                  : 'bg-rose-100 text-rose-800 border border-rose-200'
              }`}>
                {printerActionNotice.type === 'success' ? (
                  <Check className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{printerActionNotice.text}</span>
              </div>
            )}

            {/* Informasi Alur Kerja */}
            <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-2xl text-xs text-amber-900 mb-5 leading-relaxed">
              <span className="font-bold block mb-0.5">ℹ️ Catatan Sistem POS:</span>
              Pairing hanya diperlukan <strong>1 kali di awal</strong>. Setelah tersimpan, saat transaksi kasir Anda tidak perlu memilih nama printer Bluetooth berulang-ulang lagi.
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handlePairPrinter}
                disabled={isPairingPrinter}
                className="w-full py-3 px-4 rounded-xl font-bold text-white bg-slate-900 hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 text-sm shadow-sm cursor-pointer disabled:opacity-50"
              >
                <Bluetooth className="w-4 h-4 text-blue-400" />
                <span>{isPairingPrinter ? 'Mencari Printer Bluetooth...' : printerStatus.isPaired ? 'Hubungkan Ulang / Ganti Printer' : 'Hubungkan & Simpan Printer'}</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleTestPrint}
                  disabled={isTestingPrinter}
                  className="py-2.5 px-3 rounded-xl font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors flex items-center justify-center gap-1.5 text-xs cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  <span>{isTestingPrinter ? 'Mencetak...' : 'Tes Cetak Struk'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenCashDrawer}
                  disabled={openingDrawer}
                  className="py-2.5 px-3 rounded-xl font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors flex items-center justify-center gap-1.5 text-xs cursor-pointer disabled:opacity-50"
                >
                  <Coins className="w-3.5 h-3.5 text-amber-600" />
                  <span>{openingDrawer ? 'Buka Laci...' : 'Tes Buka Laci'}</span>
                </button>
              </div>

              {printerStatus.isPaired && (
                <button
                  type="button"
                  onClick={handleDisconnectPrinter}
                  className="w-full py-2 px-3 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer mt-1"
                >
                  Putus / Lupakan Printer Tersimpan
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Notifikasi Toast Status Laci Kasir */}
      {drawerStatus && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-2xl shadow-2xl border flex items-center gap-2.5 text-xs sm:text-sm font-bold animate-in fade-in slide-in-from-top-3 duration-200 max-w-md ${
            drawerStatus.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : drawerStatus.type === 'info'
              ? 'bg-amber-500 text-white border-amber-400'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          <Coins className="w-4 h-4 shrink-0 text-white" />
          <span className="flex-1 leading-snug">{drawerStatus.message}</span>
          <button
            type="button"
            onClick={() => setDrawerStatus(null)}
            className="p-1 hover:bg-white/20 rounded-lg transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Notifikasi Toast Open Bill */}
      {openBillNotice && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-2xl shadow-2xl border flex items-center gap-2.5 text-xs sm:text-sm font-bold animate-in fade-in slide-in-from-top-4 duration-200 max-w-lg ${
            openBillNotice.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : openBillNotice.type === 'info'
              ? 'bg-amber-600 text-white border-amber-500'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          {openBillNotice.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-white" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-white" />
          )}
          <span className="flex-1 leading-snug">{openBillNotice.message}</span>
          <button
            type="button"
            onClick={() => setOpenBillNotice(null)}
            className="p-1 hover:bg-white/20 rounded-lg transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 1: DAFTAR TAGIHAN BERJALAN (OPEN BILL LIST MODAL) */}
      {/* ======================================================== */}
      {showOpenBillsModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-4 sm:p-6 max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl animate-in zoom-in-95 duration-200 border border-slate-100">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold shrink-0">
                  <Receipt className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">Tagihan Berjalan (Open Bill)</h3>
                    <span className="px-2 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-800">
                      {openBills.length} Meja/Order
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">Alur: Pesan - Dapur Masak - Makan - Bayar Nanti</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOpenBillsModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* List Open Bills */}
            <div className="flex-1 overflow-y-auto py-3 space-y-3 min-h-0">
              {openBills.length === 0 ? (
                <div className="text-center py-12 px-4">
                  <div className="w-14 h-14 rounded-3xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                    <Receipt className="w-7 h-7" />
                  </div>
                  <h4 className="text-sm sm:text-base font-bold text-slate-800">Tidak Ada Tagihan Berjalan</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    Semua pesanan saat ini sudah lunas atau belum ada pelanggan yang membuka open bill baru.
                  </p>
                </div>
              ) : (
                openBills.map((bill) => {
                  let timeAgo = 'Baru saja';
                  try {
                    let d = new Date();
                    if (bill.createdAt && typeof (bill.createdAt as any).toDate === 'function') {
                      d = (bill.createdAt as any).toDate();
                    } else if (bill.createdAt && (bill.createdAt as any).seconds) {
                      d = new Date((bill.createdAt as any).seconds * 1000);
                    } else if (bill.createdAt instanceof Date) {
                      d = bill.createdAt;
                    }
                    if (!isNaN(d.getTime())) {
                      timeAgo = formatDistanceToNow(d, { addSuffix: true, locale: idLocale });
                    }
                  } catch {
                    timeAgo = 'Baru saja';
                  }
                  const isCurrentlyActive = activeOpenBill?.id === bill.id;

                  return (
                    <div
                      key={bill.id}
                      className={`p-3.5 sm:p-4 rounded-2xl border transition-all ${
                        isCurrentlyActive
                          ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-500/20 shadow-sm'
                          : 'border-slate-200 bg-white hover:border-amber-300 hover:shadow-xs'
                      }`}
                    >
                      {/* Top Bar Card */}
                      <div className="flex items-start justify-between gap-2 flex-wrap mb-2.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-black text-slate-900 bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200">
                            {bill.orderNumber}
                          </span>
                          <span className="bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-md text-[11px] flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-600" />
                            <span>{timeAgo}</span>
                          </span>
                          {bill.tableNumber && (
                            <span className="bg-blue-50 text-blue-700 border border-blue-200 font-bold px-2 py-0.5 rounded-md text-[11px] flex items-center gap-1">
                              <TableIcon className="w-3 h-3 text-blue-600" />
                              <span>{bill.tableNumber}</span>
                            </span>
                          )}
                          <span className="bg-slate-100 text-slate-600 font-semibold px-2 py-0.5 rounded-md text-[11px]">
                            {bill.orderType === 'grabfood' ? 'Online' : bill.orderType === 'takeaway' ? 'Dibungkus' : 'Dine-In'}
                          </span>
                        </div>

                        {/* Customer Name */}
                        <div className="flex items-center gap-1.5 font-bold text-slate-900 text-xs sm:text-sm">
                          <User className="w-3.5 h-3.5 text-slate-500" />
                          <span>{bill.customerName}</span>
                        </div>
                      </div>

                      {/* Items List Summary */}
                      <div className="bg-slate-50 rounded-xl p-2.5 mb-3 border border-slate-100 text-xs text-slate-700 space-y-1">
                        <div className="font-semibold text-slate-500 text-[10px] uppercase tracking-wider mb-1">
                          Menu Pesanan ({bill.items?.reduce((s, i) => s + i.qty, 0) || 0} porsi):
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-0.5">
                          {(bill.items || []).map((item, idx) => (
                            <div key={idx} className="flex justify-between items-center text-[11px] sm:text-xs">
                              <span className="truncate pr-2">
                                <strong className="text-slate-900">{item.qty}x</strong> {item.name}
                                {item.variant ? ` (${item.variant})` : ''}
                                {item.notes ? ` [${item.notes}]` : ''}
                              </span>
                              <span className="font-medium text-slate-600 shrink-0">
                                Rp. {formatIDR(item.subtotal)}
                              </span>
                            </div>
                          ))}
                        </div>

                        {/* Total Tagihan Bar */}
                        <div className="border-t border-slate-200 pt-1.5 mt-2 flex justify-between items-center">
                          <div className="text-[11px] text-slate-500">
                            {bill.discountAmount && bill.discountAmount > 0 ? (
                              <span>Diskon: <strong className="text-rose-600">-Rp. {formatIDR(bill.discountAmount)}</strong></span>
                            ) : (
                              <span>Belum Ada Diskon</span>
                            )}
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] text-slate-500 uppercase font-semibold mr-1.5">Total Tagihan:</span>
                            <span className="text-sm sm:text-base font-black text-slate-900">
                              Rp. {formatIDR(bill.totalAmount)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Action Buttons for this Bill */}
                      <div className="flex items-center justify-between gap-1.5 sm:gap-2 flex-wrap pt-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Tombol Cetak Slip Tagihan Sementara (Kasir & Meja) */}
                          <button
                            type="button"
                            onClick={() => handlePrintTemporaryBill(bill)}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-xs"
                            title="Cetak slip rincian tagihan kasir/meja (harga & total) sementara"
                          >
                            <Printer className="w-3.5 h-3.5 text-slate-500" />
                            <span>Cetak Slip Tagihan</span>
                          </button>

                          {/* Tombol Cetak Tiket Pesanan Dapur */}
                          <button
                            type="button"
                            onClick={() => handlePrintKitchenBill(bill)}
                            className="px-2.5 py-1.5 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-800 text-xs font-bold transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-xs"
                            title="Cetak tiket daftar pesanan menu untuk bagian dapur / bar atau kasir"
                          >
                            <Utensils className="w-3.5 h-3.5 text-amber-700" />
                            <span>Cetak Tiket Dapur</span>
                          </button>

                          {/* Tombol Tambah Menu */}
                          <button
                            type="button"
                            onClick={() => handleEditOpenBill(bill)}
                            className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition-all flex items-center gap-1 active:scale-95 cursor-pointer"
                            title="Buka kembali di keranjang untuk menambah menu pesanan"
                          >
                            <Plus className="w-3.5 h-3.5 text-amber-700" />
                            <span>+ Tambah Menu</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 ml-auto">
                          {/* Tombol Batalkan Bill */}
                          <button
                            type="button"
                            onClick={() => setBillToCancel(bill)}
                            className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                            title="Batalkan Open Bill ini"
                          >
                            <Ban className="w-4 h-4" />
                          </button>

                          {/* Tombol Bayar / Lunasi */}
                          <button
                            type="button"
                            onClick={() => startSettlingBill(bill)}
                            className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
                            title="Proses pelunasan pembayaran sekarang"
                          >
                            <Banknote className="w-4 h-4" />
                            <span>Bayar / Lunasi</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between shrink-0">
              <span className="text-xs text-slate-500">
                Data diperbarui realtime secara otomatis.
              </span>
              <button
                type="button"
                onClick={() => setShowOpenBillsModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: PELUNASAN OPEN BILL (SETTLEMENT MODAL) */}
      {/* ======================================================== */}
      {settlingBill && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-md w-full max-h-[92vh] overflow-y-auto shadow-2xl animate-in zoom-in-95 duration-200 border border-slate-100">
            {/* Header Pelunasan */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold shrink-0">
                  <Banknote className="w-5 h-5 text-emerald-700" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">Pelunasan Tagihan</h3>
                  <p className="text-xs text-slate-500">
                    {settlingBill.orderNumber} • {settlingBill.customerName} {settlingBill.tableNumber ? `(${settlingBill.tableNumber})` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSettlingBill(null);
                  setSettlingPaymentMethod(null);
                }}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Ringkasan Subtotal & Diskon Pelunasan */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 sm:p-4 mb-4 space-y-2">
              <div className="flex justify-between items-center text-xs text-slate-600">
                <span>Subtotal Menu ({settlingBill.items?.length || 0} item):</span>
                <span className="font-bold text-slate-800">Rp. {formatIDR(settlingSubtotal)}</span>
              </div>

              {/* Baris Diskon Aktif atau Tombol Tambah Diskon pada Settlement */}
              {settlingDiscountAmount > 0 ? (
                <div className="flex justify-between items-center text-xs bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-1.5 rounded-xl font-medium">
                  <div className="flex items-center gap-1.5 truncate">
                    <Tag className="w-3.5 h-3.5 shrink-0 text-rose-600" />
                    <span className="truncate">
                      Diskon{settlingDiscountType === 'percent' ? ` (${settlingDiscountInput}%)` : ''}
                      {settlingDiscountReason ? `: ${settlingDiscountReason}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-bold">-Rp. {formatIDR(settlingDiscountAmount)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSettlingDiscountInput('');
                        setSettlingDiscountReason('');
                      }}
                      className="p-0.5 hover:bg-rose-100 rounded text-rose-500 hover:text-rose-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pt-1">
                  {!showSettlingDiscountInput ? (
                    <button
                      type="button"
                      onClick={() => setShowSettlingDiscountInput(true)}
                      className="w-full py-1.5 px-2.5 rounded-xl border border-dashed border-rose-300 hover:border-rose-400 bg-white hover:bg-rose-50/50 text-rose-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <Percent className="w-3.5 h-3.5" />
                      <span>+ Berikan Diskon Pelanggan</span>
                    </button>
                  ) : null}
                </div>
              )}

              {/* Input Diskon Panel (Jika kasir membuka panel diskon) */}
              {showSettlingDiscountInput && (
                <div className="bg-white p-3 rounded-xl border border-rose-200 space-y-2 mt-2">
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1">
                      <Tag className="w-3 h-3 text-rose-600" /> Atur Diskon
                    </span>
                    <div className="flex bg-slate-100 p-0.5 rounded-lg text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setSettlingDiscountType('nominal')}
                        className={`px-2 py-0.5 rounded-md transition-all ${
                          settlingDiscountType === 'nominal' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                        }`}
                      >
                        Rp (Nominal)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSettlingDiscountType('percent')}
                        className={`px-2 py-0.5 rounded-md transition-all ${
                          settlingDiscountType === 'percent' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                        }`}
                      >
                        % (Persen)
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">
                      {settlingDiscountType === 'nominal' ? 'Rp' : '%'}
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={settlingDiscountInput}
                      onChange={(e) => {
                        if (settlingDiscountType === 'nominal') {
                          setSettlingDiscountInput(formatIDR(e.target.value));
                        } else {
                          const val = e.target.value.replace(/[^0-9.]/g, '');
                          setSettlingDiscountInput(val);
                        }
                      }}
                      placeholder={settlingDiscountType === 'nominal' ? '5.000' : '10'}
                      className="w-full pl-9 pr-3 py-1.5 text-xs font-bold rounded-lg border border-slate-300 focus:border-rose-500 outline-none"
                    />
                  </div>

                  {/* Presets */}
                  <div className="flex gap-1 overflow-x-auto pb-0.5">
                    {(settlingDiscountType === 'percent'
                      ? ['5', '10', '15', '20', '50']
                      : ['2000', '5000', '10000', '15000', '20000']
                    ).map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setSettlingDiscountInput(settlingDiscountType === 'nominal' ? formatIDR(val) : val)}
                        className="px-2 py-0.5 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 rounded text-[10px] font-bold text-slate-600 shrink-0 border border-slate-200"
                      >
                        {settlingDiscountType === 'percent' ? `${val}%` : `Rp ${formatIDR(val)}`}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    placeholder="Alasan / Nama Diskon (Opsional, cth: Pelanggan Setia)..."
                    value={settlingDiscountReason}
                    onChange={(e) => setSettlingDiscountReason(e.target.value)}
                    className="w-full px-2.5 py-1 text-[11px] rounded-lg border border-slate-200 focus:border-rose-500 outline-none"
                  />

                  <div className="flex justify-end gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowSettlingDiscountInput(false)}
                      className="px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 rounded-lg"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              )}

              {/* Total Tagihan Bersih */}
              <div className="border-t border-slate-200 pt-2 flex justify-between items-center">
                <span className="text-xs sm:text-sm font-bold text-slate-700">Total Pelunasan:</span>
                <span className="text-xl sm:text-2xl font-black text-slate-900">
                  Rp. {formatIDR(settlingTotal)}
                </span>
              </div>
            </div>

            {/* Pilihan Metode Pembayaran: Tunai / QRIS */}
            <div className="space-y-3 mb-4">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Pilih Metode Pembayaran
              </label>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSettlingPaymentMethod('cash')}
                  className={`py-3 px-3 rounded-2xl border-2 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    settlingPaymentMethod === 'cash'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <Banknote className="w-4 h-4 text-emerald-600" />
                  <span>Bayar TUNAI</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSettlingPaymentMethod('qris')}
                  className={`py-3 px-3 rounded-2xl border-2 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    settlingPaymentMethod === 'qris'
                      ? 'border-rose-600 bg-rose-50 text-rose-800 shadow-sm'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <QrCode className="w-4 h-4 text-rose-600" />
                  <span>Bayar QRIS</span>
                </button>
              </div>

              {/* Bagian Input TUNAI */}
              {settlingPaymentMethod === 'cash' && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 animate-in fade-in duration-150">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                      Uang Tunai Diterima (Rp)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={settlingCashPaidInput}
                        onChange={(e) => setSettlingCashPaidInput(formatIDR(e.target.value))}
                        placeholder={formatIDR(settlingTotal)}
                        className="w-full pl-10 pr-3 py-2 bg-white border border-slate-300 focus:border-emerald-500 rounded-xl font-bold text-sm text-slate-900 outline-none"
                        autoFocus
                      />
                    </div>

                    {/* Presets Uang Pas & Pecahan */}
                    <div className="grid grid-cols-3 gap-1.5 mt-2">
                      <button
                        type="button"
                        onClick={() => setSettlingCashPaidInput(formatIDR(settlingTotal))}
                        className="px-2 py-1 bg-white hover:bg-emerald-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700"
                      >
                        Uang Pas
                      </button>
                      {[10000, 20000, 50000, 100000, Math.ceil(settlingTotal / 10000) * 10000, Math.ceil(settlingTotal / 50000) * 50000]
                        .filter((val, idx, arr) => val >= settlingTotal && arr.indexOf(val) === idx && val !== settlingTotal)
                        .sort((a, b) => a - b)
                        .slice(0, 5)
                        .map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setSettlingCashPaidInput(formatIDR(val))}
                            className="px-2 py-1 bg-white hover:bg-emerald-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700"
                          >
                            {formatIDR(val)}
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* Perhitungan Kembalian */}
                  {(() => {
                    const paid = Number(parseIDR(settlingCashPaidInput)) || 0;
                    const change = paid - settlingTotal;
                    if (!settlingCashPaidInput || paid === 0) return null;
                    if (change >= 0) {
                      return (
                        <div className="bg-emerald-100/70 border border-emerald-300 rounded-xl p-2.5 flex justify-between items-center text-xs font-bold text-emerald-900">
                          <span>Kembalian:</span>
                          <span className="text-base font-extrabold text-emerald-700">Rp. {formatIDR(change)}</span>
                        </div>
                      );
                    }
                    return (
                      <div className="bg-rose-100/70 border border-rose-300 rounded-xl p-2 flex justify-between items-center text-xs font-bold text-rose-800">
                        <span>Kurang:</span>
                        <span>-Rp. {formatIDR(Math.abs(change))}</span>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Bagian QRIS */}
              {settlingPaymentMethod === 'qris' && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-center space-y-2 animate-in fade-in duration-150">
                  <div className="w-full max-h-[220px] bg-white rounded-xl p-2 flex items-center justify-center border border-slate-200 overflow-hidden">
                    <img src="/qris.jpeg" alt="QRIS Kedai Cle & Gema" className="max-h-[200px] w-auto object-contain" />
                  </div>
                  <p className="text-xs text-slate-600 font-medium">
                    Arahkan pelanggan scan QRIS sebesar <strong className="text-slate-900 font-bold">Rp. {formatIDR(settlingTotal)}</strong>
                  </p>
                </div>
              )}
            </div>

            {/* Tombol Eksekusi Pelunasan */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setSettlingBill(null);
                  setSettlingPaymentMethod(null);
                }}
                disabled={processing}
                className="flex-1 py-2.5 px-4 rounded-xl font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 text-xs sm:text-sm"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={
                  processing ||
                  !settlingPaymentMethod ||
                  (settlingPaymentMethod === 'cash' && (Number(parseIDR(settlingCashPaidInput)) || 0) < settlingTotal)
                }
                onClick={() => {
                  if (settlingPaymentMethod === 'cash') {
                    const paid = Number(parseIDR(settlingCashPaidInput)) || settlingTotal;
                    finalizeSettlingBill('cash', paid);
                  } else if (settlingPaymentMethod === 'qris') {
                    finalizeSettlingBill('qris');
                  }
                }}
                className="flex-1 py-2.5 px-4 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm"
              >
                {processing ? 'Memproses...' : 'Konfirmasi Lunas'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: KONFIRMASI BATALKAN OPEN BILL */}
      {/* ======================================================== */}
      {billToCancel && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-6 max-w-sm w-full text-center shadow-2xl animate-in zoom-in-95 duration-200 border border-slate-100">
            <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-3">
              <Ban className="w-6 h-6" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-1">Batalkan Open Bill?</h3>
            <p className="text-xs sm:text-sm text-slate-500 mb-4 leading-relaxed">
              Tagihan <strong className="text-slate-800">{billToCancel.orderNumber}</strong> atas nama <strong className="text-slate-800">{billToCancel.customerName}</strong> senilai <strong>Rp. {formatIDR(billToCancel.totalAmount)}</strong> akan dihapus dari daftar berjalan.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBillToCancel(null)}
                disabled={processing}
                className="flex-1 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs sm:text-sm"
              >
                Kembali
              </button>
              <button
                type="button"
                onClick={handleCancelOpenBill}
                disabled={processing}
                className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm shadow-sm"
              >
                {processing ? 'Menghapus...' : 'Ya, Batalkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
