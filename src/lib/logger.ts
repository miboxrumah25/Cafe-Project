import { collection, addDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from './firebase';
import { LogAction, LogCategory } from '../types';
import { getActiveUser } from './auth';

export async function logActivity(params: {
  action: LogAction;
  category: LogCategory;
  description: string;
  details?: Record<string, any>;
  customUser?: { name: string; role: 'admin' | 'cashier'; username?: string };
}): Promise<void> {
  try {
    const currentUser = params.customUser || getActiveUser();
    const logData = {
      action: params.action,
      category: params.category,
      description: params.description,
      userName: currentUser?.name || 'Sistem',
      userRole: currentUser?.role || 'cashier',
      userId: currentUser?.username || currentUser?.name || 'system',
      details: params.details || {},
      createdAt: serverTimestamp(),
    };
    await addDoc(collection(db, 'activity_logs'), logData);
  } catch (err) {
    // Non-blocking logger to ensure business operations succeed even if logging fails
    console.warn('Failed to record activity log:', err);
  }
}
