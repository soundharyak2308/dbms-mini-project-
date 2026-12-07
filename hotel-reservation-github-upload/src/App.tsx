import { useState, useEffect } from 'react';
import { Navbar, type AppMode } from './components/Navbar';
import { CustomerPortal } from './components/CustomerPortal';
import { AdminDashboard } from './components/AdminDashboard';
import { DbmsExplorer } from './components/DbmsExplorer';
import { api } from './api';

export function App() {
  const [mode, setMode] = useState<AppMode>('customer');
  const [dbConnected, setDbConnected] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);

  useEffect(() => {
    api
      .health()
      .then((res) => setDbConnected(res.ok))
      .catch(() => setDbConnected(false));
  }, [refreshSignal]);

  const notifyChange = () => setRefreshSignal((s) => s + 1);

  return (
    <div className="min-h-screen flex flex-col bg-ivory text-slate-900">
      <Navbar mode={mode} onChangeMode={setMode} dbConnected={dbConnected} />

      <main className="flex-1">
        {mode === 'customer' && <CustomerPortal onDatabaseChanged={notifyChange} />}
        {mode === 'admin' && (
          <AdminDashboard refreshSignal={refreshSignal} onDatabaseChanged={notifyChange} />
        )}
        {mode === 'dbms' && (
          <DbmsExplorer refreshSignal={refreshSignal} onDatabaseChanged={notifyChange} />
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white py-6 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4">
          <span className="font-semibold text-obsidian">Aurelia Grand Hotel Reservation System</span> ·
          3-Layer DBMS Architecture (Presentation → Express Application Layer → Relational SQLite) ·
          Tables: <code className="font-mono">CUSTOMER</code>, <code className="font-mono">ROOM</code>,{' '}
          <code className="font-mono">RESERVATION</code>, <code className="font-mono">PAYMENT</code>
        </div>
      </footer>
    </div>
  );
}

export default App;
