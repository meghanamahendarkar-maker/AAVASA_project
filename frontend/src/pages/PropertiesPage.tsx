import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, LayoutGrid, List, Search, SlidersHorizontal, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PropertyCard } from '../components/PropertyCard';

const PROPERTY_TYPES = ['Penthouse', 'Villa', 'Sky Apartment', 'Loft'];
const FURNISHING_OPTS = ['Furnished', 'Semi-Furnished', 'Unfurnished'];
const AMENITY_CHIPS = ['Infinity Pool', 'Private Lift', 'Smart Home', 'Parking', 'EV Charging', 'Gym'];

export function PropertiesPage() {
  const { properties, compareIds, toggleCompare } = useApp();
  const [searchParams] = useSearchParams();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [listingType, setListingType] = useState<'all' | 'rent' | 'sale'>(
    (searchParams.get('type') as 'rent' | 'sale') || 'all',
  );
  const [bedrooms, setBedrooms] = useState<number>(Number(searchParams.get('bedrooms') || 0));
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [furnishing, setFurnishing] = useState('');
  const [amenityFilter, setAmenityFilter] = useState<string[]>([]);
  const [sort, setSort] = useState('featured');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);
  const [mobileFilters, setMobileFilters] = useState(false);

  const pageSize = 6;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = properties.filter((p) => {
      if (p.status !== 'approved') return false;
      if (listingType !== 'all' && p.listing_type !== listingType) return false;
      if (bedrooms > 0 && p.bedrooms < bedrooms) return false;
      if (selectedTypes.length && !selectedTypes.includes(p.property_type)) return false;
      if (furnishing && p.furnishing_status !== furnishing) return false;
      if (amenityFilter.length && !amenityFilter.every((a) => p.amenities.includes(a))) return false;
      if (
        q &&
        !`${p.title} ${p.city} ${p.locality} ${p.listing_code}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const priceOf = (x: typeof list[number]) => x.monthly_rent ?? x.sale_price ?? 0;
    return [...list].sort((a, b) => {
      if (sort === 'price_asc') return priceOf(a) - priceOf(b);
      if (sort === 'price_desc') return priceOf(b) - priceOf(a);
      if (sort === 'area_desc') return b.carpet_area_sqft - a.carpet_area_sqft;
      if (sort === 'newest') return b.id - a.id;
      return Number(b.is_featured) - Number(a.is_featured);
    });
  }, [properties, query, listingType, bedrooms, selectedTypes, furnishing, amenityFilter, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const resetFilters = () => {
    setQuery('');
    setListingType('all');
    setBedrooms(0);
    setSelectedTypes([]);
    setFurnishing('');
    setAmenityFilter([]);
    setPage(1);
  };

  const toggleArr = (arr: string[], setter: (v: string[]) => void, val: string) => {
    setPage(1);
    setter(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  const filterSidebar = (
    <div className="glass-panel rounded-2xl p-5 space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-ivory">Filters</h2>
        <button onClick={resetFilters} className="text-xs text-gold hover:underline">
          Reset Filters
        </button>
      </div>

      {/* Listing Type */}
      <div>
        <div className="mb-2 text-[11px] uppercase tracking-wider text-stone">Listing Type</div>
        <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-ivory/10 bg-obsidian p-1">
          {(['all', 'rent', 'sale'] as const).map((t) => (
            <button
              key={t}
              onClick={() => { setListingType(t); setPage(1); }}
              className={`rounded-md py-1.5 text-xs font-medium capitalize transition ${
                listingType === t ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
              }`}
            >
              {t === 'sale' ? 'Buy' : t}
            </button>
          ))}
        </div>
      </div>

      {/* Bedrooms */}
      <div>
        <div className="mb-2 text-[11px] uppercase tracking-wider text-stone">Bedrooms</div>
        <div className="grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((b) => (
            <button
              key={b}
              onClick={() => { setBedrooms(bedrooms === b ? 0 : b); setPage(1); }}
              className={`rounded-lg border py-1.5 text-xs transition ${
                bedrooms === b
                  ? 'border-gold bg-gold/15 text-gold-light'
                  : 'border-ivory/[0.12] text-stone hover:border-ivory/30'
              }`}
            >
              {b === 4 ? '4+' : b}
            </button>
          ))}
        </div>
      </div>

      {/* Property Type */}
      <div>
        <div className="mb-2 text-[11px] uppercase tracking-wider text-stone">Property Type</div>
        <div className="space-y-2">
          {PROPERTY_TYPES.map((t) => (
            <label key={t} className="flex cursor-pointer items-center gap-2.5 text-xs text-ivory/85">
              <input
                type="checkbox"
                checked={selectedTypes.includes(t)}
                onChange={() => toggleArr(selectedTypes, setSelectedTypes, t)}
                className="h-3.5 w-3.5 accent-[#C9A96E]"
              />
              {t}
            </label>
          ))}
        </div>
      </div>

      {/* Furnishing */}
      <div>
        <div className="mb-2 text-[11px] uppercase tracking-wider text-stone">Furnishing Status</div>
        <div className="space-y-1.5">
          {FURNISHING_OPTS.map((f) => (
            <button
              key={f}
              onClick={() => { setFurnishing(furnishing === f ? '' : f); setPage(1); }}
              className={`block w-full rounded-lg border px-3 py-1.5 text-left text-xs transition ${
                furnishing === f
                  ? 'border-gold bg-gold/12 text-gold-light'
                  : 'border-ivory/10 text-stone hover:text-ivory'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Amenities */}
      <div>
        <div className="mb-2 text-[11px] uppercase tracking-wider text-stone">Amenities</div>
        <div className="flex flex-wrap gap-1.5">
          {AMENITY_CHIPS.map((a) => (
            <button
              key={a}
              onClick={() => toggleArr(amenityFilter, setAmenityFilter, a)}
              className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                amenityFilter.includes(a)
                  ? 'border-gold bg-gold/20 text-gold-light'
                  : 'border-ivory/[0.12] text-stone hover:border-ivory/30'
              }`}
            >
              {a}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1440px] px-5 py-10 md:px-8">
      {/* Header Row */}
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="font-serif text-4xl text-ivory">Curated Residences</h1>
          <p className="mt-1 text-xs text-stone">
            {filtered.length} Approved Residences · Transparent pricing &amp; verified labels
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-72 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone" />
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }}
              placeholder="Search neighborhood, residence..."
              className="input-luxury pl-9"
            />
          </div>

          <button
            onClick={() => setMobileFilters((v) => !v)}
            className="btn-ghost lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4 text-gold" />
            Filters
          </button>

          <div className="flex rounded-lg border border-ivory/[0.12] bg-surface p-1">
            <button
              onClick={() => setView('grid')}
              aria-label="Grid view"
              className={`rounded p-1.5 ${view === 'grid' ? 'bg-gold text-obsidian' : 'text-stone'}`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              onClick={() => setView('list')}
              aria-label="List view"
              className={`rounded p-1.5 ${view === 'list' ? 'bg-gold text-obsidian' : 'text-stone'}`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort residences"
            className="input-luxury w-auto"
          >
            <option value="featured">Sort: Featured</option>
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="area_desc">Area: Largest First</option>
          </select>
        </div>
      </div>

      {/* Layout Grid */}
      <div className="grid gap-7 lg:grid-cols-[270px_1fr]">
        <aside className="hidden lg:block">{filterSidebar}</aside>
        {mobileFilters && <div className="lg:hidden">{filterSidebar}</div>}

        <div>
          {paged.length === 0 ? (
            <div className="glass-panel rounded-2xl p-14 text-center">
              <p className="font-serif text-2xl text-ivory">No residences match your filters.</p>
              <p className="mt-2 text-xs text-stone">Try broadening your locality or clearing amenity tags.</p>
              <button onClick={resetFilters} className="btn-outline-gold mt-5">
                Reset Filters
              </button>
            </div>
          ) : (
            <div
              className={
                view === 'grid'
                  ? 'grid gap-5 sm:grid-cols-2 xl:grid-cols-3'
                  : 'flex flex-col gap-5'
              }
            >
              {paged.map((p) => (
                <PropertyCard key={p.id} property={p} layout={view} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-9 flex items-center justify-end gap-2">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  onClick={() => setPage(n)}
                  className={`h-9 w-9 rounded-lg border text-xs font-medium transition ${
                    page === n
                      ? 'border-gold bg-gold text-obsidian'
                      : 'border-ivory/15 text-stone hover:border-gold/50 hover:text-ivory'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Sticky Compare Bar */}
      {compareIds.length > 0 && (
        <div className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full border border-gold/45 bg-obsidian/92 px-5 py-2.5 shadow-glass backdrop-blur-xl">
          <ArrowLeftRight className="h-4 w-4 text-gold" />
          <span className="text-xs text-ivory">
            {compareIds.length} selected for comparison
          </span>
          <div className="hidden gap-1.5 sm:flex">
            {compareIds.map((id) => {
              const p = properties.find((x) => x.id === id);
              return p ? (
                <button
                  key={id}
                  onClick={() => toggleCompare(id)}
                  className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-[10px] text-stone hover:text-ivory"
                >
                  {p.listing_code} <X className="h-2.5 w-2.5" />
                </button>
              ) : null;
            })}
          </div>
          <Link to="/customer?tab=compare" className="btn-gold rounded-full px-4 py-1.5 text-xs">
            Compare
          </Link>
        </div>
      )}
    </div>
  );
}
