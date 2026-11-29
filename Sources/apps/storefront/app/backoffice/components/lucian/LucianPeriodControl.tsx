// Lucian UX/UI Prompt #047 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#047
'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface PeriodOption<T extends string = string> {
  id: T;
  label: string;
}

interface LucianPeriodControlProps<T extends string = string> {
  options: readonly PeriodOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
}

export function LucianPeriodControl<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel = 'Chọn khoảng thời gian',
}: LucianPeriodControlProps<T>) {
  const segRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLSpanElement>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const prevIndexRef = useRef<number>(
    Math.max(0, options.findIndex((o) => o.id === value))
  );
  const [dirClass, setDirClass] = useState<'go-r' | 'go-l' | ''>('');

  const activeIndex = Math.max(0, options.findIndex((o) => o.id === value));

  useEffect(() => {
    const seg = segRef.current;
    const knob = knobRef.current;
    const btn = btnRefs.current[activeIndex];
    if (!seg || !knob || !btn) return;

    const prev = prevIndexRef.current;
    if (prev !== activeIndex) {
      setDirClass(activeIndex > prev ? 'go-r' : 'go-l');
      prevIndexRef.current = activeIndex;
    }

    const updateKnob = () => {
      knob.style.setProperty('--l', `${btn.offsetLeft}px`);
      knob.style.setProperty(
        '--r',
        `${seg.clientWidth - btn.offsetLeft - btn.offsetWidth}px`
      );
    };

    updateKnob();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateKnob);
      ro.observe(seg);
      return () => ro.disconnect();
    }
  }, [activeIndex, options.length]);

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const d =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!d) return;
    e.preventDefault();
    const nextIdx = (idx + d + options.length) % options.length;
    onChange(options[nextIdx].id);
    btnRefs.current[nextIdx]?.focus();
  };

  return (
    <div
      ref={segRef}
      className={`ux u047-seg ${dirClass}`}
      role="radiogroup"
      aria-label={ariaLabel}
    >
      <span ref={knobRef} className="u047-knob" aria-hidden="true" />
      {options.map((opt, idx) => {
        const checked = opt.id === value;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            className="u047-opt"
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(opt.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
