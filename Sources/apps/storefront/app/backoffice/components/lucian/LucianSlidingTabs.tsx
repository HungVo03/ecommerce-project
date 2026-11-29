// Lucian UX/UI Prompt #039 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#039
'use client';

import React, { useEffect, useRef } from 'react';
import './lucian-dashboard.css';

export interface SlidingTabOption<T extends string = string> {
  id: T;
  label: string;
}

interface LucianSlidingTabsProps<T extends string = string> {
  tabs: readonly SlidingTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
}

export function LucianSlidingTabs<T extends string = string>({
  tabs,
  value,
  onChange,
  ariaLabel = 'Chế độ xem báo cáo',
}: LucianSlidingTabsProps<T>) {
  const pillRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const firstMountRef = useRef(true);

  const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === value));

  useEffect(() => {
    const pill = pillRef.current;
    const activeTab = tabRefs.current[activeIndex];
    if (!pill || !activeTab) return;

    const place = (animate: boolean) => {
      if (!animate) pill.style.transition = 'none';
      pill.style.setProperty('--x', `${activeTab.offsetLeft}px`);
      pill.style.setProperty('--w', `${activeTab.offsetWidth}px`);
      if (!animate) {
        void pill.offsetWidth;
        pill.style.transition = '';
      }
    };

    place(!firstMountRef.current);
    firstMountRef.current = false;

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => place(false));
      ro.observe(activeTab);
      return () => ro.disconnect();
    }
  }, [activeIndex, tabs.length]);

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const nextIdx = (idx + d + tabs.length) % tabs.length;
    onChange(tabs[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <div className="ux u039">
      <div className="u039-tabs" role="tablist" aria-label={ariaLabel}>
        <span ref={pillRef} className="u039-pill" aria-hidden="true" />
        {tabs.map((tab, idx) => {
          const selected = tab.id === value;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              className="u039-tab"
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
