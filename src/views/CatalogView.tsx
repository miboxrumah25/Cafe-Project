import React, { useState, useEffect } from 'react';
import { collection, query, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { CatalogItem, FoodSubCategory } from '../types';
import { Plus, Edit2, Trash2, X, Check, AlertTriangle } from 'lucide-react';
import { formatIDR, parseIDR } from '../lib/format';
import { logActivity } from '../lib/logger';
import { FOOD_SUBCATEGORIES, getFoodSubCategory } from '../lib/categories';

export function CatalogView({ isAdmin = false }: { isAdmin?: boolean }) {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [grabFoodPrice, setGrabFoodPrice] = useState('');
  const [type] = useState<'sale'>('sale');
  const [category, setCategory] = useState<'makanan' | 'minuman'>('makanan');
  const [subCategory, setSubCategory] = useState<FoodSubCategory>('ANEKA NASI');
  const [catalogFilter, setCatalogFilter] = useState<string>('ALL');

  const [image, setImage] = useState<string>('');

  // Item to delete for custom modal (avoids window.confirm blocking or failure in iframes)
  const [itemToDelete, setItemToDelete] = useState<CatalogItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'catalog'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: CatalogItem[] = [];
      snapshot.forEach(doc => {
        fetched.push({ id: doc.id, ...doc.data() } as CatalogItem);
      });
      // Sort by name
      fetched.sort((a, b) => a.name.localeCompare(b.name));
      setItems(fetched);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'catalog');
    });
    return () => unsubscribe();
  }, []);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = parseFloat(parseIDR(price));
    const parsedGrabFoodPrice = grabFoodPrice ? parseFloat(parseIDR(grabFoodPrice)) : 0;
    if (!name || isNaN(parsedPrice)) return;

    try {
      const payload: Record<string, any> = {
        name,
        price: parsedPrice,
        ...(grabFoodPrice ? { grabFoodPrice: parsedGrabFoodPrice } : {}),
        type: 'sale',
        category,
        image,
        updatedAt: serverTimestamp(),
      };
      if (category === 'makanan') {
        payload.subCategory = subCategory;
      }

      if (editingId) {
        await updateDoc(doc(db, 'catalog', editingId), payload);
      } else {
        await addDoc(collection(db, 'catalog'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }

      logActivity({
        action: editingId ? 'CATALOG_UPDATE' : 'CATALOG_CREATE',
        category: 'katalog',
        description: `${editingId ? 'Memperbarui' : 'Menambahkan'} menu "${name}" kategori ${category === 'makanan' ? subCategory : 'Minuman'} (Harga: Rp. ${formatIDR(parsedPrice)}${grabFoodPrice ? `, Grab/Gojek: Rp. ${formatIDR(parsedGrabFoodPrice)}` : ''})`,
        details: { name, category, subCategory: category === 'makanan' ? subCategory : undefined, price: parsedPrice }
      });

      resetForm();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'catalog');
    }
  };

  const handleEdit = (item: CatalogItem) => {
    setName(item.name);
    setPrice(formatIDR(item.price));
    setGrabFoodPrice(item.grabFoodPrice ? formatIDR(item.grabFoodPrice) : '');
    const cat = item.category || 'makanan';
    setCategory(cat);
    if (cat === 'makanan') {
      setSubCategory((item.subCategory as FoodSubCategory) || getFoodSubCategory(item.name));
    }
    setImage(item.image || '');
    setEditingId(item.id);
    setShowForm(true);
  };

  const promptDelete = (item: CatalogItem) => {
    setItemToDelete(item);
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'catalog', itemToDelete.id));
      logActivity({
        action: 'CATALOG_DELETE',
        category: 'katalog',
        description: `Menghapus menu "${itemToDelete.name || itemToDelete.id}" dari katalog`,
        details: { name: itemToDelete.name }
      });
      setItemToDelete(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `catalog/${itemToDelete.id}`);
    } finally {
      setDeleting(false);
    }
  };

  const resetForm = () => {
    setName('');
    setPrice('');
    setGrabFoodPrice('');
    setCategory('makanan');
    setSubCategory('ANEKA NASI');
    setImage('');
    setEditingId(null);
    setShowForm(false);
  };

  return (
    <div className="p-3.5 sm:p-6 md:p-8 max-w-5xl w-full mx-auto overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 md:mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Katalog Menu</h1>
          <p className="text-slate-500 mt-1 text-sm sm:text-base">Kelola menu penjualan dan daftar belanjaan rutin.</p>
        </div>
        {isAdmin && !showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="bg-amber-500 hover:bg-amber-600 text-white px-4 sm:px-5 py-2.5 rounded-xl font-medium flex items-center justify-center gap-2 transition-colors shadow-sm text-sm sm:text-base self-start sm:self-auto"
          >
            <Plus className="w-5 h-5" />
            Tambah Barang
          </button>
        )}
      </div>

      {isAdmin && showForm && (
        <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 mb-8">
          <div className="flex items-center justify-between mb-4 sm:mb-6">
            <h2 className="text-lg sm:text-xl font-bold text-slate-800">{editingId ? 'Edit Barang' : 'Tambah Barang Baru'}</h2>
            <button onClick={resetForm} className="text-slate-400 hover:text-slate-600 p-1">
              <X className="w-6 h-6" />
            </button>
          </div>
          <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div className="sm:col-span-2 md:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">Nama Barang</label>
              <input
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full px-4 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all text-sm sm:text-base"
                placeholder="Misal: Kopi Susu Aren"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Harga (Rp)</label>
              <input
                type="text"
                required
                value={price}
                onChange={e => setPrice(formatIDR(e.target.value))}
                className="w-full px-4 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all text-sm sm:text-base"
                placeholder="25.000"
              />
            </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Harga Pesanan Online Aplikasi (Grab/Gojek/Shopee) (Rp)</label>
                <input
                  type="text"
                  value={grabFoodPrice}
                  onChange={e => setGrabFoodPrice(formatIDR(e.target.value))}
                  className="w-full px-4 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all text-sm sm:text-base"
                  placeholder="Opsional (misal: 30.000)"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Kategori Utama</label>
                <select
                  value={category}
                  onChange={e => setCategory(e.target.value as 'makanan' | 'minuman')}
                  className="w-full px-4 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all bg-white text-sm sm:text-base"
                >
                  <option value="makanan">Makanan</option>
                  <option value="minuman">Minuman</option>
                </select>
              </div>
              {category === 'makanan' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Subkategori Makanan</label>
                  <select
                    value={subCategory}
                    onChange={e => setSubCategory(e.target.value as FoodSubCategory)}
                    className="w-full px-4 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all bg-white text-sm sm:text-base font-medium text-slate-800"
                  >
                    {FOOD_SUBCATEGORIES.map(sub => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="sm:col-span-2 md:col-span-4">
                <label className="block text-sm font-medium text-slate-700 mb-1">Foto Menu (Opsional)</label>
                <div className="flex items-center gap-4">
                  {image && (
                    <img src={image} alt="Preview" className="w-16 h-16 object-cover rounded-lg border border-slate-200" />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-amber-50 file:text-amber-700 hover:file:bg-amber-100 transition-all"
                  />
                </div>
              </div>
            <div className="sm:col-span-2 md:col-span-4 flex justify-end mt-2">
              <button
                type="submit"
                className="w-full sm:w-auto bg-slate-900 text-white px-6 py-2.5 rounded-xl font-medium flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors text-sm sm:text-base"
              >
                <Check className="w-5 h-5" />
                Simpan Barang
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filter Kategori Menu */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-4 scrollbar-none">
        <button
          onClick={() => setCatalogFilter('ALL')}
          className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
            catalogFilter === 'ALL'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          Semua ({items.filter(i => i.type === 'sale').length})
        </button>
        {FOOD_SUBCATEGORIES.map(sub => {
          const count = items.filter(i => (i.category === 'makanan' || !i.category) && (i.subCategory === sub || getFoodSubCategory(i.name) === sub)).length;
          return (
            <button
              key={sub}
              onClick={() => setCatalogFilter(sub)}
              className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
                catalogFilter === sub
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              {sub} ({count})
            </button>
          );
        })}
        <button
          onClick={() => setCatalogFilter('MINUMAN')}
          className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
            catalogFilter === 'MINUMAN'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          Minuman ({items.filter(i => i.category === 'minuman').length})
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400 animate-pulse">Memuat katalog...</div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          {items.filter(i => {
            if (i.type !== 'sale') return false;
            if (catalogFilter === 'ALL') return true;
            if (catalogFilter === 'MINUMAN') return i.category === 'minuman';
            return (i.category === 'makanan' || !i.category) && (i.subCategory === catalogFilter || getFoodSubCategory(i.name) === catalogFilter);
          }).length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">Tidak ada menu pada kategori ini.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items
                .filter(i => {
                  if (i.type !== 'sale') return false;
                  if (catalogFilter === 'ALL') return true;
                  if (catalogFilter === 'MINUMAN') return i.category === 'minuman';
                  return (i.category === 'makanan' || !i.category) && (i.subCategory === catalogFilter || getFoodSubCategory(i.name) === catalogFilter);
                })
                .map(item => {
                  const isFood = item.category === 'makanan' || !item.category;
                  const itemSub = isFood ? (item.subCategory || getFoodSubCategory(item.name)) : null;

                  return (
                    <li key={item.id} className="p-3.5 sm:p-4 hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group">
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        {item.image ? (
                          <img src={item.image} alt={item.name} className="w-12 h-12 rounded-lg object-cover border border-slate-200 bg-white shrink-0" />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                            <span className="text-slate-300 text-[10px] font-medium">No pic</span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 flex flex-wrap items-center gap-1.5 leading-snug">
                            <span>{item.name}</span>
                            {isFood ? (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/60">
                                {itemSub}
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200/60">
                                Minuman
                              </span>
                            )}
                          </div>
                          <div className="text-emerald-600 font-semibold text-xs sm:text-sm mt-0.5 flex flex-wrap items-center gap-2">
                            <span>Rp. {formatIDR(item.price)}</span>
                            {item.grabFoodPrice ? <span className="text-[11px] text-orange-600 font-bold bg-orange-100 px-1.5 py-0.5 rounded">Online App: Rp. {formatIDR(item.grabFoodPrice)}</span> : null}
                          </div>
                        </div>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center justify-end gap-2 opacity-100 transition-opacity self-end sm:self-auto shrink-0">
                          <button 
                            onClick={() => handleEdit(item)} 
                            title="Edit Menu"
                            className="p-2 text-slate-500 hover:text-amber-600 bg-white rounded-xl border border-slate-200 shadow-xs transition-all hover:bg-amber-50 active:scale-95"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => promptDelete(item)} 
                            title="Hapus Menu"
                            className="p-2 text-slate-500 hover:text-rose-600 bg-white rounded-xl border border-slate-200 shadow-xs transition-all hover:bg-rose-50 active:scale-95"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
            </ul>
          )}
        </div>
      )}

      {/* Modal Konfirmasi Hapus Menu (In-app, tanpa blokir popup browser/iframe) */}
      {itemToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-sm w-full max-h-[90vh] overflow-y-auto text-center shadow-2xl animate-in zoom-in-95 duration-200 border border-slate-100">
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-3 sm:mb-4">
              <AlertTriangle className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-1.5">Hapus Menu?</h3>
            <p className="text-slate-600 mb-5 sm:mb-6 text-xs sm:text-sm leading-relaxed">
              Apakah Anda yakin ingin menghapus menu <strong className="text-slate-900 font-bold">"{itemToDelete.name}"</strong> dari katalog? Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex gap-2.5 sm:gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setItemToDelete(null)}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors text-xs sm:text-sm"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 transition-colors text-xs sm:text-sm shadow-xs"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
