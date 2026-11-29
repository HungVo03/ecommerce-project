// Lucian UX/UI Prompt #004 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#004
'use client';

import React, { useEffect, useRef, useState } from 'react';
import './lucian-backoffice.css';

interface LucianProgressDownloadProps {
  label: string;
  doneLabel?: string;
  onDownload: () => Promise<void>;
  disabled?: boolean;
  className?: string;
}

type DownloadState = 'idle' | 'run' | 'fold' | 'done';

export function LucianProgressDownload({
  label,
  doneLabel = 'Đã xuất tệp',
  onDownload,
  disabled = false,
  className = '',
}: LucianProgressDownloadProps) {
  const [state, setState] = useState<DownloadState>('idle');
  const [progress, setProgress] = useState(0);
  const [liveMsg, setLiveMsg] = useState('');
  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number>(0);

  const clearAsync = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  };

  useEffect(() => {
    return () => clearAsync();
  }, []);

  const handleClick = async () => {
    if (disabled || state !== 'idle') return;
    clearAsync();

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    setProgress(0);
    setState('run');
    setLiveMsg('Đang xuất dữ liệu');

    const startTime = performance.now();
    const animDur = prefersReduced ? 200 : 1200;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const ratio = Math.min(0.88, (elapsed / animDur) * 0.88);
      setProgress(ratio);
      if (ratio < 0.88) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);

    try {
      await onDownload();
      clearAsync();
      setProgress(1);
      setState('fold');
      setLiveMsg(doneLabel);

      const tDone = window.setTimeout(() => {
        setState('done');
      }, prefersReduced ? 60 : 520);

      const tReset = window.setTimeout(() => {
        setState('idle');
        setProgress(0);
        setLiveMsg('');
      }, prefersReduced ? 1600 : 3000);

      timersRef.current.push(tDone, tReset);
    } catch {
      clearAsync();
      setState('idle');
      setProgress(0);
      setLiveMsg('Xuất tệp thất bại');
    }
  };

  return (
    <div
      className={`ux u004${className ? ` ${className}` : ''}`}
      data-state={state}
    >
      <button
        type="button"
        disabled={disabled || state !== 'idle'}
        onClick={handleClick}
        className="u004-btn"
        style={{ '--p': progress.toFixed(4) } as React.CSSProperties}
        aria-label={label}
      >
        <span className="u004-track" aria-hidden="true">
          <span className="u004-bar" />
        </span>

        <span className="u004-idle" aria-hidden="true">
          <span className="u004-arw">
            <svg viewBox="0 0 24 24">
              <g className="u004-a">
                <path d="M12 4.5v11M7 11l5 5 5-5" />
              </g>
              <path d="M5 19.5h14" />
            </svg>
          </span>
          <b>{label}</b>
        </span>

        <span className="u004-run" aria-hidden="true">
          <b>{Math.round(progress * 100)}%</b>
          <small>Đang tạo tệp</small>
        </span>

        <span className="u004-ok" aria-hidden="true">
          <i>
            <svg viewBox="0 0 16 16">
              <path d="M3.5 8.4l3 3 6-6.4" />
            </svg>
          </i>
          <span>{doneLabel}</span>
        </span>
      </button>

      <span className="u004-live" aria-live="polite">
        {liveMsg}
      </span>
    </div>
  );
}
