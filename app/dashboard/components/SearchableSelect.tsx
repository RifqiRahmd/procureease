'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  allowClear?: boolean;
  disabled?: boolean;
}

export default function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = '-- Pilih --',
  required = false,
  allowClear = true,
  disabled = false,
}: SearchableSelectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuPos, setMenuPos] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
  }>({ top: 0, left: 0, width: 240, maxHeight: 220 });

  const selectedOption = options.find((opt) => opt.value === value);

  const updateMenuPosition = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 8);
    const spaceAbove = Math.max(0, rect.top - 8);
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;
    const width = Math.max(180, rect.width);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const maxHeight = Math.min(220, Math.max(110, openUpward ? spaceAbove : spaceBelow));

    if (openUpward) {
      setMenuPos({
        bottom: window.innerHeight - rect.top + 4,
        left,
        width,
        maxHeight,
      });
    } else {
      setMenuPos({
        top: rect.bottom + 4,
        left,
        width,
        maxHeight,
      });
    }
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updateMenuPosition();
    };
    const handleResize = () => updateMenuPosition();

    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [open, updateMenuPosition]);

  const filtered = options.filter((opt) =>
    opt.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  const handleSelect = (val: string) => {
    onChange(val);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      {/* Hidden input to preserve native HTML required validation */}
      {required && (
        <input
          tabIndex={-1}
          required
          value={value}
          onChange={() => {}}
          style={{
            position: 'absolute',
            opacity: 0,
            width: 1,
            height: 1,
            bottom: 0,
            left: '50%',
            pointerEvents: 'none',
          }}
        />
      )}

      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <input
          ref={inputRef}
          type="text"
          disabled={disabled}
          className="form-control"
          placeholder={selectedOption ? selectedOption.label : placeholder}
          value={open && !disabled ? query : selectedOption?.label ?? ''}
          onFocus={() => {
            if (disabled) return;
            updateMenuPosition();
            setOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            if (disabled) return;
            setQuery(e.target.value);
            if (!open) {
              updateMenuPosition();
              setOpen(true);
            }
          }}
          onKeyDown={(e) => {
            if (disabled) return;
            if (e.key === 'Escape') {
              setOpen(false);
              setQuery('');
              inputRef.current?.blur();
            } else if (e.key === 'Enter' && open && filtered.length > 0) {
              e.preventDefault();
              handleSelect(filtered[0].value);
            }
          }}
          style={{
            borderRadius: 10,
            paddingRight: allowClear && value && !disabled ? 54 : 32,
            cursor: disabled ? 'not-allowed' : 'text',
            opacity: disabled ? 0.55 : 1,
            background: disabled ? 'var(--bg-tertiary)' : undefined,
          }}
        />

        {allowClear && value && !disabled && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
              setQuery('');
              updateMenuPosition();
              setOpen(true);
              inputRef.current?.focus();
            }}
            style={{
              position: 'absolute',
              right: 28,
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: 4,
              display: 'inline-flex',
              alignItems: 'center',
            }}
            title="Hapus pilihan"
          >
            <X size={14} />
          </button>
        )}

        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            if (disabled) return;
            const next = !open;
            if (next) {
              updateMenuPosition();
              setQuery('');
              inputRef.current?.focus();
            }
            setOpen(next);
          }}
          style={{
            position: 'absolute',
            right: 8,
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: disabled ? 'not-allowed' : 'pointer',
            padding: 4,
            display: 'inline-flex',
            alignItems: 'center',
            opacity: disabled ? 0.55 : 1,
          }}
          tabIndex={-1}
        >
          <ChevronDown size={15} />
        </button>
      </div>

      {typeof document !== 'undefined' &&
        open &&
        !disabled &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: menuPos.top,
              bottom: menuPos.bottom,
              left: menuPos.left,
              width: menuPos.width,
              zIndex: 90,
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: 10,
              boxShadow: 'var(--shadow-lg)',
              maxHeight: menuPos.maxHeight,
              overflowY: 'auto',
              padding: 4,
            }}
          >
            {filtered.length === 0 ? (
              <div style={{ padding: '10px 12px', fontSize: 13, color: 'var(--text-muted)', textAlign: 'center' }}>
                Tidak ada hasil cocok
              </div>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(opt.value);
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: 'none',
                      background: isSelected ? 'var(--primary-bg)' : 'transparent',
                      color: isSelected ? 'var(--primary)' : 'var(--text-primary)',
                      fontWeight: isSelected ? 600 : 400,
                      fontSize: 13,
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <span>{opt.label}</span>
                    {isSelected && <Check size={14} />}
                  </button>
                );
              })
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
