'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { formatCurrency } from './procurementUtils';
import type { SupplierItem } from '../types';

interface SupplierPriceDropdownProps {
  offers: SupplierItem[];
  selectedOfferId: number;
  onSelect: (offerId: number) => void;
}

export default function SupplierPriceDropdown({
  offers,
  selectedOfferId,
  onSelect,
}: SupplierPriceDropdownProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; minWidth: number }>({
    top: 0,
    left: 0,
    minWidth: 260,
  });

  const activeOffer =
    offers.find((o) => Number(o.id) === selectedOfferId) ?? offers[0];

  const prices = offers.map((o) => Number(o.price || 0));
  const lowestPrice = Math.min(...prices);
  const sameCurrency = new Set(offers.map((o) => o.currency_code || 'IDR')).size === 1;
  const hasPriceDiff = sameCurrency && offers.length > 1 && Math.max(...prices) > lowestPrice;

  useEffect(() => {
    if (!open) return;

    const handleCloseOnOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current &&
        !buttonRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleViewportChange = () => setOpen(false);

    document.addEventListener('mousedown', handleCloseOnOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);

    return () => {
      document.removeEventListener('mousedown', handleCloseOnOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [open]);

  const handleToggle = () => {
    if (open) {
      setOpen(false);
      return;
    }

    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const estimatedHeight = Math.min(260, 44 + offers.length * 42);
      const openUpward =
        window.innerHeight - rect.bottom < estimatedHeight && rect.top > estimatedHeight;
      const menuWidth = Math.max(270, rect.width);
      const maxLeft = Math.max(12, window.innerWidth - menuWidth - 12);

      setMenuPos({
        top: openUpward ? rect.top - estimatedHeight - 6 : rect.bottom + 6,
        left: Math.min(rect.left, maxLeft),
        minWidth: menuWidth,
      });
    }

    setOpen(true);
  };

  if (!activeOffer) return null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 10px',
          borderRadius: 9,
          background: open ? 'var(--primary-bg)' : 'var(--bg-primary)',
          border: `1px solid ${open ? 'var(--primary)' : 'var(--border-color)'}`,
          color: 'var(--text-primary)',
          fontSize: 12.5,
          fontWeight: 700,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          transition: 'border-color 0.15s, background-color 0.15s',
        }}
        title="Lihat daftar harga tiap supplier"
      >
        <span>{formatCurrency(activeOffer.price, activeOffer.currency_code, activeOffer.currency_symbol)}</span>
        {offers.length > 1 && (
          <span
            style={{
              padding: '1px 6px',
              borderRadius: 999,
              background: 'var(--primary-bg)',
              color: 'var(--primary)',
              fontSize: 10.5,
              fontWeight: 700,
            }}
          >
            {offers.length} supplier
          </span>
        )}
        <ChevronDown
          size={14}
          style={{
            color: 'var(--text-muted)',
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.15s ease',
          }}
        />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="listbox"
          style={{
            position: 'fixed',
            top: menuPos.top,
            left: menuPos.left,
            minWidth: menuPos.minWidth,
            maxWidth: 340,
            maxHeight: 260,
            overflowY: 'auto',
            zIndex: 80,
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: 12,
            boxShadow: 'var(--shadow-lg)',
            padding: 6,
          }}
        >
          <div
            style={{
              padding: '4px 8px 6px',
              fontSize: 10.5,
              fontWeight: 700,
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              letterSpacing: 0.4,
              borderBottom: '1px solid var(--border-color)',
              marginBottom: 4,
            }}
          >
            Harga per Supplier ({offers.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {offers.map((offer) => {
              const offerId = Number(offer.id);
              const isSelected = offerId === Number(activeOffer.id);
              const isLowest = hasPriceDiff && Number(offer.price || 0) === lowestPrice;

              return (
                <button
                  key={offerId}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelect(offerId);
                    setOpen(false);
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: 'none',
                    background: isSelected ? 'var(--primary-bg)' : 'transparent',
                    color: isSelected ? 'var(--primary)' : 'var(--text-primary)',
                    fontSize: 12.5,
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                    <span style={{ fontWeight: isSelected ? 700 : 600 }}>
                      {offer.supplier_name}
                    </span>
                    {isLowest && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          color: 'var(--success)',
                        }}
                      >
                        Harga terendah
                      </span>
                    )}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <span style={{ fontWeight: 700 }}>
                      {formatCurrency(offer.price, offer.currency_code, offer.currency_symbol)}
                    </span>
                    {isSelected && <Check size={14} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
