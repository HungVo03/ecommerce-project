// Lucian UX/UI Prompt #166 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#166
'use client';

import React from 'react';
import './lucian-backoffice.css';

interface LucianLogFilterProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  errorCount?: number;
  totalCount?: number;
  className?: string;
}

export function LucianLogFilter({
  checked,
  onChange,
  label,
  errorCount,
  totalCount,
  className = '',
}: LucianLogFilterProps) {
  return (
    <div
      className={`ux u166${className ? ` ${className}` : ''}`}
      data-state={String(checked)}
    >
      <div className="inline">
        <div className="status" aria-live="polite">
          {typeof totalCount === 'number' ? (
            checked && typeof errorCount === 'number' ? (
              <>
                Đang hiện <b>{errorCount}</b> mục nhạy cảm / lỗi trong tổng số <b>{totalCount}</b> nhật ký
              </>
            ) : (
              <>
                Hiển thị <b>{totalCount}</b> nhật ký kiểm toán
                {typeof errorCount === 'number' && errorCount > 0
                  ? ` (${errorCount} mục cần chú ý)`
                  : ''}
              </>
            )
          ) : (
            label
          )}
        </div>

        <button
          type="button"
          className="filter"
          aria-pressed={checked}
          onClick={() => onChange(!checked)}
        >
          <span>{label}</span>
          {typeof errorCount === 'number' && (
            <span className="font-mono text-[11px] opacity-80">{errorCount}</span>
          )}
        </button>
      </div>
    </div>
  );
}
