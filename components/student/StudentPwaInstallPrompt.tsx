'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { Download, Share, X, Smartphone } from 'lucide-react';
import type { BeforeInstallPromptEvent } from '@/components/pwa/PwaInstallRegistrar';

const PROMPT_SEEN_KEY = 'wsf_student_pwa_prompt_seen';
const PWA_INSTALLED_KEY = 'wsf_pwa_installed';

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((window.navigator as { standalone?: boolean }).standalone)
  );
}

function isIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isWebkit = /WebKit/.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
  return isIos && isWebkit;
}

export function StudentPwaInstallPrompt() {
  const [visible, setVisible] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosDevice, setIosDevice] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (isRunningStandalone()) return;

    try {
      if (
        localStorage.getItem(PWA_INSTALLED_KEY) === '1' ||
        localStorage.getItem(PROMPT_SEEN_KEY) === '1'
      ) {
        return;
      }
    } catch {
      return;
    }

    setIosDevice(isIosSafari());
    if (window.__wsfDeferredPwaPrompt) {
      setDeferredPrompt(window.__wsfDeferredPwaPrompt);
    }

    const showTimer = setTimeout(() => {
      setVisible(true);
    }, 600);

    const onInstallable = () => {
      if (window.__wsfDeferredPwaPrompt) {
        setDeferredPrompt(window.__wsfDeferredPwaPrompt);
      }
    };

    const onInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('wsf-pwa-installable', onInstallable);
    window.addEventListener('wsf-pwa-installed', onInstalled);

    return () => {
      clearTimeout(showTimer);
      window.removeEventListener('wsf-pwa-installable', onInstallable);
      window.removeEventListener('wsf-pwa-installed', onInstalled);
    };
  }, []);

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(PROMPT_SEEN_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstall = async () => {
    const promptEvent = deferredPrompt || window.__wsfDeferredPwaPrompt;
    if (!promptEvent) return;
    setInstalling(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      window.__wsfDeferredPwaPrompt = null;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        try {
          localStorage.setItem(PWA_INSTALLED_KEY, '1');
          localStorage.setItem(PROMPT_SEEN_KEY, '1');
        } catch {
          // Ignore storage errors
        }
        setVisible(false);
      } else {
        dismiss();
      }
    } finally {
      setInstalling(false);
    }
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Install Wafy Fest App"
      className="fixed inset-x-3 bottom-20 md:inset-x-auto md:right-6 md:bottom-6 z-50 md:w-[380px] rounded-2xl border border-emerald-500/30 bg-[var(--bg-surface)]/95 backdrop-blur-xl p-4 shadow-[0_18px_48px_rgba(0,0,0,0.22)] animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss install prompt"
        className="absolute top-3 right-3 p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="flex items-start gap-3.5 pr-6">
        <div className="shrink-0 w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center p-1.5">
          <Image
            src="/images/fest-emblem.png"
            alt="Wafy Fest App Icon"
            width={40}
            height={40}
            className="w-full h-full object-contain"
          />
        </div>
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-0.5">
            <Smartphone className="w-3 h-3" />
            <span>Student App</span>
          </div>
          <h3 className="text-sm font-bold text-[var(--text-primary)] leading-snug">
            Install Wafy Fest Portal
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
            Add to your home screen for quick access to your schedule, stage calls, and results.
          </p>
        </div>
      </div>

      <div className="mt-3.5">
        {deferredPrompt ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleInstall}
              disabled={installing}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{installing ? 'Installing...' : 'Install App'}</span>
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="px-3.5 py-2.5 rounded-xl border border-[var(--border-medium)] text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              Not now
            </button>
          </div>
        ) : iosDevice ? (
          <div className="rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] px-3 py-2.5 text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2">
            <span>
              Tap <Share className="inline w-3.5 h-3.5 mx-0.5 text-emerald-600 dark:text-emerald-400" />{' '}
              <strong>Share</strong> then <strong>Add to Home Screen</strong>
            </span>
            <button
              type="button"
              onClick={dismiss}
              className="shrink-0 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Got it
            </button>
          </div>
        ) : (
          <div className="rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] px-3 py-2.5 text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2">
            <span>
              Open browser menu (<strong>⋮</strong>) and tap <strong>Install app</strong> / <strong>Add to Home screen</strong>
            </span>
            <button
              type="button"
              onClick={dismiss}
              className="shrink-0 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Got it
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
