'use client';

import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ThemeToggleProps {
  variant?: 'pill' | 'icon' | 'sidebar';
  className?: string;
}

export default function ThemeToggle({ variant = 'pill', className = '' }: ThemeToggleProps) {
  const { isDark, roleLabel, toggleTheme } = useTheme();

  const label = isDark ? 'Chế độ sáng' : 'Chế độ tối';
  const shortLabel = isDark ? 'Sáng' : 'Tối';
  const title = `${isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'} (${roleLabel})`;

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-pressed={isDark}
        aria-label={title}
        title={title}
        className={`inline-flex items-center justify-center w-9 h-9 rounded-[10px] border border-[#E8E2D8] bg-[#FAF8F5] text-[#2B231D] hover:bg-[#F0EBE1] dark:border-[rgba(239,233,222,0.12)] dark:bg-[#262421] dark:text-[#EFE9DE] dark:hover:bg-[#2E2B27] transition-colors ${className}`}
      >
        {isDark ? <Sun className="w-4 h-4 stroke-[1.5] text-[#D99B52]" /> : <Moon className="w-4 h-4 stroke-[1.5]" />}
      </button>
    );
  }

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-pressed={isDark}
        aria-label={title}
        title={title}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] border border-swiss-border/80 bg-swiss-sand/40 hover:bg-swiss-sand/80 dark:border-[rgba(239,233,222,0.08)] dark:bg-[#262421] dark:hover:bg-[#2E2B27] text-swiss-dark dark:text-[#EFE9DE] text-xs font-medium transition-colors ${className}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {isDark ? (
            <Sun className="w-4 h-4 stroke-[1.5] text-[#D99B52] flex-shrink-0" />
          ) : (
            <Moon className="w-4 h-4 stroke-[1.5] text-swiss-secondary flex-shrink-0" />
          )}
          <span className="truncate">{label}</span>
        </span>
        <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-white/80 dark:bg-[#161513] text-swiss-secondary dark:text-[#8A847A] border border-swiss-border/60 dark:border-[rgba(239,233,222,0.08)]">
          {isDark ? 'Tối' : 'Sáng'}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={title}
      title={title}
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] border border-[#E8E2D8] bg-[#FAF8F5] text-[#2B231D] hover:bg-[#F0EBE1] dark:border-[rgba(239,233,222,0.12)] dark:bg-[#262421] dark:text-[#EFE9DE] dark:hover:bg-[#2E2B27] text-xs font-medium transition-colors ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 stroke-[1.5] text-[#D99B52] flex-shrink-0" />
      ) : (
        <Moon className="w-4 h-4 stroke-[1.5] text-[#7A7067] dark:text-[#AAA398] flex-shrink-0" />
      )}
      <span className="hidden sm:inline">{shortLabel}</span>
    </button>
  );
}
