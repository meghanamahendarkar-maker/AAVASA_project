import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PropertyCard } from '../components/PropertyCard';

gsap.registerPlugin(ScrollTrigger);

const LOCATIONS = [
  { city: 'Mumbai', subtitle: 'Worli · Bandra West · Altamount', img: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=900&q=80' },
  { city: 'Bengaluru', subtitle: 'Indiranagar · Koramangala', img: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=900&q=80' },
  { city: 'Hyderabad', subtitle: 'Jubilee Hills Ridge', img: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=80' },
  { city: 'Alibaug', subtitle: 'Mandwa Seafront', img: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=900&q=80' },
];

export function HomePage() {
  const { properties } = useApp();
  const navigate = useNavigate();
  const [listingType, setListingType] = useState<'rent' | 'sale'>('rent');
  const [query, setQuery] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [budget, setBudget] = useState('');
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const heroImgRef = useRef<HTMLImageElement | null>(null);
  const heroTextRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      if (heroTextRef.current) {
        gsap.from(heroTextRef.current.children, {
          y: 28,
          opacity: 0,
          duration: 0.9,
          stagger: 0.12,
          ease: 'power3.out',
        });
      }
      if (heroImgRef.current && heroSectionRef.current) {
        gsap.to(heroImgRef.current, {
          yPercent: 14,
          scale: 1.06,
          ease: 'none',
          scrollTrigger: {
            trigger: heroSectionRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        });
      }
    }, heroSectionRef);
    return () => ctx.revert();
  }, []);

  const featured = properties.filter((p) => p.status === 'approved').slice(0, 3);
  const recent = properties.filter((p) => p.status === 'approved').slice(3, 6);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    params.set('type', listingType);
    if (query.trim()) params.set('q', query.trim());
    if (bedrooms) params.set('bedrooms', bedrooms);
    if (budget) params.set('budget', budget);
    navigate(`/properties?${params.toString()}`);
  };

  return (
    <div className="bg-obsidian">
      {/* Cinematic Hero */}
      <section ref={heroSectionRef} className="relative overflow-hidden border-b border-ivory/[0.06]">
        <div className="relative mx-auto flex min-h-[540px] max-w-[1440px] flex-col justify-between px-6 pb-10 pt-16 md:min-h-[600px] md:px-10 md:pt-24">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <img
              ref={heroImgRef}
              src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=2000&q=88"
              alt="Double-height twilight penthouse living room"
              className="h-full w-full object-cover object-center opacity-55 will-change-transform"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-obsidian via-obsidian/80 to-obsidian/15" />
            <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-transparent to-obsidian/45" />
          </div>

          <div
            ref={heroTextRef}
            className="relative z-10 max-w-xl"
          >
            <span className="text-[11px] font-medium uppercase tracking-[0.28em] text-gold">
              Collection 2026
            </span>
            <h1 className="mt-4 font-serif text-4xl font-medium leading-[1.06] text-ivory sm:text-5xl md:text-[62px]">
              Residences Curated for Quiet Luxury.
            </h1>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-ivory/75 md:text-[15px]">
              Discover verified homes, explore photos, floor plans, and videos,
              and compare transparent rental and sale costs with confidence.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/properties" className="btn-gold">
                Explore Residences
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/map" className="btn-outline-gold">
                <MapPin className="h-4 w-4" />
                Explore Map
              </Link>
            </div>
          </div>

          {/* Floating Glass Search Bar */}
          <form
            onSubmit={handleSearch}
            className="glass-panel-gold relative z-10 mt-12 grid gap-2.5 rounded-2xl p-2.5 shadow-glass md:grid-cols-[150px_1fr_170px_150px_130px]"
          >
            <select
              value={listingType}
              onChange={(e) => setListingType(e.target.value as 'rent' | 'sale')}
              aria-label="Listing type"
              className="rounded-xl border border-ivory/10 bg-[#121216] px-3.5 py-3 text-sm text-ivory outline-none focus:border-gold/60"
            >
              <option value="rent">Rent</option>
              <option value="sale">Buy</option>
            </select>
            <div className="relative flex items-center">
              <MapPin className="pointer-events-none absolute left-3.5 h-4 w-4 text-gold/80" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="City, locality, or residence name..."
                className="w-full rounded-xl border border-ivory/10 bg-[#121216] py-3 pl-10 pr-3.5 text-sm text-ivory placeholder:text-stone/65 outline-none focus:border-gold/60"
              />
            </div>
            <select
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              aria-label="Budget"
              className="rounded-xl border border-ivory/10 bg-[#121216] px-3.5 py-3 text-sm text-ivory outline-none focus:border-gold/60"
            >
              <option value="">Any Budget</option>
              <option value="150000">Up to ₹1.5L / mo</option>
              <option value="250000">Up to ₹2.5L / mo</option>
              <option value="70000000">Up to ₹7 Cr</option>
              <option value="150000000">Up to ₹15 Cr</option>
            </select>
            <select
              value={bedrooms}
              onChange={(e) => setBedrooms(e.target.value)}
              aria-label="Bedrooms"
              className="rounded-xl border border-ivory/10 bg-[#121216] px-3.5 py-3 text-sm text-ivory outline-none focus:border-gold/60"
            >
              <option value="">Bedrooms</option>
              <option value="2">2+ BHK</option>
              <option value="3">3+ BHK</option>
              <option value="4">4+ BHK</option>
            </select>
            <button type="submit" className="btn-gold rounded-xl py-3">
              Search
            </button>
          </form>
        </div>
      </section>

      {/* Featured Residences */}
      <section className="mx-auto max-w-[1440px] px-6 py-16 md:px-10">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <span className="text-[10px] font-medium uppercase tracking-[0.26em] text-gold">
              Approved Portfolio
            </span>
            <h2 className="mt-1.5 font-serif text-3xl text-ivory md:text-4xl">
              Featured Residences
            </h2>
          </div>
          <Link
            to="/properties"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gold-light transition hover:gap-2.5"
          >
            View All <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {featured.length === 0 ? (
          <div className="glass-panel rounded-2xl p-12 text-center">
            <h3 className="font-serif text-2xl text-ivory">No published residences yet</h3>
            <p className="mx-auto mt-2 max-w-md text-xs text-stone">
              Only real, Admin-approved properties appear here. Verified builders can submit listings from the Builder Portal.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Link to="/builder" className="btn-gold text-xs">Submit First Listing</Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            {featured.map((p, idx) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.55, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
              >
                <PropertyCard property={p} />
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {/* Featured Locations */}
      <section className="mx-auto max-w-[1440px] px-6 py-16 md:px-10">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <span className="text-[10px] font-medium uppercase tracking-[0.26em] text-gold">
              Addresses
            </span>
            <h2 className="mt-1.5 font-serif text-3xl text-ivory md:text-4xl">
              Featured Locations
            </h2>
          </div>
          <Link to="/map" className="inline-flex items-center gap-1.5 text-xs font-medium text-gold-light">
            Explore Map <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {LOCATIONS.map((loc, idx) => (
            <motion.div
              key={loc.city}
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.58, delay: idx * 0.07, ease: [0.22, 1, 0.36, 1] }}
            >
              <Link
                to={`/properties?q=${encodeURIComponent(loc.city)}`}
                className="group relative block overflow-hidden rounded-xl border border-ivory/[0.08] bg-surface"
              >
                <img
                  src={loc.img}
                  alt={loc.city}
                  loading="lazy"
                  className="aspect-[4/5] w-full object-cover transition duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/25 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4">
                  <h3 className="font-serif text-2xl text-ivory">{loc.city}</h3>
                  <p className="text-[11px] text-ivory/75">{loc.subtitle}</p>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Recently Added */}
      {recent.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-6 pb-16 md:px-10">
          <div className="mb-8">
            <span className="text-[10px] font-medium uppercase tracking-[0.26em] text-gold">
              Just Published
            </span>
            <h2 className="mt-1.5 font-serif text-3xl text-ivory md:text-4xl">
              Recently Added
            </h2>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {recent.map((p) => (
              <PropertyCard key={p.id} property={p} />
            ))}
          </div>
        </section>
      )}

      {/* Platform Standards (No fabricated testimonials!) */}
      <section className="border-t border-ivory/[0.06] bg-[#0F0F13]">
        <div className="mx-auto max-w-[1440px] px-6 py-16 md:px-10">
          <h2 className="text-center font-serif text-3xl text-ivory">
            Built on Verified Information
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                title: 'Zero Fake Listings',
                text: 'Every residence shown on AAVASA is submitted by an Admin-verified builder and stored persistently in the backend database.',
              },
              {
                title: 'Private Per-Account Data',
                text: 'Builders only access their own listings, enquiries, and visits. Customers only access their own saved homes and requests.',
              },
              {
                title: 'Verified Media & Plans',
                text: 'Builders submit real photos, videos, and floor plans directly into the Admin review queue before listings go live.',
              },
            ].map((item) => (
              <div key={item.title} className="glass-panel rounded-2xl p-6">
                <h3 className="font-serif text-2xl text-gold-light">{item.title}</h3>
                <p className="mt-3 text-xs leading-relaxed text-stone">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
