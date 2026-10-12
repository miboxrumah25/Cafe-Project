import React, { useState } from 'react';
import { 
  Coffee, 
  ShoppingCart, 
  Receipt, 
  BarChart3, 
  LogOut,
  Package,
  Home,
  History,
  Wallet,
  Menu,
  X,
  Users,
  ShieldCheck,
  UserCheck,
  ClipboardList,
  RotateCcw
} from 'lucide-react';
import { AppUser } from '../types';
import { isSuperAdminFerdy } from '../lib/auth';
import { PwaInstallButton } from './PwaComponents';

interface SidebarProps {
  currentTab: string;
  setTab: (tab: string) => void;
  currentUser: AppUser | null;
  onLogout: () => void;
  onOpenResetModal?: () => void;
}

export function Sidebar({ currentTab, setTab, currentUser, onLogout, onOpenResetModal }: SidebarProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const isAdmin = currentUser?.role === 'admin';
  const isFerdy = isSuperAdminFerdy(currentUser);

  const allNavItems = [
    { id: 'home', label: 'Dashboard', icon: Home },
    { id: 'pos', label: 'Kasir', icon: ShoppingCart },
    { id: 'history', label: 'Riwayat Order', icon: History },
    { id: 'expenses', label: 'Pengeluaran', icon: Receipt },
    { id: 'transactions', label: 'Transaksi', icon: Wallet },
    { id: 'catalog', label: 'Katalog Menu', icon: Package },
    { id: 'employees', label: 'Karyawan', icon: Users },
    { id: 'reports', label: 'Laporan', icon: BarChart3 },
    { id: 'logs', label: 'Log Aktivitas', icon: ClipboardList },
  ];

  // Cashier gets 'pos' (Kasir) and 'history' (Riwayat Order) menu
  const navItems = isAdmin 
    ? allNavItems 
    : allNavItems.filter(item => item.id === 'pos' || item.id === 'history');

  const SidebarContent = () => (
    <>
      <div className="p-6 flex flex-col items-center gap-3 border-b border-rose-700">
        <div className="w-24 h-24 rounded-2xl bg-white flex items-center justify-center overflow-hidden mb-2 shadow-lg border border-white/30 p-1">
          <img 
            src="/logo.jpeg" 
            alt="Logo Kedai Cle and Gema" 
            className="w-full h-full object-contain"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              e.currentTarget.parentElement?.classList.add('bg-orange-400', 'p-4');
              const icon = document.createElement('div');
              icon.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-white"><path d="M17 8h1a4 4 0 1 1 0 8h-1"></path><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"></path><line x1="6" x2="6" y1="2" y2="4"></line><line x1="10" x2="10" y1="2" y2="4"></line><line x1="14" x2="14" y1="2" y2="4"></line></svg>';
              e.currentTarget.parentElement?.appendChild(icon);
            }}
          />
        </div>
        <span className="text-xl font-bold tracking-wide text-center">Kedai<br/>Cle and Gema</span>
      </div>
      
      <nav className="flex-1 py-6 px-4 space-y-2 overflow-y-auto">
        {navItems.map(item => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setTab(item.id);
                setIsMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
                isActive 
                  ? 'bg-white text-rose-600 font-bold shadow-sm' 
                  : 'text-rose-100 hover:bg-rose-700 hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* User profile & Logout */}
      <div className="p-3.5 sm:p-4 border-t border-rose-700 shrink-0 bg-rose-700/30 space-y-2">
        <div className="flex items-center justify-between gap-2 px-1 py-0.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isAdmin ? 'bg-rose-800 text-rose-200' : 'bg-emerald-600 text-white'
            }`}>
              {isAdmin ? <ShieldCheck className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate leading-tight">
                {currentUser?.name || 'User'}
              </div>
              <div className="text-[11px] text-rose-200 font-medium">
                {isAdmin ? 'Admin' : 'Kasir'} (@{currentUser?.username})
              </div>
            </div>
          </div>
          <button 
            onClick={onLogout}
            className="p-2 hover:bg-rose-800 rounded-lg transition-colors text-rose-200 hover:text-white shrink-0"
            title="Keluar / Ganti Akun"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {/* PWA Install Button */}
        <PwaInstallButton className="w-full" />

        {/* Special Super Admin Reset Button - EXCLUSIVE for Ferdy Agusta */}
        {isFerdy && (
          <button
            type="button"
            onClick={() => {
              setIsMobileMenuOpen(false);
              onOpenResetModal?.();
            }}
            className="w-full px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 active:bg-amber-500 text-amber-950 font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition-all border border-amber-300 active:scale-98"
            title="Pusat Reset Data Khusus Super Admin Ferdy Agusta"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Reset Data (Khusus Ferdy)</span>
          </button>
        )}
      </div>
    </>
  );

  return (
    <>
      {/* Mobile & Tablet Portrait Top Header */}
      <div className="lg:hidden flex items-center justify-between bg-rose-600 text-white px-4 py-3 z-20 shrink-0 shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center overflow-hidden border border-white/30 shrink-0 p-0.5">
            <img 
              src="/logo.jpeg" 
              alt="Logo Kedai Cle and Gema" 
              className="w-full h-full object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          </div>
          <div>
            <span className="font-bold text-base leading-tight block">Kedai Cle & Gema</span>
            <span className="text-[11px] text-rose-200 font-medium flex items-center gap-1">
              <span>{currentUser?.name} ({isAdmin ? 'Admin' : 'Kasir'})</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {isFerdy && (
            <button
              type="button"
              onClick={() => onOpenResetModal?.()}
              className="p-2 text-amber-200 hover:text-white hover:bg-rose-700 active:bg-rose-800 rounded-xl transition-colors bg-rose-700/60 border border-amber-400/40"
              title="Reset Data (Khusus Ferdy)"
            >
              <RotateCcw className="w-4 h-4 text-amber-300" />
            </button>
          )}
          <button
            onClick={onLogout}
            className="p-2 text-rose-200 hover:text-white hover:bg-rose-700 rounded-xl transition-colors"
            title="Keluar / Ganti User"
          >
            <LogOut className="w-4 h-4" />
          </button>
          <button 
            onClick={() => setIsMobileMenuOpen(true)} 
            className="p-2 -mr-1 text-white hover:bg-rose-700 active:bg-rose-800 rounded-xl transition-colors flex items-center gap-1.5 bg-rose-700/50 border border-rose-500/50"
          >
            <Menu className="w-5 h-5" />
            <span className="text-xs font-semibold pr-1">Menu</span>
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Portrait Drawer Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="lg:hidden fixed inset-0 bg-slate-900/60 z-40 backdrop-blur-sm animate-in fade-in duration-200" 
          onClick={() => setIsMobileMenuOpen(false)} 
        />
      )}

      {/* Mobile & Tablet Portrait Drawer */}
      <div 
        className={`lg:hidden fixed inset-y-0 left-0 w-72 max-w-[80vw] bg-rose-600 text-white flex flex-col z-50 transform transition-transform duration-300 ease-in-out shadow-2xl ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <button 
          onClick={() => setIsMobileMenuOpen(false)}
          className="absolute top-4 right-4 p-2 text-rose-200 hover:text-white hover:bg-rose-700 rounded-full transition-colors"
        >
          <X className="w-6 h-6" />
        </button>
        <SidebarContent />
      </div>

      {/* Desktop & Tablet Landscape Fixed Sidebar */}
      <div className="hidden lg:flex w-60 xl:w-64 h-screen bg-rose-600 text-white flex-col z-20 shrink-0 shadow-lg">
        <SidebarContent />
      </div>
    </>
  );
}
