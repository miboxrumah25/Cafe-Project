import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { LoginScreen } from './components/LoginScreen';
import { HomeView } from './views/HomeView';
import { PosView } from './views/PosView';
import { ExpensesView } from './views/ExpensesView';
import { CatalogView } from './views/CatalogView';
import { EmployeesView } from './views/EmployeesView';
import { ReportsView } from './views/ReportsView';
import { HistoryView } from './views/HistoryView';
import { TransactionsView } from './views/TransactionsView';
import { LogsView } from './views/LogsView';
import { ResetDataModal } from './components/ResetDataModal';
import { PwaUpdatePrompt } from './components/PwaComponents';
import { AppUser } from './types';
import { getActiveUser, setActiveUser } from './lib/auth';

export default function App() {
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => getActiveUser());
  const [currentTab, setCurrentTab] = useState('home');
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);

  const isAdmin = currentUser?.role === 'admin';

  // If cashier logs in, force tab to 'pos'
  useEffect(() => {
    if (currentUser) {
      if (currentUser.role === 'cashier') {
        setCurrentTab('pos');
      }
    }
  }, [currentUser]);

  const handleLoginSuccess = (user: AppUser) => {
    setCurrentUser(user);
    if (user.role === 'admin') {
      setCurrentTab('home');
    } else {
      setCurrentTab('pos');
    }
  };

  const handleLogout = () => {
    setActiveUser(null);
    setCurrentUser(null);
  };

  // If not logged in, immediately display the quick-selection login screen
  if (!currentUser) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="flex flex-col lg:flex-row h-screen h-[100dvh] max-h-[100dvh] w-full max-w-full overflow-hidden bg-slate-50 font-sans">
      <Sidebar 
        currentTab={currentTab} 
        setTab={setCurrentTab} 
        currentUser={currentUser} 
        onLogout={handleLogout} 
        onOpenResetModal={() => setIsResetModalOpen(true)}
      />
      <main className={`flex-1 flex flex-col relative min-h-0 w-full max-w-full overflow-x-hidden ${currentTab === 'pos' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
        {/* If user is not admin (i.e. cashier), only POS and Riwayat Order are permitted */}
        {!isAdmin ? (
          <>
            {currentTab === 'history' ? (
              <HistoryView isAdmin={isAdmin} currentUser={currentUser} />
            ) : (
              <PosView currentUser={currentUser} />
            )}
          </>
        ) : (
          <>
            {currentTab === 'home' && <HomeView setTab={setCurrentTab} />}
            {currentTab === 'pos' && <PosView currentUser={currentUser} />}
            {currentTab === 'history' && <HistoryView isAdmin={isAdmin} currentUser={currentUser} />}
            {currentTab === 'expenses' && <ExpensesView />}
            {currentTab === 'transactions' && <TransactionsView />}
            {currentTab === 'catalog' && <CatalogView isAdmin={isAdmin} />}
            {currentTab === 'employees' && <EmployeesView isAdmin={isAdmin} />}
            {currentTab === 'reports' && (
              <ReportsView 
                isAdmin={isAdmin} 
                currentUser={currentUser} 
                onOpenResetModal={() => setIsResetModalOpen(true)} 
              />
            )}
            {currentTab === 'logs' && <LogsView isAdmin={isAdmin} />}
          </>
        )}
      </main>

      {/* Super Admin Exclusive Reset Modal */}
      <ResetDataModal 
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        currentUser={currentUser}
      />
      {/* PWA Update Banner */}
      <PwaUpdatePrompt />
    </div>
  );
}
