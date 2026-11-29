'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'cungtea_a2hs_dismissed_v1';

export default function InstallPromptBanner() {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);

    if (isStandalone) return;

    try {
      if (window.localStorage.getItem(DISMISS_KEY) === '1') return;
    } catch {
      // Ignore storage read errors
    }

    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);

    if (isIos && isSafari) {
      setIsIosSafari(true);
      setVisible(true);
    }

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setVisible(true);
    };

    const onAppInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (!visible || pathname?.startsWith('/backoffice') || pathname?.startsWith('/login')) {
    return null;
  }

  const handleDismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage write errors
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setVisible(false);
    }
    setDeferredPrompt(null);
  };

  return (
    <div className="md:hidden fixed bottom-[74px] inset-x-3 z-30 pb-[env(safe-area-inset-bottom)] pointer-events-none">
      <div className="pointer-events-auto max-w-md mx-auto rounded-2xl bg-[#2B231D]/95 dark:bg-[#1C1A18]/95 text-[#FAF8F5] dark:text-[#EFE9DE] border border-[#D99B52]/30 shadow-xl backdrop-blur-md px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#D99B52] text-[#161513] font-brand font-semibold text-base flex items-center justify-center shrink-0">
            C
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">Cài Cưng Tea lên màn hình chính</p>
            <p className="text-[10px] text-[#E8E2D8]/80 dark:text-[#AAA398] truncate flex items-center gap-1">
              {isIosSafari ? (
                <>
                  <span>Bấm</span>
                  <Share className="w-3 h-3 text-[#D99B52] inline shrink-0" />
                  <span>→ &ldquo;Thêm vào MH chính&rdquo;</span>
                </>
              ) : (
                'Đặt trà nhanh như app, không cần tải từ store'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isIosSafari && deferredPrompt && (
            <button
              type="button"
              onClick={handleInstall}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#D99B52] text-[#161513] text-[11px] font-bold hover:brightness-105 active:scale-95 transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Cài đặt</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Đóng gợi ý cài đặt ứng dụng"
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#E8E2D8]/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
