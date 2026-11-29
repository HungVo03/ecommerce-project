// Lucian UX/UI Prompt #039 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#039
'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import '../app/backoffice/components/lucian/lucian-dashboard.css';

export interface NavTabItem {
  href: string;
  label: string;
  showMemberDot?: boolean;
}

interface SlidingNavLinksProps {
  items: readonly NavTabItem[];
  pathname: string | null;
  ariaLabel?: string;
}

export function SlidingNavLinks({
  items,
  pathname,
  ariaLabel = 'Điều hướng chính',
}: SlidingNavLinksProps) {
  const pillRef = useRef<HTMLSpanElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const firstMountRef = useRef(true);

  const activeIndex = items.findIndex((item) =>
    item.href === '/'
      ? pathname === '/'
      : pathname === item.href || Boolean(pathname?.startsWith(`${item.href}/`))
  );

  useEffect(() => {
    const pill = pillRef.current;
    if (!pill) return;

    if (activeIndex < 0) {
      pill.style.opacity = '0';
      return;
    }

    const activeLink = linkRefs.current[activeIndex];
    if (!activeLink) return;

    let cancelled = false;

    const place = (animate: boolean) => {
      if (cancelled) return;
      if (!animate) pill.style.transition = 'none';
      pill.style.opacity = '1';
      pill.style.setProperty('--x', `${activeLink.offsetLeft}px`);
      pill.style.setProperty('--w', `${activeLink.offsetWidth}px`);
      if (!animate) {
        void pill.offsetWidth;
        pill.style.transition = '';
      }
    };

    place(!firstMountRef.current);
    firstMountRef.current = false;

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        place(false);
      });
    }

    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => place(false));
      ro.observe(activeLink);
      if (tabsRef.current) {
        ro.observe(tabsRef.current);
      }
    }

    return () => {
      cancelled = true;
      ro?.disconnect();
    };
  }, [activeIndex, items.length]);

  return (
    <nav aria-label={ariaLabel} className="hidden lg:flex lg:items-center lg:justify-center min-w-0 shrink">
      <div className="ux u039 u039-nav">
        <div ref={tabsRef} className="u039-tabs">
          <span ref={pillRef} className="u039-pill" aria-hidden="true" />
          {items.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <Link
                key={item.href}
                ref={(el) => {
                  linkRefs.current[idx] = el;
                }}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className="u039-tab"
              >
                <span>{item.label}</span>
                {item.showMemberDot && (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[#4CC38A] shrink-0"
                  />
                )}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
