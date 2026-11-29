// Lucian UX/UI Prompt #163 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#163
'use client';

import React, { useState } from 'react';

interface LucianBulletTargetProps {
  actualPct: number;
  initialTargetPct?: number;
  label?: string;
}

export function LucianBulletTarget({
  actualPct,
  initialTargetPct = 90,
  label = 'Tỷ lệ SLA pha chế đạt chuẩn',
}: LucianBulletTargetProps) {
  const [targetPct, setTargetPct] = useState(initialTargetPct);
  const clampedActual = Math.max(0, Math.min(100, Math.round(actualPct)));
  const diff = clampedActual - targetPct;
  const attainment = targetPct > 0 ? ((clampedActual / targetPct) * 100).toFixed(1) : '100.0';

  return (
    <div className="ux u163">
      <div className="actual-label">
        {label} <b>{clampedActual}%</b>
      </div>

      <div className="bullet" aria-hidden="true">
        <div className="actual" style={{ width: `${clampedActual}%` }} />
        <div
          className="target"
          data-value={`${targetPct}%`}
          style={{ left: `${targetPct}%` }}
        />
      </div>

      <div className="ticks" aria-hidden="true">
        <small>0%</small>
        <small>50%</small>
        <small>80%</small>
        <small>100%</small>
      </div>

      <label>
        Mục tiêu SLA ({targetPct}%)
        <input
          className="range"
          type="range"
          min={70}
          max={100}
          step={1}
          value={targetPct}
          onChange={(e) => setTargetPct(Number(e.target.value))}
          aria-label="Mục tiêu SLA pha chế theo phần trăm"
        />
      </label>

      <div className="status" aria-live="polite">
        So với mục tiêu{' '}
        <b>
          {diff >= 0 ? '+' : '−'}
          {Math.abs(diff)}%
        </b>{' '}
        · Đạt <b>{attainment}%</b> ngưỡng đề ra
      </div>
    </div>
  );
}
