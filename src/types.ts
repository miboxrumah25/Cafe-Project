import { Timestamp } from 'firebase/firestore';

export interface CatalogItem {
  id: string;
  name: string;
  price: number;
  grabFoodPrice?: number;
  type: 'sale' | 'purchase';
  category?: 'makanan' | 'minuman';
  image?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TransactionItem {
  name: string;
  qty: number;
  price: number;
  subtotal: number;
  variant?: 'panas' | 'dingin';
  notes?: string;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  phone: string;
  ktpPhotoUrl?: string;
  salary?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Transaction {
  id: string;
  type: 'sale' | 'purchase' | 'capital_in' | 'capital_out' | 'salary';
  category?: 'Bahan Baku' | 'Operasional' | 'Modal' | 'Penarikan' | 'Gaji';
  notes?: string;
  totalAmount: number;
  paymentMethod: 'cash' | 'qris' | 'none';
  items: TransactionItem[];
  createdAt: Timestamp;
  inputDate?: Timestamp;
  customerName?: string;
  orderNumber?: string;
  orderType?: 'dine-in' | 'takeaway' | 'grabfood';
}
