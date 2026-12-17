'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, GraduationCap, LogIn, ArrowLeft, FileQuestion, Compass } from 'lucide-react';

export default function NotFound() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] flex flex-col items-center justify-center p-4 sm:p-6 transition-colors selection:bg-emerald-500 selection:text-white relative overflow-hidden">
      {/* Background ambient decorative glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden flex items-center justify-center">
        <div className="w-[500px] h-[500px] rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="w-[300px] h-[300px] rounded-full bg-slate-500/5 blur-2xl -translate-y-20 translate-x-20" />
      </div>

      <div className="relative z-10 max-w-lg w-full text-center space-y-6">
        {/* Visual 404 Badge */}
        <div className="inline-flex items-center justify-center">
          <div className="relative">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-gradient-to-tr from-emerald-600/20 to-emerald-400/10 border border-emerald-500/30 flex items-center justify-center shadow-lg shadow-emerald-500/10 backdrop-blur-md">
              <FileQuestion className="w-10 h-10 sm:w-12 sm:h-12 text-emerald-500 dark:text-emerald-400" />
            </div>
            <span className="absolute -top-2 -right-2 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-rose-500 text-white shadow-xs">
              404
            </span>
          </div>
        </div>

        {/* Text Details */}
        <div className="space-y-2">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-primary)] font-heading">
            Page Not Found
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-md mx-auto">
            The page or resource you are looking for doesn&apos;t exist, has been removed, or may have been relocated.
          </p>

          {/* Requested Path indicator */}
          {mounted && pathname && pathname !== '/' && (
            <div className="pt-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)] max-w-full truncate">
                <Compass className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="truncate">{pathname}</span>
              </span>
            </div>
          )}
        </div>

        {/* Helpful Shortcut Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left pt-2">
          <Link
            href="/student-login"
            className="p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-emerald-500/40 hover:shadow-md transition-all group"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <GraduationCap className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--text-primary)] truncate">Student Login</div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">Check hall tickets & schedule</div>
              </div>
            </div>
          </Link>

          <Link
            href="/login"
            className="p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-emerald-500/40 hover:shadow-md transition-all group"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-500 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <LogIn className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--text-primary)] truncate">College/Official Login</div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">College & judging console</div>
              </div>
            </div>
          </Link>
        </div>

        {/* Primary Action Buttons */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all active:scale-[0.98]"
          >
            <Home className="w-4 h-4" />
            <span>Return to Homepage</span>
          </Link>

          <button
            onClick={() => window.history.back()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] font-semibold text-xs transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Go Back</span>
          </button>
        </div>

        {/* Footer Note */}
        <p className="text-[11px] text-[var(--text-muted)] pt-4">
          14th State Wafy Wafiyya Arts Fest • Coordination of Islamic Colleges (CIC) & WSF
        </p>
      </div>
    </div>
  );
}
