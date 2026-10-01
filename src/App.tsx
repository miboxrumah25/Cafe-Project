import React, { useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { HomeView } from './views/HomeView';
import { PosView } from './views/PosView';
import { ExpensesView } from './views/ExpensesView';
import { CatalogView } from './views/CatalogView';
import { EmployeesView } from './views/EmployeesView';
import { ReportsView } from './views/ReportsView';
import { HistoryView } from './views/HistoryView';
import { TransactionsView } from './views/TransactionsView';

export default function App() {
  const [currentTab, setCurrentTab] = useState('home');
  const isAdmin = true; // Bypass auth for now

  return (
    <div className="flex flex-col lg:flex-row h-screen overflow-hidden bg-slate-50 font-sans">
      <Sidebar currentTab={currentTab} setTab={setCurrentTab} isAdmin={isAdmin} />
      <main className={`flex-1 flex flex-col relative ${currentTab === 'pos' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
        {currentTab === 'home' && <HomeView setTab={setCurrentTab} />}
        {currentTab === 'pos' && <PosView />}
        {currentTab === 'history' && <HistoryView isAdmin={isAdmin} />}
        {currentTab === 'expenses' && <ExpensesView />}
        {currentTab === 'transactions' && <TransactionsView />}
        {currentTab === 'catalog' && <CatalogView isAdmin={isAdmin} />}
        {currentTab === 'employees' && <EmployeesView isAdmin={isAdmin} />}
        {currentTab === 'reports' && <ReportsView isAdmin={isAdmin} />}
      </main>
    </div>
  );
}

