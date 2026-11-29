// Lucian UX/UI Prompt #160 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#160
'use client';

import React, { useState } from 'react';

export interface FunnelStepItem {
  name: string;
  count: number;
  rate: string;
  drop: string | null;
}

interface LucianConversionFunnelProps {
  steps: FunnelStepItem[];
}

const STEP_COLORS = ['#1E3F32', '#2B5645', '#3A6D59', '#4D836D', '#C58F49'];

export function LucianConversionFunnel({ steps }: LucianConversionFunnelProps) {
  const [selectedIdx, setSelectedIdx] = useState<number>(-1);

  const firstCount = steps[0]?.count || 1;
  const lastCount = steps[steps.length - 1]?.count || 0;
  const overallRate = ((lastCount / firstCount) * 100).toFixed(1);

  const activeStep = selectedIdx >= 0 ? steps[selectedIdx] : null;

  return (
    <div className="ux u160" data-state={String(selectedIdx)}>
      <div className="funnel">
        {steps.map((step, idx) => {
          const widthPct = Math.max(46, Math.round(100 - idx * 12));
          const color = STEP_COLORS[idx % STEP_COLORS.length];
          const pressed = selectedIdx === idx;
          return (
            <button
              key={step.name}
              type="button"
              data-k={idx}
              aria-pressed={pressed}
              style={
                {
                  '--w': `${widthPct}%`,
                  '--c': color,
                } as React.CSSProperties
              }
              onClick={() => setSelectedIdx(pressed ? -1 : idx)}
            >
              <b>{step.name}</b>
              <small>
                {step.count.toLocaleString('vi-VN')} ({step.rate})
              </small>
            </button>
          );
        })}
      </div>

      <div className="status" aria-live="polite">
        {activeStep ? (
          <>
            <b>{activeStep.name}</b>: {activeStep.count.toLocaleString('vi-VN')} lượt · Tỷ lệ giữ chân{' '}
            <b>{activeStep.rate}</b>
            {activeStep.drop ? ` · Rời bỏ ${activeStep.drop}` : ' · Điểm bắt đầu phễu'}
          </>
        ) : (
          <>
            Tỷ lệ chuyển đổi hoàn tất toàn phễu <b>{overallRate}%</b> (chọn một tầng để xem chi tiết)
          </>
        )}
      </div>
    </div>
  );
}
