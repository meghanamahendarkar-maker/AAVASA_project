import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { motion, useScroll, useSpring } from 'framer-motion';
import {
  Building2,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../context/AppContext';

const NAV_ITEMS = [
  { to: '/home', label: 'Home' },
  { to: '/properties', label: 'Properties' },
  { to: '/map', label: 'Explore Map' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

export function Navbar() {
  const { user, logout } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const navigate = useNavigate();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28 });

  const portalPath =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'builder'
      ? '/builder'
      : '/customer';

  const allowedPortals: Array<{ role: 'customer' | 'builder' | 'admin'; label: string; desc: string; icon: typeof UserIcon }> =
    user?.role === 'admin'
      ? [
          { role: 'admin', label: 'Admin Portal', desc: 'Approve, Audit, Users', icon: ShieldCheck },
          { role: 'customer', label: 'Customer Portal', desc: 'Saved, Compare, Visits', icon: UserIcon },
        ]
      : user?.role === 'builder'
      ? [
          { role: 'builder', label: 'Builder Portal', desc: 'Submit, Upload, Status', icon: Building2 },
          { role: 'customer', label: 'Customer Portal', desc: 'Browse & Save as Customer', icon: UserIcon },
        ]
      : [
          { role: 'customer', label: 'Customer Portal', desc: 'Saved, Compare, Visits', icon: UserIcon },
        ];

  const handlePortalGo = (role: 'customer' | 'builder' | 'admin') => {
    setPortalOpen(false);
    setMenuOpen(false);
    navigate(`/${role}`);
  };

  return (
    <header className="sticky top-0 z-50 h-[72px] w-full border-b border-ivory/[0.08] bg-[#0B0B0D]/88 backdrop-blur-xl">
      {/* Subtle Champagne-Gold Scroll Progress Hairline */}
      <motion.div
        style={{ scaleX }}
        className="pointer-events-none absolute left-0 right-0 top-0 h-[2px] origin-left bg-gradient-to-r from-gold-muted via-gold to-gold-light"
      />
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between px-4 md:px-8">
        <Link to="/home" className="shrink-0 focus:outline-none">
          <BrandLogo size="sm" />
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-6 lg:flex" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative py-6 text-[13px] tracking-wide transition ${
                  isActive
                    ? 'font-medium text-ivory'
                    : 'text-stone hover:text-ivory'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {item.label}
                  {isActive && (
                    <motion.span
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute bottom-0 left-0 right-0 h-[2px] origin-center bg-gold shadow-gold"
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Right Controls */}
        <div className="hidden items-center gap-3 lg:flex">
          <div className="relative">
            <button
              onClick={() => setPortalOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-full border border-ivory/[0.12] px-3 py-1.5 text-xs text-stone transition hover:border-gold/40 hover:text-ivory"
              aria-expanded={portalOpen}
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-gold" />
              Portals
              <ChevronDown className="h-3 w-3" />
            </button>
            {portalOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setPortalOpen(false)}
                />
                <div className="glass-panel-gold absolute right-0 top-11 z-20 w-56 rounded-xl p-1.5 shadow-glass">
                  {allowedPortals.map((p) => {
                    const Icon = p.icon;
                    return (
                      <button
                        key={p.role}
                        onClick={() => handlePortalGo(p.role)}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-ivory hover:bg-gold/10"
                      >
                        <Icon className="h-4 w-4 text-gold" />
                        <div>
                          <div className="font-medium">{p.label}</div>
                          <div className="text-[10px] text-stone">{p.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                to={portalPath}
                className="inline-flex items-center gap-2 rounded-full border border-gold/45 bg-gold/10 px-3.5 py-1.5 text-xs font-medium text-gold-light transition hover:bg-gold/20"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gold text-[10px] font-semibold text-obsidian">
                  {user.full_name.slice(0, 1)}
                </span>
                {user.full_name.split(' ')[0]}
              </Link>
              <button
                onClick={() => {
                  logout();
                  navigate('/auth', { replace: true });
                }}
                title="Sign out"
                className="rounded-full border border-ivory/[0.12] p-1.5 text-stone transition hover:border-ivory/30 hover:text-ivory"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <Link
              to="/auth"
              className="rounded-full border border-gold/55 px-4 py-1.5 text-xs font-medium text-gold-light transition hover:bg-gold hover:text-obsidian"
            >
              Sign In
            </Link>
          )}
        </div>

        {/* Mobile Menu Button */}
        <button
          onClick={() => setMenuOpen((o) => !o)}
          className="rounded-lg border border-ivory/15 p-2 text-ivory lg:hidden"
          aria-label="Toggle navigation menu"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="border-b border-ivory/10 bg-[#0D0D10] px-5 pb-6 pt-3 lg:hidden">
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2.5 text-sm ${
                    isActive
                      ? 'bg-gold/10 font-medium text-gold-light'
                      : 'text-ivory/80 hover:bg-white/5'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-ivory/10 pt-4">
            {allowedPortals.map((p) => (
              <button
                key={p.role}
                onClick={() => handlePortalGo(p.role)}
                className="btn-ghost flex-1 px-2 py-2 text-xs"
              >
                {p.label.replace(' Portal', '')}
              </button>
            ))}
          </div>
          <Link
            to="/auth"
            onClick={() => setMenuOpen(false)}
            className="btn-gold mt-3 w-full"
          >
            {user ? 'Open My Portal' : 'Sign In / Register'}
          </Link>
        </div>
      )}
    </header>
  );
}
