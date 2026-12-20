'use client';

import { useEffect } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __wsfDeferredPwaPrompt?: BeforeInstallPromptEvent | null;
  }
}

export function PwaInstallRegistrar() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore SW registration failures in unsupported/restricted environments
      });
    }

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      window.__wsfDeferredPwaPrompt = e as BeforeInstallPromptEvent;
      window.dispatchEvent(new Event('wsf-pwa-installable'));
    };

    const onAppInstalled = () => {
      window.__wsfDeferredPwaPrompt = null;
      try {
        localStorage.setItem('wsf_pwa_installed', '1');
        localStorage.setItem('wsf_student_pwa_prompt_seen', '1');
      } catch {
        // Ignore storage errors
      }
      window.dispatchEvent(new Event('wsf-pwa-installed'));
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  return null;
}
