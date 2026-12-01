'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AppuppanTaadiSeedSVG } from './SunlitArtwork';

interface GentleAscentPreloaderProps {
  onComplete: () => void;
}

const POLLEN_PARTICLES = Array.from({ length: 16 }, (_, i) => ({
  id: i,
  dx: (Math.cos((i / 16) * Math.PI * 2) * (48 + (i % 4) * 28)),
  dy: (Math.sin((i / 16) * Math.PI * 2) * (36 + (i % 3) * 24)) - 30,
  size: 4 + (i % 4) * 2,
  delay: 1.35 + (i % 5) * 0.06,
}));

export function GentleAscentPreloader({ onComplete }: GentleAscentPreloaderProps) {
  const [visible, setVisible] = useState(true);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const touchTimer = setTimeout(() => setTouched(true), 1350);
    const doneTimer = setTimeout(() => {
      setVisible(false);
    }, 2450);

    return () => {
      clearTimeout(touchTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  return (
    <AnimatePresence onExitComplete={onComplete}>
      {visible && (
        <motion.div
          key="gentle-ascent-preloader"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            filter: 'blur(8px)',
            transition: { duration: 0.85, ease: [0.22, 1, 0.36, 1] },
          }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden"
          style={{
            background:
              'linear-gradient(155deg, #FFD23F 0%, #FFB800 45%, #FF8A00 100%)',
          }}
        >
          {/* Soft morning sunbeam */}
          <div
            className="pointer-events-none absolute -top-24 -left-24 w-[480px] h-[480px] rounded-full blur-3xl opacity-60"
            style={{
              background:
                'radial-gradient(circle, rgba(255,250,220,0.9) 0%, transparent 70%)',
            }}
          />

          {/* Luminous descending Appuppan Taadi seed */}
          <motion.div
            initial={{ y: '-42vh', x: '18vw', rotate: -14, opacity: 0 }}
            animate={{
              y: ['-42vh', '-12vh', '22vh'],
              x: ['18vw', '-6vw', '-24vw'],
              rotate: [-14, 8, -5],
              opacity: [0, 1, 1],
            }}
            transition={{
              duration: 1.45,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative z-20"
          >
            <AppuppanTaadiSeedSVG className="w-20 h-24 drop-shadow-[0_0_18px_rgba(255,253,240,0.95)]" glow idSuffix="preloader" />
          </motion.div>

          {/* Soft light ripple & golden pollen burst when touching bottom-left stalks */}
          {touched && (
            <div className="pointer-events-none absolute left-[24%] bottom-[22%] z-10">
              <motion.div
                initial={{ scale: 0.2, opacity: 0.85 }}
                animate={{ scale: 3.4, opacity: 0 }}
                transition={{ duration: 1.15, ease: [0.22, 1, 0.36, 1] }}
                className="w-28 h-28 -ml-14 -mt-14 rounded-full border-2 border-[#FFF8E7]/80 bg-[#FFF3C4]/30"
              />
              {POLLEN_PARTICLES.map((p) => (
                <motion.span
                  key={p.id}
                  initial={{ x: 0, y: 0, opacity: 0.95, scale: 1 }}
                  animate={{
                    x: p.dx,
                    y: p.dy,
                    opacity: 0,
                    scale: 0.3,
                  }}
                  transition={{
                    duration: 1.1,
                    delay: p.delay - 1.35,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  style={{ width: p.size, height: p.size }}
                  className="absolute rounded-full bg-[#FFFDF2] shadow-[0_0_10px_#FFF8E7]"
                />
              ))}
            </div>
          )}

          {/* Subtle poetic whisper */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="absolute bottom-14 text-center px-6"
          >
            <p className="font-malayalam text-sm sm:text-base font-semibold text-[#3D2409]/85 tracking-wide">
              ഇസ്ലാം: ലളിതം സുന്ദരം
            </p>
            <p className="font-display italic text-lg sm:text-xl text-[#3D2409]/75 mt-0.5">
              Wafy State Arts Fest 2026
            </p>
          </motion.div>

          <button
            type="button"
            onClick={() => setVisible(false)}
            className="absolute bottom-6 right-6 px-3.5 py-1.5 rounded-full text-xs font-body font-semibold text-[#3D2409]/80 bg-[#FFF8E7]/50 hover:bg-[#FFF8E7]/80 backdrop-blur-sm transition-colors cursor-pointer"
          >
            Enter Fest →
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
