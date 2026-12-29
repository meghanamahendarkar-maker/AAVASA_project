import { Link } from 'react-router-dom';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../context/AppContext';

export function Footer() {
  const { user, backendOnline } = useApp();

  return (
    <footer className="border-t border-ivory/[0.08] bg-[#08080A]">
      <div className="mx-auto max-w-[1440px] px-6 py-14 md:px-10">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="space-y-4">
            <BrandLogo size="sm" subtitle="Experience the art of living." />
            <p className="max-w-xs text-xs leading-relaxed text-stone">
              A curated real-estate discovery platform with verified listings,
              photos, floor plans, videos, and transparent rental pricing.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-ivory/10 bg-white/[0.02] px-3 py-1 text-[10px] tracking-wide text-stone">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  backendOnline ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {backendOnline ? 'API Connected' : 'API Offline'}
            </div>
          </div>

          <div>
            <h4 className="mb-3 text-[11px] font-medium uppercase tracking-[0.2em] text-gold">
              Explore
            </h4>
            <ul className="space-y-2 text-xs text-stone">
              <li><Link to="/properties" className="hover:text-ivory">Curated Residences</Link></li>
              <li><Link to="/map" className="hover:text-ivory">Explore Map</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-[11px] font-medium uppercase tracking-[0.2em] text-gold">
              Portals
            </h4>
            <ul className="space-y-2 text-xs text-stone">
              <li><Link to="/customer" className="hover:text-ivory">Customer Portal</Link></li>
              {user?.role === 'builder' && (
                <li><Link to="/builder" className="hover:text-ivory">Builder Partner Portal</Link></li>
              )}
              {user?.role === 'admin' && (
                <li><Link to="/admin" className="hover:text-ivory">Admin Governance</Link></li>
              )}
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-[11px] font-medium uppercase tracking-[0.2em] text-gold">
              Information
            </h4>
            <ul className="space-y-2 text-xs text-stone">
              <li><Link to="/about" className="hover:text-ivory">About AAVASA</Link></li>
              <li><Link to="/contact" className="hover:text-ivory">Contact &amp; Advisory</Link></li>
              <li><Link to="/support?tab=faq" className="hover:text-ivory">FAQs &amp; Help Centre</Link></li>
              <li><Link to="/support?tab=privacy" className="hover:text-ivory">Privacy Policy</Link></li>
              <li><Link to="/support?tab=terms" className="hover:text-ivory">Terms &amp; Listing Guidelines</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-ivory/[0.06] pt-6 text-[11px] text-stone/80 md:flex-row md:items-center">
          <p>© {new Date().getFullYear()} AAVASA. All rights reserved.</p>
          <p>Verified builder listings &amp; transparent pricing.</p>
        </div>
      </div>
    </footer>
  );
}
