import { collection, getDocs, query, where, writeBatch, doc } from 'firebase/firestore';
import { db } from './firebase';
import { logActivity } from './logger';
import { format } from 'date-fns';

export type ResetOptionType =
  | 'order_only'
  | 'menu_only'
  | 'expenses_only'
  | 'transactions_only'
  | 'operational_all'
  | 'factory_reset';

export interface ResetTargetCounts {
  salesCount: number;
  menuCount: number;
  expensesCount: number;
  cashTransCount: number;
  logsCount: number;
}

/**
 * Fetch current counts for each data category to display preview
 */
export async function getResetTargetCounts(): Promise<ResetTargetCounts> {
  const counts: ResetTargetCounts = {
    salesCount: 0,
    menuCount: 0,
    expensesCount: 0,
    cashTransCount: 0,
    logsCount: 0,
  };

  try {
    // 1. Transactions breakdown
    const txSnapshot = await getDocs(collection(db, 'transactions'));
    txSnapshot.forEach(docSnap => {
      const data = docSnap.data();
      if (data.type === 'sale') {
        counts.salesCount++;
      } else if (data.type === 'purchase') {
        counts.expensesCount++;
      } else if (['capital_in', 'capital_out', 'salary'].includes(data.type)) {
        counts.cashTransCount++;
      }
    });

    // 2. Catalog menu count
    const catalogSnapshot = await getDocs(collection(db, 'catalog'));
    counts.menuCount = catalogSnapshot.size;

    // 3. Activity logs count
    const logsSnapshot = await getDocs(collection(db, 'activity_logs'));
    counts.logsCount = logsSnapshot.size;
  } catch (err) {
    console.warn('Failed to get reset target counts:', err);
  }

  return counts;
}

/**
 * Downloads a complete JSON backup of transactions, catalog, and logs
 */
