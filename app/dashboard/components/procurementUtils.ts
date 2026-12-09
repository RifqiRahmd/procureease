import type React from 'react';

export function formatCurrency(
  val: string | number,
  currencyCode?: string | null,
  currencySymbol?: string | null
): string {
  const num = Number(val || 0);
  const code = (currencyCode || 'IDR').trim().toUpperCase();
  const isZeroDecimal = code === 'IDR' || code === 'JPY';
  try {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: isZeroDecimal ? 0 : 2,
      maximumFractionDigits: isZeroDecimal ? 0 : 2,
    }).format(num);
  } catch {
    const prefix = currencySymbol || code;
    return `${prefix} ${num.toLocaleString('id-ID', {
      minimumFractionDigits: isZeroDecimal ? 0 : 2,
      maximumFractionDigits: isZeroDecimal ? 0 : 2,
    })}`;
  }
}

export function formatRupiah(val: string | number): string {
  return formatCurrency(val, 'IDR', 'Rp');
}

export function formatDateShort(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parsed = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function formatDateTime(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

export function getStatusBadgeStyle(status: string): React.CSSProperties {
  switch (status) {
    case 'Approved':
    case 'Selesai':
    case 'Completed':
    case 'Selected':
      return { background: 'var(--success-bg)', color: 'var(--success)' };
    case 'Rejected':
    case 'Ditolak':
    case 'Declined':
    case 'Cancelled':
      return { background: 'var(--danger-bg)', color: 'var(--danger)' };
    case 'Pending Manager':
    case 'Pending Director':
    case 'Submitted':
    case 'Diproses':
    case 'Sent to Supplier':
    case 'Sent':
    case 'Pending':
    case 'Quotation Received':
    case 'Quoted':
    case 'Received':
      return { background: 'var(--warning-bg)', color: 'var(--warning)' };
    default:
      return { background: 'var(--bg-tertiary)', color: 'var(--text-muted)' };
  }
}

export function getPoStatusLabel(status: string): string {
  switch (status) {
    case 'Pending Manager':
      return 'Menunggu Manajer (Tahap 1)';
    case 'Pending Director':
      return 'Menunggu Direksi (Tahap 2)';
    case 'Approved':
      return 'Disetujui';
    case 'Rejected':
      return 'Ditolak';
    default:
      return status;
  }
}

export function getRfqStatusLabel(status: string): string {
  switch (status) {
    case 'Draft':
      return 'Draft';
    case 'Submitted':
      return 'Diajukan';
    case 'Sent to Supplier':
      return 'Dikirim ke Supplier';
    case 'Quotation Received':
      return 'Penawaran Diterima';
    case 'Completed':
      return 'Selesai';
    case 'Rejected':
      return 'Ditolak';
    case 'Cancelled':
      return 'Dibatalkan';
    default:
      return status;
  }
}
