import { Link } from 'react-router-dom';
import { ArrowLeftRight, BadgeCheck, Heart } from 'lucide-react';
import type { Property } from '../types';
import { formatCompactPrice, formatINR } from '../lib/format';
import { useApp } from '../context/AppContext';

export function PropertyCard({
  property,
  layout = 'grid',
}: {
  property: Property;
  layout?: 'grid' | 'list';
}) {
  const { savedIds, compareIds, toggleSave, toggleCompare } = useApp();
  const isSaved = savedIds.includes(property.id);
  const isCompared = compareIds.includes(property.id);

  return (
    <article
      className={`group overflow-hidden rounded-xl border border-ivory/[0.08] bg-surface transition duration-300 hover:border-gold/40 hover:shadow-glass ${
        layout === 'list' ? 'flex flex-col sm:flex-row' : 'flex flex-col'
      }`}
    >
      <div
        className={`relative overflow-hidden bg-charcoal ${
          layout === 'list' ? 'h-56 w-full shrink-0 sm:h-auto sm:w-72' : 'aspect-[16/10] w-full'
        }`}
      >
        <Link to={`/properties/${property.id}`} className="block h-full w-full">
          <img
            src={property.images[0]}
            alt={property.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/70 via-transparent to-obsidian/25" />
        </Link>

        {/* Badges */}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {property.is_verified && (
            <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-obsidian/75 px-2 py-0.5 text-[10px] font-medium tracking-wider text-gold-light backdrop-blur">
              <BadgeCheck className="h-2.5 w-2.5" />
              VERIFIED
            </span>
          )}
        </div>

        {/* Save / Compare Icons */}
        <div className="absolute right-3 top-3 flex gap-1.5">
          <button
            onClick={() => toggleSave(property.id)}
            aria-label={isSaved ? 'Remove from saved' : 'Save residence'}
            className={`flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur transition ${
              isSaved
                ? 'border-gold bg-gold text-obsidian'
                : 'border-ivory/20 bg-obsidian/65 text-ivory hover:border-gold/60'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
          </button>
          <button
            onClick={() => toggleCompare(property.id)}
            aria-label={isCompared ? 'Remove from compare' : 'Add to compare'}
            className={`flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur transition ${
              isCompared
                ? 'border-gold bg-gold text-obsidian'
                : 'border-ivory/20 bg-obsidian/65 text-ivory hover:border-gold/60'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <Link to={`/properties/${property.id}`}>
            <h3 className="font-serif text-[21px] font-medium leading-tight text-ivory transition group-hover:text-gold-light">
              {property.title}
            </h3>
          </Link>
          <p className="mt-1 text-xs text-stone">
            {property.locality}, {property.city}
          </p>
        </div>

        <div className="mt-4 flex items-end justify-between gap-2 border-t border-ivory/[0.06] pt-3">
          <div className="text-[11px] text-stone">
            {property.bedrooms} BHK · {property.carpet_area_sqft.toLocaleString('en-IN')} sq ft
            <div className="mt-0.5 text-[10px] text-stone/75">{property.furnishing_status}</div>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold text-gold-light">
              {formatCompactPrice(property)}
            </div>
            <div className="text-[10px] text-stone/75">
              {property.listing_type === 'rent'
                ? property.security_deposit
                  ? `Deposit: ${formatINR(property.security_deposit)}`
                  : 'Deposit: Unavailable'
                : property.availability_date || 'Freehold'}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
