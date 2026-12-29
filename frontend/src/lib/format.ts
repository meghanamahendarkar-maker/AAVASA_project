import type { Property } from '../types';

export function formatINR(value?: number | null, fallback = 'Unavailable'): string {
  if (value === null || value === undefined || Number.isNaN(value)) return fallback;
  return '₹' + value.toLocaleString('en-IN');
}

export function formatCompactPrice(p: Property): string {
  if (p.listing_type === 'sale') {
    if (!p.sale_price) return 'Price on Request';
    const cr = p.sale_price / 10_000_000;
    return cr >= 1 ? `₹${cr.toFixed(cr % 1 === 0 ? 0 : 2)} Cr` : `₹${(p.sale_price / 100_000).toFixed(0)} L`;
  }
  if (!p.monthly_rent) return 'Unavailable';
  return `${formatINR(p.monthly_rent)} / mo`;
}

export function formatPinPrice(p: Property): string {
  if (p.listing_type === 'sale' && p.sale_price) {
    const cr = p.sale_price / 10_000_000;
    return `₹${cr.toFixed(1)} Cr`;
  }
  if (p.monthly_rent) {
    if (p.monthly_rent >= 100_000) return `₹${(p.monthly_rent / 100_000).toFixed(2).replace(/\.00$/, '')}L`;
    return `₹${Math.round(p.monthly_rent / 1000)}K`;
  }
  return 'DEMO';
}

export interface RentalBreakdown {
  monthlyRent: number | null;
  securityDeposit: number | null;
  maintenanceMonthly: number | null;
  brokerageFee: number | null;
  utilitiesMonthly: number | null;
  furnishingCharges: number | null;
  estimatedInitialCost: number | null;
  estimatedRecurringMonthly: number | null;
  missingFields: string[];
}

/** Transparent calculation — never invents missing fees. */
export function computeRentalBreakdown(p: Property): RentalBreakdown {
  const missingFields: string[] = [];
  if (p.monthly_rent == null) missingFields.push('Monthly rent');
  if (p.security_deposit == null) missingFields.push('Security deposit');
  if (p.maintenance_monthly == null) missingFields.push('Maintenance charges');
  if (p.brokerage_fee == null) missingFields.push('Brokerage');
  if (p.utilities_monthly == null) missingFields.push('Utilities');

  const estimatedInitialCost =
    p.monthly_rent != null
      ? (p.monthly_rent ?? 0) +
        (p.security_deposit ?? 0) +
        (p.maintenance_monthly ?? 0) +
        (p.brokerage_fee ?? 0)
      : null;

  const estimatedRecurringMonthly =
    p.monthly_rent != null
      ? (p.monthly_rent ?? 0) +
        (p.maintenance_monthly ?? 0) +
        (p.utilities_monthly ?? 0) +
        (p.furnishing_charges ?? 0)
      : null;

  return {
    monthlyRent: p.monthly_rent ?? null,
    securityDeposit: p.security_deposit ?? null,
    maintenanceMonthly: p.maintenance_monthly ?? null,
    brokerageFee: p.brokerage_fee ?? null,
    utilitiesMonthly: p.utilities_monthly ?? null,
    furnishingCharges: p.furnishing_charges ?? null,
    estimatedInitialCost,
    estimatedRecurringMonthly,
    missingFields,
  };
}

/**
 * Supports direct video files (.mp4, .webm, /uploads/...) AND YouTube /
 * YouTube Shorts / youtu.be links so pasted links always play cleanly.
 */
export function getVideoEmbed(url?: string | null): {
  kind: 'youtube' | 'video' | 'none';
  src: string;
} {
  const raw = (url || '').trim();
  if (!raw) return { kind: 'none', src: '' };
  const ytMatch = raw.match(
    /(?:youtube\.com\/(?:shorts\/|watch\?v=|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/,
  );
  if (ytMatch?.[1]) {
    return {
      kind: 'youtube',
      src: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0`,
    };
  }
  return { kind: 'video', src: raw };
}
