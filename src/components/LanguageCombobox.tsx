import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AUTO_LANGUAGE_ID,
  LANGUAGES,
  OTHER_LANGUAGE_ID,
  resolveLanguageLabel,
} from '../data/languages';
import { CheckIcon, ChevronDownIcon, SearchIcon } from './Icons';

interface LanguageComboboxProps {
  label: string;
  value: string;
  customValue: string;
  allowAuto?: boolean;
  onChange: (id: string) => void;
  onChangeCustom: (custom: string) => void;
}

interface ComboboxItem {
  id: string;
  label: string;
  meta?: string;
}

export const LanguageCombobox: React.FC<LanguageComboboxProps> = ({
  label,
  value,
  customValue,
  allowAuto = false,
  onChange,
  onChangeCustom,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const allItems = useMemo<ComboboxItem[]>(() => {
    const items: ComboboxItem[] = [];
    if (allowAuto) {
      items.push({ id: AUTO_LANGUAGE_ID, label: 'Auto-detect', meta: 'AI' });
    }
    for (const lang of LANGUAGES) {
      items.push({ id: lang.id, label: lang.label, meta: `.${lang.extension}` });
    }
    items.push({ id: OTHER_LANGUAGE_ID, label: 'Other…', meta: 'Custom' });
    return items;
  }, [allowAuto]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter((item) => {
      if (item.id === OTHER_LANGUAGE_ID) return true;
      if (item.label.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)) return true;
      const lang = LANGUAGES.find((l) => l.id === item.id);
      return lang ? lang.aliases.some((a) => a.toLowerCase().includes(q)) : false;
    });
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => searchInputRef.current?.focus());

    const handleClickOutside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const selectItem = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setQuery('');
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(filtered.length - 1, prev + 1));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(0, prev - 1));
      return;
    }
    if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      selectItem(filtered[activeIndex].id);
    }
  };

  const displayLabel = resolveLanguageLabel(value, customValue);

  return (
    <div ref={containerRef} className="relative flex flex-wrap items-center gap-1.5">
      <div className="relative">
        <button
          type="button"
          aria-label={label}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => setOpen((o) => !o)}
          className="inline-flex min-w-[128px] items-center justify-between gap-2 rounded-md border border-editorial-border bg-editorial-paper px-2.5 py-1 text-xs font-medium text-editorial-ink hover:bg-editorial-stone focus:border-editorial-slate focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated"
        >
          <span className="truncate max-w-[140px]">{displayLabel}</span>
          <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 text-editorial-muted" />
        </button>

        {open && (
          <div
            onKeyDown={handleKeyDown}
            className="absolute left-0 z-40 mt-1.5 w-56 rounded-md border border-editorial-border bg-editorial-surface shadow-card dark:border-editorial-darkBorder dark:bg-editorial-darkSurface"
          >
            <div className="relative border-b border-editorial-border p-2 dark:border-editorial-darkBorder">
              <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-editorial-muted" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search languages…"
                aria-label={`Search ${label}`}
                className="w-full rounded border border-editorial-border bg-editorial-paper py-1 pl-7 pr-2 text-xs text-editorial-ink placeholder:text-editorial-muted focus:border-editorial-slate focus:outline-none dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkText"
              />
            </div>

            <ul
              id={listId}
              role="listbox"
              aria-label={label}
              className="max-h-56 overflow-y-auto py-1"
            >
              {filtered.map((item, idx) => {
                const isSelected = item.id === value;
                const isActive = idx === activeIndex;
                return (
                  <li key={item.id} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectItem(item.id)}
                      className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs transition-colors ${
                        isActive
                          ? 'bg-editorial-stone text-editorial-ink dark:bg-editorial-darkElevated dark:text-editorial-darkText'
                          : 'text-editorial-slate dark:text-editorial-darkMuted'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <CheckIcon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isSelected ? 'opacity-100 text-editorial-ink dark:text-editorial-darkText' : 'opacity-0'
                          }`}
                        />
                        <span className={isSelected ? 'font-semibold text-editorial-ink dark:text-editorial-darkText' : ''}>
                          {item.label}
                        </span>
                      </span>
                      {item.meta && (
                        <span className="ml-2 shrink-0 font-mono text-[10px] text-editorial-muted dark:text-editorial-darkMuted">
                          {item.meta}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {value === OTHER_LANGUAGE_ID && (
        <input
          type="text"
          value={customValue}
          onChange={(e) => onChangeCustom(e.target.value)}
          placeholder="Language name…"
          aria-label={`Custom ${label}`}
          className="w-28 rounded-md border border-editorial-border bg-editorial-paper px-2 py-1 text-xs text-editorial-ink placeholder:text-editorial-muted focus:border-editorial-slate focus:outline-none dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkText"
        />
      )}
    </div>
  );
};