export async function downloadDatabaseBackup(): Promise<void> {
  const [txSnap, catalogSnap, logsSnap] = await Promise.all([
    getDocs(collection(db, 'transactions')),
    getDocs(collection(db, 'catalog')),
    getDocs(collection(db, 'activity_logs')),
  ]);

  const transactions = txSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const catalog = catalogSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const activityLogs = logsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

  const backupPayload = {
    appName: 'Kedai Cle & Gema POS',
    exportDate: new Date().toISOString(),
    exportFormatted: format(new Date(), 'dd MMMM yyyy, HH:mm:ss'),
    exportedBy: 'Ferdy Agusta (Super Admin)',
    statistics: {
      totalTransactions: transactions.length,
      totalMenuItems: catalog.length,
      totalActivityLogs: activityLogs.length,
    },
    data: {
      transactions,
      catalog,
      activityLogs,
    },
  };

  const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(backupPayload, null, 2))}`;
  const downloadAnchor = document.createElement('a');
  const filename = `backup_kedai_cle_${format(new Date(), 'yyyy-MM-dd_HHmm')}.json`;
  
  downloadAnchor.setAttribute('href', jsonString);
  downloadAnchor.setAttribute('download', filename);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

/**
 * Helper to delete a list of document IDs from a collection in batches of 400
 */
async function deleteDocumentsInBatches(
  collectionName: string,
  docIds: string[],
  onProgress?: (progressText: string) => void
): Promise<number> {
  const BATCH_SIZE = 400;
  let deletedCount = 0;

  for (let i = 0; i < docIds.length; i += BATCH_SIZE) {
    const chunk = docIds.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);

    chunk.forEach(id => {
      const docRef = doc(db, collectionName, id);
      batch.delete(docRef);
    });

    await batch.commit();
    deletedCount += chunk.length;

    if (onProgress) {
      onProgress(`Menghapus ${collectionName}: ${deletedCount} / ${docIds.length} data...`);
    }
  }

  return deletedCount;
}

/**
 * Execute the selected reset option safely
 */
export async function executeReset(
  type: ResetOptionType,
  onProgress?: (msg: string) => void
): Promise<{ success: boolean; deletedCount: number; message: string }> {
  try {
    if (onProgress) onProgress('Menyiapkan dan memindai data...');

    let deletedCount = 0;
    let successMessage = '';

    switch (type) {
      case 'order_only': {
        // Reset Riwayat Order saja (type == 'sale')
        const q = query(collection(db, 'transactions'), where('type', '==', 'sale'));
        const snap = await getDocs(q);
        const ids = snap.docs.map(d => d.id);
        
        if (ids.length > 0) {
          deletedCount = await deleteDocumentsInBatches('transactions', ids, onProgress);
        }

        successMessage = `Berhasil mereset Riwayat Order. Sebanyak ${deletedCount} data pesanan penjualan telah dihapus. Menu dan laporan pengeluaran tetap aman.`;

        await logActivity({
          action: 'TRANSACTION_DELETE',
          category: 'transaksi',
          description: `Super Admin Ferdy Agusta mereset Riwayat Order (${deletedCount} pesanan penjualan dihapus)`,
          details: { resetType: 'order_only', deletedCount },
          customUser: { name: 'Ferdy Agusta', role: 'admin', username: 'ferdyagusta' },
        });
        break;
      }

      case 'menu_only': {
        // Reset Menu saja (semua menu di catalog dikosongkan)
        const snap = await getDocs(collection(db, 'catalog'));
        const ids = snap.docs.map(d => d.id);

        if (ids.length > 0) {
          deletedCount = await deleteDocumentsInBatches('catalog', ids, onProgress);
        }

        successMessage = `Berhasil mengosongkan seluruh Menu Katalog. Sebanyak ${deletedCount} menu telah dihapus. Riwayat penjualan & transaksi tetap aman.`;

        await logActivity({
          action: 'CATALOG_DELETE',
          category: 'katalog',
          description: `Super Admin Ferdy Agusta mereset Katalog Menu (${deletedCount} menu dikosongkan)`,
          details: { resetType: 'menu_only', deletedCount },
          customUser: { name: 'Ferdy Agusta', role: 'admin', username: 'ferdyagusta' },
        });
        break;
      }

      case 'expenses_only': {
        // Reset Pengeluaran saja (type == 'purchase')
        const q = query(collection(db, 'transactions'), where('type', '==', 'purchase'));
        const snap = await getDocs(q);
        const ids = snap.docs.map(d => d.id);

        if (ids.length > 0) {
          deletedCount = await deleteDocumentsInBatches('transactions', ids, onProgress);
        }

        successMessage = `Berhasil mereset data Pengeluaran. Sebanyak ${deletedCount} catatan belanja/operasional telah dihapus. Penjualan & Kas Modal tetap aman.`;

        await logActivity({
          action: 'EXPENSE_DELETE',
          category: 'pengeluaran',
          description: `Super Admin Ferdy Agusta mereset Pengeluaran (${deletedCount} transaksi pengeluaran dihapus)`,
          details: { resetType: 'expenses_only', deletedCount },
          customUser: { name: 'Ferdy Agusta', role: 'admin', username: 'ferdyagusta' },
        });
        break;
      }

      case 'transactions_only': {
        // Reset Transaksi Kas & Modal saja (type in capital_in, capital_out, salary)
        const snap = await getDocs(collection(db, 'transactions'));
        const ids = snap.docs
          .filter(d => {
            const data = d.data();
            return ['capital_in', 'capital_out', 'salary'].includes(data.type);
          })
          .map(d => d.id);

        if (ids.length > 0) {
          deletedCount = await deleteDocumentsInBatches('transactions', ids, onProgress);
        }

        successMessage = `Berhasil mereset Transaksi Kas & Modal. Sebanyak ${deletedCount} transaksi kas/gaji telah dihapus. Riwayat order & pengeluaran tetap aman.`;

        await logActivity({
          action: 'CAPITAL_TRANSACTION',
          category: 'transaksi',
          description: `Super Admin Ferdy Agusta mereset Transaksi Kas & Modal (${deletedCount} transaksi dihapus)`,
          details: { resetType: 'transactions_only', deletedCount },
          customUser: { name: 'Ferdy Agusta', role: 'admin', username: 'ferdyagusta' },
        });
        break;
      }

      case 'operational_all': {
        // Reset Semua Data Operasional KECUALI Menu (penjualan, pengeluaran, kas, log aktivitas)
        // Catalog KECUALI/TETAP AMAN!
        const txSnap = await getDocs(collection(db, 'transactions'));
        const txIds = txSnap.docs.map(d => d.id);

        let txDeleted = 0;
        if (txIds.length > 0) {
          txDeleted = await deleteDocumentsInBatches('transactions', txIds, onProgress);
        }

        const logsSnap = await getDocs(collection(db, 'activity_logs'));
        const logIds = logsSnap.docs.map(d => d.id);

        let logsDeleted = 0;
        if (logIds.length > 0) {
          logsDeleted = await deleteDocumentsInBatches('activity_logs', logIds, onProgress);
        }

        deletedCount = txDeleted + logsDeleted;
        successMessage = `Berhasil mereset seluruh data operasional (${txDeleted} transaksi & ${logsDeleted} log dibersihkan). DAFTAR MENU KATALOG TETAP UTUH & AMAN!`;

        // Create 1 fresh log acknowledging the reset
        await logActivity({
          action: 'TRANSACTION_DELETE',
          category: 'transaksi',
          description: `Super Admin Ferdy Agusta mereset semua data operasional (Katalog Menu tetap aman). Total ${deletedCount} data dibersihkan.`,
          details: { resetType: 'operational_all', txDeleted, logsDeleted },
          customUser: { name: 'Ferdy Agusta', role: 'admin', username: 'ferdyagusta' },
        });
        break;
      }

      case 'factory_reset': {
        // Reset Total Semuanya (termasuk menu)
        const txSnap = await getDocs(collection(db, 'transactions'));
        const txIds = txSnap.docs.map(d => d.id);
        const txDeleted = txIds.length > 0 ? await deleteDocumentsInBatches('transactions', txIds, onProgress) : 0;

        const catSnap = await getDocs(collection(db, 'catalog'));
        const catIds = catSnap.docs.map(d => d.id);
        const catDeleted = catIds.length > 0 ? await deleteDocumentsInBatches('catalog', catIds, onProgress) : 0;

        const logsSnap = await getDocs(collection(db, 'activity_logs'));
        const logIds = logsSnap.docs.map(d => d.id);
        const logsDeleted = logIds.length > 0 ? await deleteDocumentsInBatches('activity_logs', logIds, onProgress) : 0;

        deletedCount = txDeleted + catDeleted + logsDeleted;
        successMessage = `Berhasil melakukan Reset Total. Seluruh ${deletedCount} data transaksi, menu katalog, dan log telah dibersihkan seperti aplikasi baru.`;

        await logActivity({
          action: 'TRANSACTION_DELETE',
          category: 'transaksi',
          description: `Super Admin Ferdy Agusta melakukan Reset Total Sistem (${deletedCount} total data dibersihkan)`,
          details: { resetType: 'factory_reset', txDeleted, catDeleted, logsDeleted },
          customUser: { name: 'Ferdy Agusta', role: 'admin', username: 'ferdyagusta' },
        });
        break;
      }
    }

    return {
      success: true,
      deletedCount,
      message: successMessage,
    };
  } catch (error) {
    console.error('Error executing database reset:', error);
    return {
      success: false,
      deletedCount: 0,
      message: error instanceof Error ? error.message : 'Terjadi kesalahan sistem saat mereset data.',
    };
  }
}
