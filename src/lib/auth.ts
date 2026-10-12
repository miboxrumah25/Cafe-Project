import { collection, doc, getDoc, getDocs, setDoc, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { AppUser, Employee } from '../types';

export const DEFAULT_ADMINS: AppUser[] = [
  {
    id: 'admin_ferdyagusta',
    username: 'ferdyagusta',
    password: '080908',
    name: 'Ferdy Agusta',
    role: 'admin',
  },
  {
    id: 'admin_owner',
    username: 'Owner',
    password: '29081911',
    name: 'Owner',
    role: 'admin',
  },
];

const USER_STORAGE_KEY = 'kedai_cle_active_user';

export function getActiveUser(): AppUser | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppUser;
  } catch {
    return null;
  }
}

export function setActiveUser(user: AppUser | null): void {
  try {
    if (user) {
      // Do not store plain password in active user session object
      const { password, ...safeUser } = user;
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(safeUser));
    } else {
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch (err) {
    console.error('Failed to set active user in localStorage', err);
  }
}

export function isSuperAdminFerdy(user: AppUser | null | undefined): boolean {
  if (!user) return false;
  const username = user.username?.toLowerCase() || '';
  const name = user.name?.toLowerCase() || '';
  return username === 'ferdyagusta' || name === 'ferdy agusta' || user.id === 'admin_ferdyagusta';
}

export async function verifyFerdyPassword(passwordInput: string): Promise<boolean> {
  if (!passwordInput) return false;
  const defaultAdmin = DEFAULT_ADMINS.find(u => u.username.toLowerCase() === 'ferdyagusta');
  if (defaultAdmin && defaultAdmin.password === passwordInput) {
    return true;
  }
  try {
    const adminDoc = await getDoc(doc(db, 'app_users', 'admin_ferdyagusta'));
    if (adminDoc.exists()) {
      const data = adminDoc.data();
      if (data?.password === passwordInput) {
        return true;
      }
    }
  } catch (err) {
    console.warn('Error checking admin password in Firestore:', err);
  }
  return false;
}

/**
  * Initialize default admin users in Firestore if they do not exist
  */
export async function initDefaultAdmins(): Promise<void> {
  try {
    for (const admin of DEFAULT_ADMINS) {
      const adminRef = doc(db, 'app_users', admin.id);
      const snap = await getDoc(adminRef);
      if (!snap.exists()) {
        await setDoc(adminRef, {
          username: admin.username,
          password: admin.password,
          name: admin.name,
          role: 'admin',
          createdAt: new Date(),
        });
      }
    }
  } catch (err) {
    console.warn('Could not sync default admins to Firestore:', err);
  }
}

/**
  * Fetch all selectable users for the Login Screen:
  * - Admins (ferdyagusta, Owner)
  * - Cashiers/Employees that have cashier access
  */
export async function getSelectableUsers(): Promise<AppUser[]> {
  const usersList: AppUser[] = [...DEFAULT_ADMINS];

  try {
    // Also check Firestore app_users in case custom admins or updated credentials exist
    const adminDocs = await getDocs(collection(db, 'app_users'));
    adminDocs.forEach(d => {
      const data = d.data();
      const existingIdx = usersList.findIndex(u => u.username.toLowerCase() === data.username.toLowerCase());
      if (existingIdx >= 0) {
        usersList[existingIdx] = {
          id: d.id,
          username: data.username,
          password: data.password,
          name: data.name || data.username,
          role: data.role || 'admin',
        };
      } else {
        usersList.push({
          id: d.id,
          username: data.username,
          password: data.password,
          name: data.name || data.username,
          role: (data.role as any) || 'admin',
        });
      }
    });
  } catch (err) {
    console.warn('Failed to fetch app_users from Firestore, falling back to default admins:', err);
  }

  try {
    // Fetch employees with cashier access
    const empDocs = await getDocs(collection(db, 'employees'));
    empDocs.forEach(d => {
      const emp = { id: d.id, ...d.data() } as Employee;
      if (emp.hasKasirAccess && emp.username) {
        usersList.push({
          id: `emp_${emp.id}`,
          username: emp.username,
          password: emp.password || '',
          name: emp.name,
          role: 'cashier',
          employeeId: emp.id,
        });
      }
    });
  } catch (err) {
    console.warn('Failed to fetch employees for cashier users:', err);
  }

  return usersList;
}
