import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/**
 * Ultra-smooth inertial Lenis scrolling synced to GSAP ScrollTrigger.
 * Automatically disabled on full-bleed 3D / Map views so wheel events control zoom cleanly.
 */
export function SmoothScroll() {
  const { pathname } = useLocation();
  const isInteractiveCanvas = pathname.startsWith('/map');

  useEffect(() => {
    if (isInteractiveCanvas) return;

    const lenis = new Lenis({
      duration: 1.18,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    lenis.on('scroll', ScrollTrigger.update);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, [isInteractiveCanvas]);

  return null;
}
