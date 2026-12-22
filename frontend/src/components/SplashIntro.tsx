import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { markSplashDone } from "../lib/splash";

const EASE = [0.65, 0, 0.35, 1] as const;
const RINGS = [
  { from: 32, to: 24, start: 0.1 },
  { from: 40, to: 40, start: 1.15 },
];

export function SplashIntro() {
  const [visible, setVisible] = useState(true);
  // A short, skippable brand intro, so it plays fully even with reduced motion on.
  const reduced = false;

  useEffect(() => {
    const close = () => {
      setVisible(false);
      markSplashDone();
    };
    const timer = window.setTimeout(close, reduced ? 600 : 3500);
    const skip = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("keydown", skip);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", skip);
    };
  }, [reduced]);

  return (
    <MotionConfig reducedMotion="never">
    <AnimatePresence>
      {visible && (
        <motion.div
          key="splash"
          role="status"
          aria-label="Loading TwinLife AI"
          onClick={() => {
            setVisible(false);
            markSplashDone();
          }}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.6, ease: EASE }}
          style={{ willChange: "opacity, transform" }}
          className="fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center bg-ink"
        >
          <motion.div
            className="absolute h-72 w-72 rounded-full bg-gold/10 blur-3xl"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 0.6, scale: 1 }}
            transition={{ duration: 1.8, delay: 0.8, ease: "easeOut" }}
            style={{ willChange: "opacity, transform" }}
          />
          <svg viewBox="8 12 48 40" className="relative h-40 w-48 sm:h-52 sm:w-64" aria-hidden>
            <defs>
              <linearGradient id="splash-gold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#F5E6B8" />
                <stop offset="0.5" stopColor="#D4AF37" />
                <stop offset="1" stopColor="#8C6A1F" />
              </linearGradient>
            </defs>
            {RINGS.map((ring) => (
              <motion.g
                key={ring.from}
                initial={{ x: 0 }}
                animate={{ x: ring.to - ring.from }}
                transition={{ delay: ring.start + 0.7, duration: 0.7, ease: EASE }}
              >
                {/* SVG circles stroke clockwise; rotate(-90) starts the stroke at 12 o'clock */}
                <motion.circle
                  cx={ring.from}
                  cy="32"
                  r="13"
                  transform={`rotate(-90 ${ring.from} 32)`}
                  fill="none"
                  stroke="url(#splash-gold)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{
                    pathLength: { delay: ring.start, duration: 0.95, ease: EASE },
                    opacity: { delay: ring.start, duration: 0.15 },
                  }}
                />
              </motion.g>
            ))}
          </svg>
          <motion.p
            className="relative mt-6 font-display text-2xl font-semibold tracking-[0.2em] uppercase"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0.3 : 0.8, delay: reduced ? 0 : 2.0, ease: EASE }}
          >
            <span className="text-metal">TwinLife</span> <span className="text-taupe">AI</span>
          </motion.p>
          <motion.span
            className="relative mt-3 h-px w-40 origin-center bg-gradient-to-r from-transparent via-gold to-transparent"
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: 1 }}
            transition={{ duration: reduced ? 0.3 : 0.7, delay: reduced ? 0 : 2.4, ease: EASE }}
          />
        </motion.div>
      )}
    </AnimatePresence>
    </MotionConfig>
  );
}
