import { Timestamp } from 'firebase/firestore';

export type FoodSubCategory = 
  | 'BUBUR & KUPAT'
  | 'ANEKA NASI'
  | 'ANEKA MIE'
  | 'ANEKA BASO'
  | 'ANEKA CEMILAN';

export interface CatalogItem {
  id: string;
  name: string;
  price: number;
  grabFoodPrice?: number;
  type: 'sale' | 'purchase';
  category?: 'makanan' | 'minuman';
  subCategory?: FoodSubCategory | string;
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
  subtotal?: number;
  discountAmount?: number;
  discountType?: 'nominal' | 'percent';
  discountValue?: number;
  discountReason?: string;
  totalAmount: number;
  paymentMethod: 'cash' | 'qris' | 'none';
  cashPaid?: number;
  changeAmount?: number;
  items: TransactionItem[];
  createdAt: Timestamp;
  inputDate?: Timestamp;
  customerName?: string;
  tableNumber?: string;
  orderNumber?: string;
  orderType?: 'dine-in' | 'takeaway' | 'grabfood'; // 'grabfood' represents Pesanan Online Aplikasi (grab, gojek, atau shopee)
  billType?: 'close_bill' | 'open_bill';
  isBackdate?: boolean;
  backdateReason?: string;
  actualCreatedAt?: Timestamp;
  inputBy?: string;
}

export interface OpenBillItem extends TransactionItem {
  printedToKitchen?: boolean;
}

export interface OpenBill {
  id: string;
  orderNumber: string;
  orderType: 'dine-in' | 'takeaway' | 'grabfood';
  customerName: string;
  tableNumber?: string;
  items: OpenBillItem[];
  subtotal: number;
  discountAmount?: number;
  discountType?: 'nominal' | 'percent';
  discountValue?: number;
  discountReason?: string;
  totalAmount: number;
  status: 'open' | 'paid' | 'cancelled';
  createdAt: Timestamp;
  updatedAt?: Timestamp;
  openedBy?: string;
  notes?: string;
}

export type LogAction = 
  | 'TRANSACTION_CREATE'
  | 'BACKDATE_TRANSACTION_CREATE'
  | 'TRANSACTION_EDIT'
  | 'TRANSACTION_DELETE'
  | 'TRANSACTION_PRINT'
  | 'OPEN_BILL_CREATE'
  | 'OPEN_BILL_UPDATE'
  | 'OPEN_BILL_CANCEL'
  | 'OPEN_BILL_PAY'
  | 'CASH_DRAWER_OPEN'
  | 'EXPENSE_CREATE'
  | 'EXPENSE_DELETE'
  | 'CAPITAL_TRANSACTION'
  | 'CATALOG_CREATE'
  | 'CATALOG_UPDATE'
  | 'CATALOG_DELETE'
  | 'LOGIN'
  | 'EMPLOYEE_CREATE'
  | 'EMPLOYEE_UPDATE'
  | 'EMPLOYEE_DELETE';

export type LogCategory = 'transaksi' | 'pengeluaran' | 'katalog' | 'karyawan' | 'autentikasi';

export interface ActivityLog {
  id: string;
  action: LogAction;
  category: LogCategory;
  description: string;
  userId?: string;
  userName: string;
  userRole: 'admin' | 'cashier';
  details?: Record<string, any>;
  createdAt: Timestamp;
}
