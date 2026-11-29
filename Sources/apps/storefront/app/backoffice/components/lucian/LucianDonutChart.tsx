// Lucian UX/UI Prompt #097 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#097
'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface DonutCategoryItem {
  name: string;
  rev: number;
  cups: number;
  color: string;
}

interface LucianDonutChartProps {
  title?: string;
  subtitle?: string;
  items: DonutCategoryItem[];
  formatCompactVnd: (amount: number) => string;
  formatVnd: (amount: number) => string;
}

const RADIUS = 80;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const GAP = 3;

export function LucianDonutChart({
  title = 'Cơ cấu danh mục',
  subtitle = 'Tỷ trọng doanh thu',
  items,
  formatCompactVnd,
  formatVnd,
}: LucianDonutChartProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const segRefs = useRef<Array<SVGCircleElement | null>>([]);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [enabled, setEnabled] = useState<boolean[]>(() => items.map(() => true));
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const [fractions, setFractions] = useState<number[]>(() => items.map(() => 0));
  const [shownTotal, setShownTotal] = useState<number>(0);

  const fractionsRef = useRef<number[]>(fractions);
  fractionsRef.current = fractions;
  const shownTotalRef = useRef<number>(shownTotal);
  shownTotalRef.current = shownTotal;

  // Reset enabled array if item count changes
  useEffect(() => {
    setEnabled((prev) =>
      prev.length === items.length ? prev : items.map(() => true)
    );
    setActiveIdx(-1);
  }, [items.length]);

  const activeTotal = useMemo(
    () => items.reduce((sum, item, idx) => sum + (enabled[idx] ? item.rev : 0), 0),
    [items, enabled]
  );

  const fullTotal = useMemo(
    () => items.reduce((sum, item) => sum + item.rev, 0),
    [items]
  );

  // Morph slice fractions on mount or when items/enabled change
  useEffect(() => {
    const rm =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target = items.map((d, i) =>
      enabled[i] && activeTotal > 0 ? d.rev / activeTotal : 0
    );
    const from =
      fractionsRef.current.length === target.length
        ? fractionsRef.current.slice()
        : target.map(() => 0);

    if (rm) {
      setFractions(target);
      return;
    }

    let rafId = 0;
    const t0 = performance.now();
    const dur = 650;

    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const next = from.map((v, i) => {
        const kk = Math.max(0, Math.min(1, (k - i * 0.06) / 0.7));
        const e = kk < 0.5 ? 4 * kk * kk * kk : 1 - Math.pow(-2 * kk + 2, 3) / 2;
        return v + (target[i] - v) * e;
      });
      setFractions(next);
      if (k < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [items, enabled, activeTotal]);

  // Roll center total smoothly when activeTotal changes
  useEffect(() => {
    const rm =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (rm) {
      setShownTotal(activeTotal);
      return;
    }

    let rafId = 0;
    const from = shownTotalRef.current;
    const t0 = performance.now();
    const dur = 550;

    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      setShownTotal(from + (activeTotal - from) * e);
      if (k < 1) rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [activeTotal]);

  const toggleItem = useCallback(
    (idx: number) => {
      const enabledCount = enabled.filter(Boolean).length;
      if (enabled[idx] && enabledCount === 1) {
        const btn = btnRefs.current[idx];
        if (btn && btn.animate) {
          btn.animate(
            [
              { transform: 'translateX(0)' },
              { transform: 'translateX(-5px)' },
              { transform: 'translateX(4px)' },
              { transform: 'none' },
            ],
            { duration: 300 }
          );
        }
        return;
      }
      setEnabled((prev) => prev.map((v, i) => (i === idx ? !v : v)));
      setActiveIdx((prev) => (!enabled[idx] ? idx : prev === idx ? -1 : prev));
    },
    [enabled]
  );

  // Compute stroke-dasharray / stroke-dashoffset & outward translate for each slice
  let acc = 0;
  const sliceGeometry = items.map((item, idx) => {
    const fr = fractions[idx] ?? 0;
    const len = fr * CIRCUMFERENCE;
    const vis = Math.max(0, len - (fr > 0.005 ? GAP : 0));
    const dashArray = `${vis.toFixed(2)} ${CIRCUMFERENCE.toFixed(2)}`;
    const dashOffset = (-acc - GAP / 2).toFixed(2);
    const mid = ((acc + len / 2) / CIRCUMFERENCE) * Math.PI * 2;
    const isFocused = idx === activeIdx && enabled[idx];
    const transform = isFocused
      ? `translate(${(Math.cos(mid) * 7).toFixed(2)}px, ${(Math.sin(mid) * 7).toFixed(2)}px)`
      : undefined;
    acc += len;
    return { dashArray, dashOffset, transform, isFocused };
  });

  const activeItem = activeIdx >= 0 && enabled[activeIdx] ? items[activeIdx] : null;
  const selectedCount = enabled.filter(Boolean).length;

  return (
    <div
      ref={rootRef}
      className={`ux u097${activeItem ? ' has' : ''}`}
    >
      <div className="u097-h">
        <small>{subtitle}</small>
        <b>{title}</b>
      </div>

      <div className="u097-dn">
        <svg
          viewBox="0 0 216 216"
          aria-hidden="true"
          onPointerLeave={() => setActiveIdx(-1)}
        >
          <circle className="u097-trk" cx="108" cy="108" r={RADIUS} />
          {items.map((item, idx) => {
            const geom = sliceGeometry[idx];
            return (
              <circle
                key={item.name}
                ref={(el) => {
                  segRefs.current[idx] = el;
                }}
                className={`u097-sg${geom.isFocused ? ' on' : ''}`}
                cx="108"
                cy="108"
                r={RADIUS}
                stroke={item.color}
                strokeDasharray={geom.dashArray}
                strokeDashoffset={geom.dashOffset}
                style={{ transform: geom.transform }}
                onPointerEnter={() => setActiveIdx(idx)}
                onClick={() => toggleItem(idx)}
              />
            );
          })}
        </svg>

        <div className="u097-c sw" aria-live="polite">
          {activeItem ? (
            <>
              <small>{activeItem.name}</small>
              <b>{formatCompactVnd(activeItem.rev)}</b>
              <span>
                {activeTotal > 0
                  ? `${Math.round((activeItem.rev / activeTotal) * 100)}% tỷ trọng`
                  : '0%'}
              </span>
            </>
          ) : (
            <>
              <small>
                {selectedCount === items.length
                  ? 'Tổng cộng'
                  : `${selectedCount} danh mục`}
              </small>
              <b>{formatCompactVnd(Math.round(shownTotal))}</b>
              <span>
                {selectedCount === items.length
                  ? `${items.reduce((s, i) => s + i.cups, 0).toLocaleString('vi-VN')} ly`
                  : `trên ${formatCompactVnd(fullTotal)}`}
              </span>
            </>
          )}
        </div>
      </div>

      <div
        className="u097-lg"
        role="group"
        aria-label="Lọc danh mục sản phẩm"
        onPointerLeave={() => setActiveIdx(-1)}
      >
        {items.map((item, idx) => {
          const isOn = enabled[idx] ?? true;
          const isHovered = activeIdx === idx;
          return (
            <button
              key={item.name}
              ref={(el) => {
                btnRefs.current[idx] = el;
              }}
              type="button"
              className={`u097-it${isHovered ? ' on' : ''}`}
              style={{ '--c': item.color } as React.CSSProperties}
              aria-pressed={isOn}
              aria-label={`${item.name} ${formatVnd(item.rev)}, ${isOn ? 'đang hiển thị' : 'đã ẩn'}`}
              onPointerEnter={() => setActiveIdx(idx)}
              onFocus={() => setActiveIdx(idx)}
              onBlur={() => setActiveIdx(-1)}
              onClick={() => toggleItem(idx)}
            >
              <i aria-hidden="true" />
              <span>{item.name}</span>
              <small>{formatCompactVnd(item.rev)}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
