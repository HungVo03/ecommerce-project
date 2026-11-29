// Lucian UX/UI Prompt #096 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#096
'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

export interface ScrubSeriesPoint {
  label: string;
  rev: number;
  cups: number;
  isPeak?: boolean;
}

interface LucianScrubChartProps {
  title: string;
  periodLabel: string;
  series: ScrubSeriesPoint[];
  totalRev: number;
  growthRate: number;
  formatVnd: (amount: number) => string;
  footerSlot?: React.ReactNode;
}

const W = 680;
const H = 236;
const PT = 34;
const PB = 16;

export function LucianScrubChart({
  title,
  periodLabel,
  series,
  totalRev,
  growthRate,
  formatVnd,
  footerSlot,
}: LucianScrubChartProps) {
  const uid = useId().replace(/:/g, '');
  const chRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLSpanElement>(null);

  const N = Math.max(2, series.length);
  const [at, setAt] = useState<number>(N - 1);
  const [scrubbing, setScrubbing] = useState<boolean>(false);
  const [ys, setYs] = useState<number[]>(() => series.map(() => H - PB));

  const ysRef = useRef<number[]>(ys);
  ysRef.current = ys;
  const atRef = useRef<number>(at);
  atRef.current = at;
  const morphRafRef = useRef<number>(0);
  const backRafRef = useRef<number>(0);
  const touchingRef = useRef<boolean>(false);

  const peakIndex = useMemo(() => {
    let bestIdx = 0;
    let bestVal = -Infinity;
    series.forEach((p, idx) => {
      if (p.rev > bestVal) {
        bestVal = p.rev;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }, [series]);

  const targetYs = useMemo(() => {
    const vals = series.map((p) => p.rev);
    const mn = Math.min(...vals);
    const mx = Math.max(...vals);
    const span = mx - mn || 1;
    const pad = span * 0.14;
    return vals.map(
      (v) => PT + (1 - (v - mn + pad) / (span + pad * 2)) * (H - PT - PB)
    );
  }, [series]);

  // Morph line whenever series changes
  useEffect(() => {
    cancelAnimationFrame(morphRafRef.current);
    const rm =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const to = targetYs;
    const from =
      ysRef.current.length === to.length
        ? ysRef.current.slice()
        : to.map(() => H - PB);

    setAt(N - 1);

    if (rm) {
      setYs(to);
      return;
    }

    const t0 = performance.now();
    const dur = 650;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      setYs(from.map((y, i) => y + (to[i] - y) * e));
      if (t < 1) {
        morphRafRef.current = requestAnimationFrame(step);
      }
    };

    morphRafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(morphRafRef.current);
  }, [targetYs, N]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(morphRafRef.current);
      cancelAnimationFrame(backRafRef.current);
    };
  }, []);

  const X = useCallback((i: number) => (i / (N - 1)) * (W - 24) + 12, [N]);

  const pathD = useMemo(() => {
    if (ys.length === 0) return '';
    return ys
      .map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${v.toFixed(1)}`)
      .join('');
  }, [ys, X]);

  const areaD = useMemo(() => {
    if (!pathD) return '';
    return `${pathD}L${X(N - 1).toFixed(1)} ${H}L${X(0).toFixed(1)} ${H}Z`;
  }, [pathD, X, N]);

  const valueAt = (idx: number) => {
    const a = Math.max(0, Math.min(N - 1, Math.floor(idx)));
    const b = Math.min(N - 1, a + 1);
    const frac = idx - a;
    return series[a].rev + (series[b].rev - series[a].rev) * frac;
  };

  const yAt = (idx: number) => {
    const a = Math.max(0, Math.min(ys.length - 1, Math.floor(idx)));
    const b = Math.min(ys.length - 1, a + 1);
    const frac = idx - a;
    return (ys[a] ?? H - PB) + ((ys[b] ?? H - PB) - (ys[a] ?? H - PB)) * frac;
  };

  const safeAt = Math.max(0, Math.min(N - 1, at));
  const curX = X(safeAt);
  const curY = yAt(safeAt);
  const curVal = Math.round(valueAt(safeAt));
  const firstVal = series[0]?.rev ?? 0;
  const deltaFromStart = curVal - firstVal;
  const isDown = scrubbing ? deltaFromStart < 0 : growthRate < 0;

  const nearestIdx = Math.round(safeAt);
  const nearestPoint = series[nearestIdx] ?? series[0];
  const nearPeak = Math.abs(safeAt - peakIndex) <= 0.6;
  const tagLabel = nearPeak
    ? `Đỉnh · ${series[peakIndex]?.label ?? ''}`
    : nearestPoint?.label ?? '';

  // Position floating tag within chart bounds
  useEffect(() => {
    const ch = chRef.current;
    const tag = tagRef.current;
    if (!ch || !tag) return;
    const cw = ch.clientWidth;
    const tw = tag.offsetWidth;
    const px = (curX / W) * cw;
    const tx = Math.max(8, Math.min(cw - tw - 8, px - tw / 2));
    tag.style.setProperty('--tx', `${tx.toFixed(1)}px`);
  }, [curX, tagLabel, scrubbing]);

  const indexFromPointer = (clientX: number) => {
    const ch = chRef.current;
    if (!ch) return N - 1;
    const rect = ch.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    const norm = (relX - 12) / (W - 24);
    return Math.max(0, Math.min(N - 1, norm * (N - 1)));
  };

  const startScrub = (clientX: number) => {
    cancelAnimationFrame(backRafRef.current);
    setScrubbing(true);
    setAt(indexFromPointer(clientX));
  };

  const endScrub = () => {
    if (!scrubbing) return;
    setScrubbing(false);
    cancelAnimationFrame(backRafRef.current);
    const rm =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (rm) {
      setAt(N - 1);
      return;
    }
    const from = atRef.current;
    const t0 = performance.now();
    const dur = 450;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - t, 3);
      setAt(from + (N - 1 - from) * e);
      if (t < 1) {
        backRafRef.current = requestAnimationFrame(step);
      }
    };
    backRafRef.current = requestAnimationFrame(step);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    let step =
      e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : undefined;
    if (e.key === 'Escape') {
      endScrub();
      return;
    }
    if (e.key === 'Home') step = -N;
    else if (e.key === 'End') step = N;
    if (step === undefined) return;
    e.preventDefault();
    cancelAnimationFrame(backRafRef.current);
    setScrubbing(true);
    setAt((prev) => Math.max(0, Math.min(N - 1, Math.round(prev) + step!)));
  };

  const deltaPct =
    firstVal > 0 ? Math.abs((deltaFromStart / firstVal) * 100).toFixed(1) : '0.0';

  return (
    <div className={`ux u096${scrubbing ? ' scrub' : ''}${isDown ? ' dn' : ''}`}>
      <div className="u096-top">
        <div className="u096-h">
          <small>
            <i aria-hidden="true" />
            {title}
          </small>
          <b className="u096-p">
            {scrubbing ? formatVnd(curVal) : formatVnd(totalRev)}
          </b>
          <div className="u096-d" aria-live="polite">
            {scrubbing ? (
              <>
                <b>
                  {deltaFromStart >= 0 ? '+' : '−'}
                  {formatVnd(Math.abs(deltaFromStart))} ({deltaFromStart >= 0 ? '+' : '−'}
                  {deltaPct}%)
                </b>
                <span>
                  {nearestPoint?.label} · {nearestPoint?.cups ?? 0} ly
                </span>
              </>
            ) : (
              <>
                <b>
                  {growthRate >= 0 ? '+' : '−'}
                  {Math.abs(growthRate).toFixed(1)}%
                </b>
                <span>{periodLabel} · Kéo dọc biểu đồ để xem từng mốc</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div
        ref={chRef}
        className="u096-ch"
        tabIndex={0}
        role="slider"
        aria-label="Biểu đồ doanh thu theo thời gian"
        aria-valuemin={0}
        aria-valuemax={N - 1}
        aria-valuenow={nearestIdx}
        aria-valuetext={`${nearestPoint?.label ?? ''} ${formatVnd(curVal)}`}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') return;
          touchingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          startScrub(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || touchingRef.current) {
            startScrub(e.clientX);
          }
        }}
        onPointerUp={() => {
          if (touchingRef.current) {
            touchingRef.current = false;
            endScrub();
          }
        }}
        onPointerCancel={() => {
          touchingRef.current = false;
          endScrub();
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') endScrub();
        }}
        onKeyDown={handleKeyDown}
        onBlur={endScrub}
      >
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          <defs>
            <linearGradient
              id={`${uid}-gd`}
              className="u096-gd"
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0" stopOpacity=".28" />
              <stop offset="1" stopOpacity="0" />
            </linearGradient>
            <clipPath id={`${uid}-cp`} className="u096-cp">
              <rect x="0" y="-20" height={H + 40} width={curX.toFixed(1)} />
            </clipPath>
          </defs>

          <line
            className="u096-ref"
            x1="12"
            x2={W - 12}
            y1={ys[0] ?? H - PB}
            y2={ys[0] ?? H - PB}
          />
          <path className="u096-base" d={pathD} />
          <g clipPath={`url(#${uid}-cp)`}>
            <path d={areaD} fill={`url(#${uid}-gd)`} />
            <path className="u096-line" d={pathD} />
          </g>
          <circle
            className="u096-ev"
            r="4.5"
            cx={X(peakIndex)}
            cy={ys[peakIndex] ?? H - PB}
          />
          <line className="u096-cur" x1={curX} x2={curX} y1="0" y2={H} />
          <circle className="u096-ring" r="5" cx={curX} cy={curY} />
          <circle className="u096-dot" r="5.5" cx={curX} cy={curY} />
        </svg>

        <span ref={tagRef} className="u096-tag">
          {tagLabel}
        </span>
      </div>

      {footerSlot && <div className="u096-foot">{footerSlot}</div>}
    </div>
  );
}
