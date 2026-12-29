import confetti from 'canvas-confetti';

/** Subtle luxury champagne-gold & warm-ivory celebration burst */
export function celebrateGold() {
  try {
    confetti({
      particleCount: 42,
      spread: 62,
      startVelocity: 26,
      gravity: 0.72,
      ticks: 130,
      origin: { y: 0.62 },
      colors: ['#C9A96E', '#DFC592', '#F4EFE6', '#9D8252'],
      disableForReducedMotion: true,
    });
  } catch {
    // ignore in headless/non-canvas contexts
  }
}
