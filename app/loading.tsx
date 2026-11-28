import React from 'react';

export default function Loading() {
  return (
    <div className="fixed inset-0 z-[9999] bg-[#4537D4] flex flex-col items-center justify-center overflow-hidden select-none">
      {/* Fullscreen Video Animation: Desktop Landscape */}
      <video
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        className="hidden sm:block absolute inset-0 w-full h-full object-cover"
      >
        <source src="/videos/fest-logo-animation.mp4" type="video/mp4" />
      </video>

      {/* Fullscreen Video Animation: Mobile Portrait */}
      <video
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        className="block sm:hidden absolute inset-0 w-full h-full object-cover"
      >
        <source src="/videos/fest-logo-animation-portrait.mp4" type="video/mp4" />
      </video>

      {/* Minimalist Floating Status */}
      <div className="absolute bottom-7 z-20 flex flex-col items-center gap-2 pointer-events-none">
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/40 backdrop-blur-md border border-white/10 text-[11px] text-white/85 font-medium shadow-sm">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
          <span>Loading...</span>
        </div>
        <div className="w-20 h-0.5 rounded-full bg-white/20 overflow-hidden">
          <div className="h-full bg-amber-400 rounded-full animate-indeterminate" />
        </div>
      </div>
    </div>
  );
}

