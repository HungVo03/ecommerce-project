// Lucian UX/UI Prompt #013 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#013
'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import './lucian-backoffice.css';

interface LucianStretchySwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  ariaLabel?: string;
  className?: string;
}

export function LucianStretchySwitch({
  checked,
  onChange,
  disabled = false,
  label,
  size = 'sm',
  ariaLabel,
  className = '',
}: LucianStretchySwitchProps) {
  const labelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const swRef = useRef<HTMLButtonElement>(null);
  const knobRef = useRef<HTMLSpanElement>(null);
  const [stretching, setStretching] = useState(false);
  const [dragging, setDragging] = useState(false);
  const stretchTimerRef = useRef<number | null>(null);
  const dragRef = useRef<{ x: number; moved: boolean; start: number } | null>(null);
  const skipClickRef = useRef(false);

  const dims =
    size === 'lg'
      ? { minLeft: 8, maxLeft: 72, baseW: 60, dragBonus: 18 }
      : size === 'md'
        ? { minLeft: 4, maxLeft: 32, baseW: 24, dragBonus: 10 }
        : { minLeft: 3, maxLeft: 25, baseW: 22, dragBonus: 8 };

  useEffect(() => {
    return () => {
      if (stretchTimerRef.current !== null) {
        window.clearTimeout(stretchTimerRef.current);
      }
    };
  }, []);

  const triggerToggle = (next: boolean) => {
    if (disabled) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced) {
      setStretching(true);
      if (stretchTimerRef.current !== null) {
        window.clearTimeout(stretchTimerRef.current);
      }
      stretchTimerRef.current = window.setTimeout(() => setStretching(false), 170);
    }
    if (next !== checked) {
      onChange(next);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || e.button !== 0) return;
    dragRef.current = {
      x: e.clientX,
      moved: false,
      start: checked ? dims.maxLeft : dims.minLeft,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    const sw = swRef.current;
    const knob = knobRef.current;
    if (!drag || !sw || !knob) return;
    const k = sw.getBoundingClientRect().width / (sw.offsetWidth || 1) || 1;
    const dx = (e.clientX - drag.x) / k;
    if (Math.abs(dx) > 4) drag.moved = true;
    if (!drag.moved) return;
    setDragging(true);
    const x = Math.max(dims.minLeft, Math.min(dims.maxLeft, drag.start + dx));
    knob.style.left = `${x}px`;
    knob.style.width = `${dims.baseW + Math.min(dims.dragBonus, Math.abs(dx) * 0.25)}px`;
  };

  const endDrag = () => {
    const drag = dragRef.current;
    const knob = knobRef.current;
    if (!drag) return;
    dragRef.current = null;
    setDragging(false);
    const currentLeft = knob
      ? parseFloat(knob.style.left || String(checked ? dims.maxLeft : dims.minLeft))
      : checked
        ? dims.maxLeft
        : dims.minLeft;
    if (knob) {
      knob.style.left = '';
      knob.style.width = '';
    }
    if (drag.moved) {
      const mid = (dims.minLeft + dims.maxLeft) / 2;
      triggerToggle(currentLeft > mid);
      skipClickRef.current = true;
    }
  };

  const handleClick = () => {
    if (skipClickRef.current) {
      skipClickRef.current = false;
      return;
    }
    triggerToggle(!checked);
  };

  const sizeClass = size === 'lg' ? '' : size === 'md' ? ' u013-md' : ' u013-sm';

  return (
    <div
      ref={rootRef}
      className={`ux u013${sizeClass}${checked ? ' is-on' : ''}${stretching ? ' is-stretch' : ''}${dragging ? ' is-drag' : ''}${className ? ` ${className}` : ''}`}
    >
      <button
        ref={swRef}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={label ? labelId : undefined}
        aria-label={!label ? ariaLabel || 'Chuyển trạng thái' : undefined}
        disabled={disabled}
        className="u013-sw"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={handleClick}
      >
        <span ref={knobRef} className="u013-knob" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path className="u013-x" d="M7.5 7.5l9 9M16.5 7.5l-9 9" />
            <path className="u013-v" d="M5.5 12.5l4.5 4.5 8.5-9" />
          </svg>
        </span>
      </button>
      {label && (
        <span
          id={labelId}
          className="u013-label"
          onClick={() => {
            if (!disabled) triggerToggle(!checked);
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
}
