import React, { useState, useEffect, useRef } from 'react';
import { collection, query, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Employee } from '../types';
import { Users, Plus, Edit2, Trash2, X, Check, Image as ImageIcon, Phone, DollarSign, ShoppingCart, KeyRound, Lock, Eye, EyeOff, AlertTriangle } from 'lucide-react';
import { formatIDR, parseIDR } from '../lib/format';
import { logActivity } from '../lib/logger';

export function EmployeesView({ isAdmin }: { isAdmin: boolean }) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [phone, setPhone] = useState('');
  const [ktpPhotoUrl, setKtpPhotoUrl] = useState('');
  const [salary, setSalary] = useState('');
  const [hasKasirAccess, setHasKasirAccess] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showKasirPassword, setShowKasirPassword] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  
  // Custom modal state for employee deletion (replaces window.confirm)
  const [empToDelete, setEmpToDelete] = useState<Employee | null>(null);
  const [deletingEmp, setDeletingEmp] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const q = query(collection(db, 'employees'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: Employee[] = [];
      snapshot.forEach(doc => {
        fetched.push({ id: doc.id, ...doc.data() } as Employee);
      });
      setEmployees(fetched);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'employees');
    });

    return () => unsubscribe();
  }, []);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        
        // compress
        const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        setKtpPhotoUrl(dataUrl);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name || !role) return;

    if (hasKasirAccess) {
      if (!username.trim()) {
        setFormError('Username kasir wajib diisi jika akses kasir diaktifkan!');
        return;
      }
      if (!password.trim()) {
        setFormError('Password kasir wajib diisi jika akses kasir diaktifkan!');
        return;
      }
    }

    setProcessing(true);
    const parsedSalary = parseIDR(salary);
    
    try {
      const payload: any = {
        name,
        role,
        phone,
        ktpPhotoUrl,
        salary: parsedSalary,
        hasKasirAccess: !!hasKasirAccess,
        username: hasKasirAccess ? username.trim().toLowerCase() : '',
        password: hasKasirAccess ? password.trim() : '',
        updatedAt: serverTimestamp(),
      };

      if (editingId) {
        await updateDoc(doc(db, 'employees', editingId), payload);
        logActivity({
          action: 'EMPLOYEE_UPDATE',
          category: 'karyawan',
          description: `Memperbarui data karyawan: "${name}" (Posisi: ${role}${hasKasirAccess ? ', Akses Kasir Aktif' : ''})`,
          details: { name, role, hasKasirAccess, username: hasKasirAccess ? username : null }
        });
      } else {
        await addDoc(collection(db, 'employees'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        logActivity({
          action: 'EMPLOYEE_CREATE',
          category: 'karyawan',
          description: `Menambahkan karyawan baru: "${name}" (Posisi: ${role}${hasKasirAccess ? `, Username: ${username}` : ''})`,
          details: { name, role, hasKasirAccess, username: hasKasirAccess ? username : null }
        });
      }
      resetForm();
    } catch (error) {
      handleFirestoreError(error, editingId ? OperationType.UPDATE : OperationType.CREATE, 'employees');
    } finally {
      setProcessing(false);
    }
  };

  const handleEdit = (item: Employee) => {
    setName(item.name);
    setRole(item.role);
    setPhone(item.phone || '');
    setKtpPhotoUrl(item.ktpPhotoUrl || '');
    setSalary(item.salary ? formatIDR(item.salary) : '');
    setHasKasirAccess(!!item.hasKasirAccess);
    setUsername(item.username || '');
    setPassword(item.password || '');
    setEditingId(item.id);
    setShowForm(true);
  };

  const promptDelete = (item: Employee) => {
    setEmpToDelete(item);
  };

  const confirmDelete = async () => {
    if (!empToDelete) return;
    setDeletingEmp(true);
    try {
      await deleteDoc(doc(db, 'employees', empToDelete.id));
      logActivity({
        action: 'EMPLOYEE_DELETE',
        category: 'karyawan',
        description: `Menghapus karyawan: "${empToDelete.name || empToDelete.id}" (Posisi: ${empToDelete.role || '-'})`,
        details: { name: empToDelete.name, role: empToDelete.role }
      });
      setEmpToDelete(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `employees/${empToDelete.id}`);
    } finally {
      setDeletingEmp(false);
    }
  };

  const resetForm = () => {
    setName('');
    setRole('');
    setPhone('');
    setKtpPhotoUrl('');
    setSalary('');
    setHasKasirAccess(false);
    setUsername('');
    setPassword('');
    setShowKasirPassword(false);
    setFormError(null);
    setEditingId(null);
    setShowForm(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  if (!isAdmin) {
    return (
      <div className="p-8 text-center text-slate-500">
        Anda tidak memiliki akses ke halaman ini.
      </div>
    );
  }

  return (
    <div className="p-3.5 sm:p-6 md:p-8 max-w-5xl w-full mx-auto overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 md:mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Data Karyawan</h1>
          <p className="text-slate-500 mt-1 text-sm sm:text-base">Kelola daftar karyawan, tugas, dan detail kontak.</p>
        </div>
        {!showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="bg-amber-500 hover:bg-amber-600 text-white px-4 sm:px-5 py-2.5 rounded-xl font-medium flex items-center justify-center gap-2 transition-colors shadow-sm text-sm sm:text-base self-start sm:self-auto"
          >
            <Plus className="w-5 h-5" />
            Tambah Karyawan
          </button>
        )}
      </div>

      {showForm && (
        <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 mb-8">
          <div className="flex items-center justify-between mb-4 sm:mb-6">
            <h2 className="text-lg sm:text-xl font-bold text-slate-800">{editingId ? 'Edit Karyawan' : 'Tambah Karyawan Baru'}</h2>
            <button onClick={resetForm} className="text-slate-400 hover:text-slate-600 p-1">
              <X className="w-6 h-6" />
            </button>
          </div>
          
          <form onSubmit={handleSave} className="space-y-4">
            {formError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0 text-rose-500" />
                <span>{formError}</span>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nama Karyawan</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all text-sm sm:text-base"
                  placeholder="Nama Lengkap"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Tugas / Jabatan</label>
                <input
                  type="text"
                  required
                  value={role}
                  onChange={e => setRole(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all text-sm sm:text-base"
                  placeholder="Misal: Barista, Kasir"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">No. WhatsApp / Telepon</label>
                <input
                  type="text"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all text-sm sm:text-base"
                  placeholder="Misal: 08123456789"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Gaji (Rp)</label>
                <input
                  type="text"
                  value={salary}
                  onChange={e => setSalary(formatIDR(e.target.value))}
                  className="w-full px-4 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all text-sm sm:text-base"
                  placeholder="Misal: 3.000.000"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Foto KTP (Opsional)</label>
                <input
                  type="file"
                  accept="image/*"
                  ref={fileInputRef}
                  onChange={handleImageUpload}
                  className="w-full px-4 py-1.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all text-sm sm:text-base file:mr-4 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-amber-50 file:text-amber-700 hover:file:bg-amber-100"
                />
              </div>

              {/* Cashier Access Section */}
              <div className="md:col-span-2 p-4 bg-amber-50/70 rounded-2xl border border-amber-200">
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="hasKasirAccess"
                    checked={hasKasirAccess}
                    onChange={(e) => setHasKasirAccess(e.target.checked)}
                    className="mt-1 w-5 h-5 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                  />
                  <div className="flex-1">
                    <label htmlFor="hasKasirAccess" className="font-bold text-slate-800 text-sm cursor-pointer flex items-center gap-1.5">
                      <ShoppingCart className="w-4 h-4 text-amber-600" />
                      <span>Beri Akses Akun Kasir (POS)</span>
                    </label>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Jika dicentang, karyawan ini dapat login ke aplikasi untuk menerima pesanan (hanya menu Kasir).
                    </p>

                    {hasKasirAccess && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 pt-3 border-t border-amber-200/80 animate-in fade-in duration-150">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Username Kasir <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            required={hasKasirAccess}
                            value={username}
                            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                            placeholder="misal: budi, kasir1"
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none text-sm font-mono bg-white"
                          />
                          <p className="text-[10px] text-slate-400 mt-1">Huruf kecil tanpa spasi.</p>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Password / PIN Kasir <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type={showKasirPassword ? 'text' : 'password'}
                              required={hasKasirAccess}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="misal: 1234 atau kata sandi"
                              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none text-sm bg-white pr-10"
                            />
                            <button
                              type="button"
                              onClick={() => setShowKasirPassword(!showKasirPassword)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                            >
                              {showKasirPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
            
            {ktpPhotoUrl && (
              <div className="mt-4">
                <p className="text-sm font-medium text-slate-700 mb-2">Preview KTP:</p>
                <img src={ktpPhotoUrl} alt="Preview KTP" className="h-32 object-contain rounded-lg border border-slate-200" />
              </div>
            )}
            
            <div className="flex justify-end mt-4">
              <button
                type="submit"
                disabled={processing}
                className="w-full sm:w-auto bg-slate-900 text-white px-6 py-2.5 rounded-xl font-medium flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors text-sm sm:text-base disabled:opacity-50"
              >
                <Check className="w-5 h-5" />
                {processing ? 'Menyimpan...' : 'Simpan Karyawan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-slate-400 animate-pulse">Memuat data karyawan...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {employees.length === 0 ? (
            <div className="col-span-full p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-500 text-sm">
              Belum ada data karyawan.
            </div>
          ) : (
            employees.map(employee => (
              <div key={employee.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 flex flex-col group">
                <div className="flex justify-between items-start mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center shrink-0">
                      <Users className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 text-lg leading-tight">{employee.name}</h3>
                      <p className="text-slate-500 text-sm font-medium">{employee.role}</p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button 
                      onClick={() => handleEdit(employee)} 
                      title="Edit Karyawan"
                      className="p-1.5 text-slate-400 hover:text-amber-600 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => promptDelete(employee)} 
                      title="Hapus Karyawan"
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                
                <div className="space-y-2 mt-2">
                  {employee.phone && (
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      <Phone className="w-4 h-4 text-slate-400" />
                      <a href={`https://wa.me/${employee.phone.replace(/[^0-9]/g, '')}`} target="_blank" rel="noreferrer" className="hover:text-emerald-600 transition-colors">
                        {employee.phone}
                      </a>
                    </div>
                  )}
                  {employee.salary !== undefined && (
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      <DollarSign className="w-4 h-4 text-slate-400" />
                      <span className="font-medium">Rp. {formatIDR(employee.salary)}</span>
                    </div>
                  )}
                  {employee.ktpPhotoUrl ? (
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      <ImageIcon className="w-4 h-4 text-slate-400" />
                      <a href={employee.ktpPhotoUrl} target="_blank" rel="noreferrer" className="text-amber-600 hover:underline">
                        Lihat KTP
                      </a>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-slate-400">
                      <ImageIcon className="w-4 h-4" />
                      <span>Tidak ada foto KTP</span>
                    </div>
                  )}

                  {/* Cashier Access Status Badge */}
                  <div className="pt-2.5 mt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium flex items-center gap-1">
                      <ShoppingCart className="w-3.5 h-3.5 text-slate-400" />
                      <span>Akses Kasir:</span>
                    </span>
                    {employee.hasKasirAccess && employee.username ? (
                      <span className="font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg flex items-center gap-1">
                        <span>Aktif (@{employee.username})</span>
                      </span>
                    ) : (
                      <span className="text-slate-400 bg-slate-100 px-2 py-0.5 rounded-lg">
                        Tidak Aktif
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal Konfirmasi Hapus Karyawan (In-app) */}
      {empToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-sm w-full max-h-[90vh] overflow-y-auto text-center shadow-2xl animate-in zoom-in-95 duration-200 border border-slate-100">
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-3 sm:mb-4">
              <AlertTriangle className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-1.5">Hapus Karyawan?</h3>
            <p className="text-slate-600 mb-5 sm:mb-6 text-xs sm:text-sm leading-relaxed">
              Apakah Anda yakin ingin menghapus data karyawan <strong className="text-slate-900 font-bold">"{empToDelete.name}"</strong>? Akun login kasir yang terhubung juga akan dinonaktifkan.
            </p>
            <div className="flex gap-2.5 sm:gap-3">
              <button
                type="button"
                disabled={deletingEmp}
                onClick={() => setEmpToDelete(null)}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors text-xs sm:text-sm"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingEmp}
                onClick={confirmDelete}
                className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 transition-colors text-xs sm:text-sm shadow-xs"
              >
                {deletingEmp ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
