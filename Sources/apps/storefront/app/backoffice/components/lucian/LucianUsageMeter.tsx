// Lucian UX/UI Prompt #299 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#299
'use client';

import React from 'react';
import './lucian-backoffice.css';

interface LucianUsageMeterProps {
  label: string;
  current: number;
  max: number;
  unit?: string;
  warningThresholdPct?: number;
  warningText?: string;
  forceTone?: 'normal' | 'warn' | 'danger';
  thresholdPct?: number;
  className?: string;
}

function formatMeterNum(v: number): string {
  if (Math.abs(v) >= 1000) return Math.round(v).toLocaleString('vi-VN');
  const rounded = Math.round(v * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function LucianUsageMeter({
  label,
  current,
  max,
  unit = '',
  warningThresholdPct = 80,
  warningText = 'Sắp chạm ngưỡng giới hạn',
  forceTone,
  thresholdPct,
  className = '',
}: LucianUsageMeterProps) {
  const safeMax = max > 0 ? max : 1;
  const rawPct = (current / safeMax) * 100;
  const clampedPct = Math.max(0, Math.min(100, rawPct));

  const tone: 'normal' | 'warn' | 'danger' = forceTone
    ? forceTone
    : clampedPct >= 100
      ? 'danger'
      : clampedPct >= warningThresholdPct
        ? 'warn'
        : 'normal';

  const isWarn = tone === 'warn' || tone === 'danger';
  const unitSuffix = unit ? ` ${unit}` : '';
  const limitMarkerPct = thresholdPct !== undefined
    ? Math.max(0, Math.min(100, thresholdPct))
    : warningThresholdPct;

  return (
    <div
      className={`ux u299 u299-fluid${isWarn ? ' is-warn' : ''}${tone === 'danger' ? ' is-danger' : ''}${className ? ` ${className}` : ''}`}
    >
      {isWarn && (
        <div className="u299-wn" role="status">
          <i aria-hidden="true">!</i>
          <span>{warningText}</span>
        </div>
      )}
      <div className="u299-rw">
        <div className="u299-tp">
          <span className="truncate">{label}</span>
          <span>
            <b>{formatMeterNum(current)}</b> / {formatMeterNum(max)}
            {unitSuffix}
          </span>
        </div>
        <div
          className="u299-tr"
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={safeMax}
          aria-valuenow={Math.round(current)}
        >
          <span
            className={`u299-fl${tone === 'warn' ? ' is-hi' : ''}${tone === 'danger' ? ' is-max' : ''}`}
            style={{ width: `${clampedPct.toFixed(2)}%` }}
          />
          <span
            className="u299-lm"
            style={{ left: `${limitMarkerPct}%` }}
            aria-hidden="true"
          />
          <span
            className="u299-tt"
            style={{ left: `${Math.max(8, Math.min(92, clampedPct))}%` }}
          >
            {formatMeterNum(current)}
            {unitSuffix} ({Math.round(clampedPct)}%)
          </span>
        </div>
      </div>
    </div>
  );
}
