// Lucian UX/UI Prompt #472 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#472
'use client';

import React, { useEffect, useRef, useState } from 'react';
import './lucian-backoffice.css';

export interface StorageMeterSegment {
  id: string;
  label: string;
  value: number;
  color: string;
}

interface LucianStorageMeterProps {
  title?: string;
  totalLabel?: string;
  segments: StorageMeterSegment[];
  formatValue?: (val: number) => string;
  className?: string;
}

export function LucianStorageMeter({
  title = 'Phân bổ trạng thái',
  totalLabel,
  segments,
  formatValue = (v) => v.toLocaleString('vi-VN'),
  className = '',
}: LucianStorageMeterProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const [tickKey, setTickKey] = useState(0);

  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const safeTotal = total > 0 ? total : 1;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            setEntered(true);
            io.disconnect();
          }
        },
        { threshold: 0.25 }
      );
      io.observe(root);
      return () => io.disconnect();
    }
    setEntered(true);
  }, []);

  const handleHighlight = (idx: number) => {
    if (idx === activeIdx) return;
    if (idx >= 0 && activeIdx >= 0) {
      setTickKey((k) => k + 1);
    }
    setActiveIdx(idx);
  };

  const activeSeg = activeIdx >= 0 ? segments[activeIdx] : null;
  const activePct = activeSeg
    ? Math.round((Math.max(0, activeSeg.value) / safeTotal) * 100)
    : 0;

  return (
    <div
      ref={rootRef}
      className={`ux u472${entered ? ' is-in' : ''}${activeIdx >= 0 ? ' is-hl' : ''}${className ? ` ${className}` : ''}`}
    >
      <section className="u472-c">
        <div className="u472-hd">
          <h3>{title}</h3>
          <div className="u472-sw">
            <p className="u472-us">
              <b>{totalLabel ?? formatValue(total)}</b>
            </p>
            <p
              key={tickKey}
              className={`u472-si${tickKey > 0 ? ' is-tick' : ''}`}
              aria-hidden={!activeSeg}
            >
              <i style={{ backgroundColor: activeSeg?.color || 'var(--ux-accent)' }} />
              <span>{activeSeg?.label}</span>
              <b>{activeSeg ? formatValue(activeSeg.value) : ''}</b>
              <em>· {activePct}%</em>
            </p>
          </div>
        </div>

        <div
          className="u472-bar"
          aria-hidden="true"
          onPointerLeave={() => handleHighlight(-1)}
        >
          {segments.map((seg, idx) => {
            const pct = total > 0 ? (Math.max(0, seg.value) / safeTotal) * 100 : 100 / Math.max(1, segments.length);
            return (
              <span
                key={seg.id}
                className={`u472-s${activeIdx === idx ? ' is-on' : ''}`}
                style={
                  {
                    '--u472-i': idx,
                    '--u472-w': `${pct.toFixed(2)}%`,
                    '--u472-c': seg.color,
                  } as React.CSSProperties
                }
                onPointerEnter={() => handleHighlight(idx)}
              />
            );
          })}
        </div>

        <ul className="u472-lg">
          {segments.map((seg, idx) => {
            const pct = total > 0 ? Math.round((Math.max(0, seg.value) / safeTotal) * 100) : 0;
            return (
              <li key={seg.id}>
                <button
                  type="button"
                  className={activeIdx === idx ? 'is-on' : ''}
                  onPointerEnter={() => handleHighlight(idx)}
                  onPointerLeave={() => handleHighlight(-1)}
                  onFocus={() => handleHighlight(idx)}
                  onBlur={() => handleHighlight(-1)}
                  onClick={() => handleHighlight(activeIdx === idx ? -1 : idx)}
                >
                  <i style={{ '--u472-c': seg.color } as React.CSSProperties} />
                  <span>{seg.label}</span>
                  <span className="u472-lg-val">
                    {formatValue(seg.value)} ({pct}%)
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
