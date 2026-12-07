import { Building2, Database, LayoutDashboard, Compass } from 'lucide-react';

export type AppMode = 'customer' | 'admin' | 'dbms';

interface NavbarProps {
  mode: AppMode;
  onChangeMode: (mode: AppMode) => void;
  dbConnected: boolean;
}

export function Navbar({ mode, onChangeMode, dbConnected }: NavbarProps) {
  const navItems: { id: AppMode; label: string; icon: typeof Compass }[] = [
    { id: 'customer', label: 'Guest Booking', icon: Compass },
    { id: 'admin', label: 'Staff & Admin', icon: LayoutDashboard },
    { id: 'dbms', label: 'DBMS & SQL Lab', icon: Database },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onChangeMode('customer')}
          className="flex items-center gap-3 text-left group"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-obsidian text-gold-300 shadow-sm transition-transform group-hover:scale-105">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="font-display text-xl font-bold tracking-tight text-obsidian leading-none">
              AURELIA GRAND
            </div>
            <div className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.18em] text-gold-600">
              Hotel Reservation System
            </div>
          </div>
        </button>

        {/* Mode Switcher */}
        <nav className="flex items-center rounded-xl bg-slate-100 p-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeMode(item.id)}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
                  active
                    ? 'bg-obsidian text-white shadow-sm'
                    : 'text-slate-600 hover:text-obsidian'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-gold-300' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Live Relational DB Pill */}
        <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 lg:flex">
          <span
            className={`h-2 w-2 rounded-full ${
              dbConnected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
            }`}
          />
          <span>{dbConnected ? 'SQLite Live · FK Enforced' : 'Connecting DB...'}</span>
        </div>
      </div>
    </header>
  );
}
