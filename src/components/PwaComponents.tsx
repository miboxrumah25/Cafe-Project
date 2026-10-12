import { useState, useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { RefreshCw, Download, CheckCircle2, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PwaUpdatePrompt() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [updateSW, setUpdateSW] = useState<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const update = registerSW({
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onOfflineReady() {
        console.log('App ready to work offline');
      },
    });
    setUpdateSW(() => update);
  }, []);

  if (!needRefresh) return null;

  return (
    <aside
      aria-label="Notifikasi pembaruan aplikasi"
      className="fixed bottom-20 left-4 right-4 md:bottom-6 md:right-6 md:left-auto md:w-96 z-50 bg-[#2b1013] border-2 border-[#5c1d24] text-white p-4 rounded-2xl shadow-2xl flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-5 duration-300"
    >
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#5c1d24] text-[#f7e7ce] flex items-center justify-center shrink-0">
          <RefreshCw className="w-5 h-5 animate-spin" />
        </div>
        <div>
          <p className="font-bold text-sm text-[#f7e7ce]">Pembaruan Tersedia</p>
          <p className="text-xs text-white/70">Versi terbaru aplikasi siap diterapkan.</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={() => {
            if (updateSW) updateSW();
          }}
          className="px-3 py-1.5 bg-[#5c1d24] hover:bg-[#72252e] text-[#f7e7ce] text-xs font-semibold rounded-lg shadow-sm active:scale-95 transition-all"
        >
          Perbarui
        </button>
        <button
          onClick={() => setNeedRefresh(false)}
          className="p-1.5 text-white/50 hover:text-white rounded-lg"
          title="Tutup"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}

export function PwaInstallButton({ className = '' }: { className?: string }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    // Check if app is already running in standalone mode (installed)
    const checkStandalone = () => {
      const isStandaloneMode =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
        document.referrer.includes('android-app://');
      setIsStandalone(isStandaloneMode);
    };

    checkStandalone();

    const handleBeforeInstallPrompt = (e: Event) => {
      // Prevent Chrome 67 and earlier from automatically showing the prompt
      e.preventDefault();
      // Stash the event so it can be triggered later.
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      // If prompt is not available, show guide modal/tip
      alert(
        'Untuk memasang aplikasi Kedai Cle and Gema:\n\n1. Ketuk ikon titik tiga (⋮) di pojok kanan atas browser Chrome.\n2. Pilih "Tambahkan ke Layar Utama" atau "Install Aplikasi".\n3. Buka ikon Cle & Gema dari layar utama HP Anda.'
      );
      return;
    }

    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
    } catch (err) {
      console.error('Install prompt failed:', err);
    }
  };

  if (isStandalone) {
    // App is running inside native standalone PWA container
    return (
      <div className={`flex items-center gap-2 text-xs font-medium text-emerald-400 bg-emerald-950/40 border border-emerald-800/60 rounded-xl px-3 py-2 ${className}`}>
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>Mode Aplikasi Standalone Aktif</span>
      </div>
    );
  }

  return (
    <button
      onClick={handleInstallClick}
      className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white shadow-md active:scale-95 transition-all ${className}`}
      title="Pasang aplikasi ke layar utama Android (Mode Standalone)"
    >
      <Download className="w-4 h-4 shrink-0" />
      <span>{isInstalled ? 'Aplikasi Terpasang' : 'Install Aplikasi (PWA)'}</span>
    </button>
  );
}
