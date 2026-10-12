import { useState, useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { RefreshCw, Download, CheckCircle2, X, Smartphone, ArrowRight, HelpCircle } from 'lucide-react';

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

// Modal panduan pasang aplikasi jika browser belum memunculkan prompt otomatis
export function PwaInstallGuideModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 text-slate-800 space-y-4">
        <div className="flex items-center justify-between border-b pb-3 border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 leading-tight">Cara Pasang ke Layar HP</h3>
              <p className="text-xs text-slate-500">Mode Standalone (Tanpa bar URL)</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm">
          <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <span className="w-6 h-6 rounded-full bg-rose-600 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              1
            </span>
            <div>
              <p className="font-semibold text-slate-900">Buka Menu Browser Chrome</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Ketuk tombol <strong>titik tiga (⋮)</strong> di pojok kanan atas browser Google Chrome Anda.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <span className="w-6 h-6 rounded-full bg-rose-600 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              2
            </span>
            <div>
              <p className="font-semibold text-slate-900">Pilih "Install Aplikasi" atau "Tambahkan ke Layar Utama"</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Cari pilihan <strong>"Install aplikasi"</strong> (atau <em>Add to Home screen</em>).
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-2xl bg-emerald-50 border border-emerald-100">
            <span className="w-6 h-6 rounded-full bg-emerald-600 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              3
            </span>
            <div>
              <p className="font-semibold text-emerald-900">Buka Aplikasi dari Home Screen</p>
              <p className="text-xs text-emerald-700 mt-0.5">
                Ikon <strong>Cle & Gema</strong> akan muncul di daftar aplikasi HP Anda dan terbuka bersih tanpa address bar.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-2">
          <button
            onClick={onClose}
            className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-md transition-all active:scale-98"
          >
            Saya Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}

// Banner khusus yang mencolok di atas / bagian login
export function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const isStandaloneMode =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      document.referrer.includes('android-app://');
    setIsStandalone(isStandaloneMode);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  if (isStandalone || dismissed) return null;

  const handleInstall = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setDismissed(true);
        }
        setDeferredPrompt(null);
      } catch (err) {
        setShowGuide(true);
      }
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <div className="w-full bg-gradient-to-r from-amber-500 via-rose-600 to-amber-600 text-white p-3 sm:p-3.5 rounded-2xl shadow-lg border border-amber-300/40 flex items-center justify-between gap-3 animate-in fade-in duration-300">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-amber-200" />
          </div>
          <div className="min-w-0">
            <p className="font-extrabold text-xs sm:text-sm text-amber-100 truncate">
              Jadikan Aplikasi Standalone
            </p>
            <p className="text-[11px] sm:text-xs text-white/90 truncate">
              Hilangkan bar browser agar seperti aplikasi asli HP
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={handleInstall}
            className="px-3 py-1.5 bg-white text-rose-900 hover:bg-amber-100 font-extrabold text-xs rounded-xl shadow-md flex items-center gap-1.5 active:scale-95 transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Install Sekarang</span>
          </button>
          <button
            onClick={() => setDismissed(true)}
            className="p-1.5 text-white/70 hover:text-white rounded-lg"
            title="Tutup banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <PwaInstallGuideModal isOpen={showGuide} onClose={() => setShowGuide(false)} />
    </>
  );
}

export function PwaInstallButton({ className = '' }: { className?: string }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const checkStandalone = () => {
      const isStandaloneMode =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
        document.referrer.includes('android-app://');
      setIsStandalone(isStandaloneMode);
    };

    checkStandalone();

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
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
      setShowGuide(true);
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
      setShowGuide(true);
    }
  };

  if (isStandalone) {
    return (
      <div className={`flex items-center gap-2 text-xs font-medium text-emerald-400 bg-emerald-950/40 border border-emerald-800/60 rounded-xl px-3 py-2 ${className}`}>
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>Mode Standalone Aktif</span>
      </div>
    );
  }

  return (
    <>
      <button
        onClick={handleInstallClick}
        className={`flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-600 to-rose-700 hover:from-amber-500 hover:to-rose-600 text-white shadow-md active:scale-95 transition-all border border-amber-300/30 ${className}`}
        title="Pasang aplikasi ke layar utama Android (Mode Standalone)"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{isInstalled ? 'Aplikasi Terpasang' : 'Install Aplikasi (PWA)'}</span>
      </button>

      <PwaInstallGuideModal isOpen={showGuide} onClose={() => setShowGuide(false)} />
    </>
  );
}
