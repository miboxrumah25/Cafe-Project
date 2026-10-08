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
  hasKasirAccess?: boolean;
  username?: string;
  password?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AppUser {
  id: string;
  username: string;
  password?: string;
  name: string;
  role: 'admin' | 'cashier';
  employeeId?: string;
}

export interface Transaction {
  id: string;
  type: 'sale' | 'purchase' | 'capital_in' | 'capital_out' | 'salary';
  category?: 'Bahan Baku' | 'Operasional' | 'Modal' | 'Penarikan' | 'Gaji';
  notes?: string;
  totalAmount: number;
  paymentMethod: 'cash' | 'qris' | 'none';
  cashPaid?: number;
  changeAmount?: number;
  items: TransactionItem[];
  createdAt: Timestamp;
  inputDate?: Timestamp;
  customerName?: string;
  orderNumber?: string;
  orderType?: 'dine-in' | 'takeaway' | 'grabfood'; // 'grabfood' represents Pesanan Online Aplikasi (grab, gojek, atau shopee)
}
