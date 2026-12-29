import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ArrowRight } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../context/AppContext';

const DUST = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${6 + ((i * 37) % 88)}%`,
  top: `${10 + ((i * 23) % 80)}%`,
  size: 2 + (i % 3),
  delay: (i % 6) * 0.65,
  dur: 5.5 + (i % 4) * 1.4,
}));

export function WelcomePage() {
  const navigate = useNavigate();
  const { user } = useApp();
  const lineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!lineRef.current) return;
    gsap.fromTo(
      lineRef.current,
      { scaleX: 0, opacity: 0 },
      { scaleX: 1, opacity: 1, duration: 1.35, delay: 0.35, ease: 'power3.out' },
    );
  }, []);

  return (
    <main className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-obsidian text-ivory">
      {/* Dramatic Twilight Villa Background */}
      <div className="absolute inset-0">
        <img
          src="https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=2200&q=90"
          alt="Luxury glass residence overlooking twilight infinity pool"
          className="h-full w-full scale-[1.03] object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(11,11,13,0.34)_0%,rgba(11,11,13,0.78)_68%,rgba(11,11,13,0.96)_100%)]" />
        <div className="absolute inset-0 bg-gradient-to-b from-obsidian/55 via-transparent to-obsidian/90" />
      </div>

      {/* Subtle Ambient Gold Glow */}
      <motion.div
        initial={{ opacity: 0.12 }}
        animate={{ opacity: [0.12, 0.24, 0.12] }}
        transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute h-[420px] w-[420px] rounded-full bg-gold/20 blur-[120px]"
      />

      {/* Drifting Champagne-Gold Atmospheric Particles */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {DUST.map((d) => (
          <motion.span
            key={d.id}
            initial={{ opacity: 0, y: 0 }}
            animate={{ opacity: [0, 0.55, 0], y: [-8, -56] }}
            transition={{ duration: d.dur, delay: d.delay, repeat: Infinity, ease: 'easeInOut' }}
            style={{ left: d.left, top: d.top, width: d.size, height: d.size }}
            className="absolute rounded-full bg-gold-light blur-[0.4px]"
          />
        ))}
      </div>

      {/* Centered Identity */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex flex-col items-center px-6 text-center"
      >
        <BrandLogo size="lg" />

        {/* Thin Gold Hairline Divider with Center Diamond (GSAP draw-in) */}
        <div ref={lineRef} className="my-6 flex w-64 origin-center items-center gap-3">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent to-gold/80" />
          <div className="h-2 w-2 rotate-45 bg-gold shadow-gold" />
          <div className="h-px flex-1 bg-gradient-to-l from-transparent to-gold/80" />
        </div>

        <p className="font-serif text-xl italic tracking-wide text-ivory/90 md:text-2xl">
          Experience the art of living.
        </p>

        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => navigate(user ? '/home' : '/auth')}
          className="group mt-10 inline-flex items-center gap-3 rounded-full border border-gold/65 bg-obsidian/55 px-9 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-ivory backdrop-blur-md transition hover:border-gold hover:bg-gold hover:text-obsidian hover:shadow-gold"
        >
          {user ? 'Enter Experience' : 'Sign In to Enter'}
          <ArrowRight className="h-4 w-4 text-gold transition group-hover:translate-x-1 group-hover:text-obsidian" />
        </motion.button>
      </motion.div>

      {/* Bottom Corner Micro-Captions */}
      <div className="absolute bottom-6 left-6 right-6 z-10 flex flex-col items-center justify-between gap-2 text-[10px] uppercase tracking-[0.24em] text-stone/80 sm:flex-row">
        <span>Architectural Discovery · Verified Homes</span>
        <span>Private Real Estate</span>
      </div>
    </main>
  );
}
