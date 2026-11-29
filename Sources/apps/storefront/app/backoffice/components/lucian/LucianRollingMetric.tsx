// Lucian UX/UI Prompt #098 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#098
'use client';

import React, { useEffect, useState } from 'react';
import './lucian-dashboard.css';

interface LucianRollingMetricProps {
  title: string;
  valueText: string;
  badgeText?: string;
  badgeTone?: 'up' | 'down' | 'warn';
  subtitle?: string;
  statusTone?: 'live' | 'warn' | 'danger' | 'paused';
  onClick?: () => void;
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function LucianRollingMetric({
  title,
  valueText,
  badgeText,
  badgeTone = 'up',
  subtitle,
  statusTone = 'live',
  onClick,
}: LucianRollingMetricProps) {
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const toneClass =
    statusTone === 'warn'
      ? 'is-warn'
      : statusTone === 'danger'
        ? 'is-danger'
        : statusTone === 'paused'
          ? 'paused'
          : '';

  const badgeClass =
    badgeTone === 'down' ? 'dn' : badgeTone === 'warn' ? 'warn' : '';

  const content = (
    <>
      <div className="u098-h">
        <span className="u098-live" aria-hidden="true" />
        <span className="u098-tt">{title}</span>
      </div>

      <div className="u098-num" role="img" aria-label={`${title} ${valueText}`}>
        {valueText.split('').map((ch, idx) => {
          if (/\d/.test(ch)) {
            const digitVal = settled ? Number(ch) : 0;
            return (
              <span
                key={`d-${idx}-${valueText.length}`}
                className="u098-col"
                style={
                  {
                    '--d': digitVal,
                    '--i': idx,
                  } as React.CSSProperties
                }
                aria-hidden="true"
              >
                {DIGITS.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </span>
            );
          }
          const isSmall = ch === 'M' || ch === '%' || ch === 'đ' || ch === 'K';
          return (
            <span
              key={`s-${idx}-${ch}`}
              className={`u098-sym${isSmall ? ' sm' : ''}`}
              aria-hidden="true"
            >
              {ch}
            </span>
          );
        })}
      </div>

      {(badgeText || subtitle) && (
        <div className="u098-dl">
          {badgeText && (
            <span className={`u098-bd ${badgeClass}`}>
              {badgeTone !== 'warn' && (
                <svg viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M5 1.5L9 7.5H1z" />
                </svg>
              )}
              <b>{badgeText}</b>
            </span>
          )}
          {subtitle && <span>{subtitle}</span>}
        </div>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`ux u098 u098-btn ${toneClass}`}
      >
        {content}
      </button>
    );
  }

  return <div className={`ux u098 ${toneClass}`}>{content}</div>;
}
