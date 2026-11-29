// Lucian UX/UI Prompt #046 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#046
'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import './lucian-backoffice.css';

export interface CommandPaletteItem {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  icon?: React.ReactNode;
  onSelect: () => void;
}

interface LucianCommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items: CommandPaletteItem[];
  placeholder?: string;
}

function highlightMatch(text: string, query: string): React.ReactNode {
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query);
  if (idx < 0) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark>{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  );
}

export function LucianCommandPalette({
  open,
  onClose,
  items,
  placeholder = 'Tìm trang hoặc lệnh nhanh',
}: LucianCommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [doneMsg, setDoneMsg] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const hlRef = useRef<HTMLSpanElement>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);
  const closeTimerRef = useRef<number | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.label.toLowerCase().includes(q) ||
        it.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  const grouped = useMemo(() => {
    const groups: Array<{ group: string; entries: Array<{ item: CommandPaletteItem; flatIdx: number }> }> = [];
    let flatIdx = 0;
    filtered.forEach((item) => {
      let bucket = groups.find((g) => g.group === item.group);
      if (!bucket) {
        bucket = { group: item.group, entries: [] };
        groups.push(bucket);
      }
      bucket.entries.push({ item, flatIdx });
      flatIdx += 1;
    });
    return groups;
  }, [filtered]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, open]);

  useEffect(() => {
    if (open) {
      setDoneMsg('');
      const id = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(id);
    } else {
      const id = window.setTimeout(() => {
        setQuery('');
        setDoneMsg('');
      }, 280);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const hl = hlRef.current;
    const body = bodyRef.current;
    const el = optionRefs.current[activeIdx];
    if (!hl || !body || !el || filtered.length === 0) {
      if (hl) hl.style.opacity = '0';
      return;
    }
    hl.style.opacity = '1';
    const top = el.offsetTop;
    hl.style.setProperty('--y', `${top}px`);

    if (top + el.offsetHeight > body.scrollTop + body.clientHeight) {
      body.scrollTo({ top: top + el.offsetHeight - body.clientHeight + 6, behavior: 'smooth' });
    } else if (top < body.scrollTop + 30) {
      body.scrollTo({ top: activeIdx === 0 ? 0 : Math.max(0, top - 30), behavior: 'smooth' });
    }
  }, [activeIdx, filtered.length, open]);

  const runSelected = (idx: number) => {
    const target = filtered[idx];
    if (!target) return;
    setDoneMsg(`Đã mở ${target.label}`);
    target.onSelect();
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 180);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIdx((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIdx((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      runSelected(activeIdx);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  const qNorm = query.trim().toLowerCase();

  return (
    <div
      className={`u046-backdrop${open ? '' : ' is-hidden'}`}
      aria-hidden={!open}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`ux u046${open ? '' : ' is-closed'}`} role="dialog" aria-modal="true" aria-label="Điều hướng nhanh">
        <div className="u046-pal">
          <label className="u046-field">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="M16 16l4.5 4.5" />
            </svg>
            <input
              ref={inputRef}
              className="u046-in"
              type="text"
              role="combobox"
              aria-expanded={open}
              aria-autocomplete="list"
              aria-activedescendant={filtered[activeIdx] ? `u046-opt-${filtered[activeIdx].id}` : undefined}
              autoComplete="off"
              spellCheck={false}
              placeholder={placeholder}
              aria-label={placeholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              tabIndex={open ? 0 : -1}
            />
            <button
              type="button"
              onClick={onClose}
              className="u046-kbd"
              tabIndex={open ? 0 : -1}
              aria-label="Đóng bảng lệnh"
            >
              esc
            </button>
          </label>

          <div ref={bodyRef} className="u046-body">
            <span ref={hlRef} className="u046-hl" aria-hidden="true" />
            <ul className="u046-list" role="listbox" aria-label="Danh sách lệnh">
              {grouped.length === 0 ? (
                <li className="u046-empty" role="presentation">
                  <b>Không có kết quả cho &ldquo;{query.trim()}&rdquo;</b>
                  Thử nhập từ khóa khác như POS, kho, ca hoặc ưu đãi
                </li>
              ) : (
                grouped.map((grp) => (
                  <React.Fragment key={grp.group}>
                    <li className="u046-g" role="presentation">
                      {grp.group}
                    </li>
                    {grp.entries.map(({ item, flatIdx }) => {
                      const isSel = flatIdx === activeIdx;
                      return (
                        <li
                          key={item.id}
                          ref={(el) => {
                            optionRefs.current[flatIdx] = el;
                          }}
                          id={`u046-opt-${item.id}`}
                          className="u046-op"
                          role="option"
                          aria-selected={isSel}
                          style={{ '--i': flatIdx } as React.CSSProperties}
                          onPointerMove={() => {
                            if (activeIdx !== flatIdx) setActiveIdx(flatIdx);
                          }}
                          onClick={() => {
                            setActiveIdx(flatIdx);
                            runSelected(flatIdx);
                          }}
                        >
                          <span className="u046-ic" aria-hidden="true">
                            {item.icon}
                          </span>
                          <span className="truncate">{highlightMatch(item.label, qNorm)}</span>
                          {item.shortcut && <kbd className="u046-kbd">{item.shortcut}</kbd>}
                        </li>
                      );
                    })}
                  </React.Fragment>
                ))
              )}
            </ul>
          </div>

          <div className="u046-foot" aria-hidden="true">
            <span>
              <kbd className="u046-kbd">↑↓</kbd>Chọn
            </span>
            <span>
              <kbd className="u046-kbd">↵</kbd>Mở
            </span>
            <span className={`u046-done${doneMsg ? ' show' : ''}`}>{doneMsg}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
