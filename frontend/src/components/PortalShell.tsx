import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, LogOut } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../context/AppContext';

export interface PortalNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function PortalShell({
  portalLabel,
  items,
  activeTab,
  onSelectTab,
  children,
}: {
  portalLabel: string;
  items: PortalNavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  children: React.ReactNode;
}) {
  const { user, logout } = useApp();

  return (
    <div className="flex min-h-screen bg-obsidian text-ivory">
      {/* Left Obsidian Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-ivory/[0.08] bg-[#101014] md:flex">
        <div className="border-b border-ivory/[0.07] px-6 py-5">
          <Link to="/home">
            <BrandLogo size="sm" subtitle={portalLabel} />
          </Link>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {items.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`relative flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-[13px] transition ${
                  active
                    ? 'bg-gold/[0.11] font-medium text-gold-light'
                    : 'text-stone hover:bg-white/[0.03] hover:text-ivory'
                }`}
              >
                {active && (
                  <span className="absolute bottom-1.5 left-0 top-1.5 w-[3px] rounded-r bg-gold" />
                )}
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 ${active ? 'text-gold' : 'text-stone'}`} />
                  {item.label}
                </span>
                {item.badge != null && item.badge > 0 && (
                  <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-semibold text-obsidian">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-ivory/[0.07] p-4">
          {user && (
            <div className="flex items-center gap-2.5 rounded-lg border border-ivory/[0.08] bg-surface p-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold text-xs font-semibold text-obsidian">
                {user.full_name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-ivory">{user.full_name}</div>
                <div className="truncate text-[10px] capitalize text-stone">
                  {user.company_name || user.role}
                </div>
              </div>
              <button onClick={logout} title="Sign out" className="text-stone hover:text-ivory">
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <Link
            to="/home"
            className="flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs text-stone transition hover:bg-white/[0.04] hover:text-ivory"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Main Site
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Tab Strip */}
        <div className="flex items-center gap-2 overflow-x-auto border-b border-ivory/[0.08] bg-[#101014] px-4 py-3 md:hidden">
          <Link to="/home" className="shrink-0 text-xs text-gold">← Home</Link>
          {items.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs ${
                activeTab === item.id
                  ? 'bg-gold text-obsidian font-medium'
                  : 'border border-ivory/10 text-stone'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-5 py-7 md:px-10 md:py-9">
          {children}
        </main>
      </div>
    </div>
  );
}
