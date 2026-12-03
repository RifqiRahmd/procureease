import type React from 'react';

export function formatRupiah(val: string | number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(val || 0));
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
      return { background: 'var(--success-bg)', color: 'var(--success)' };
    case 'Rejected':
    case 'Ditolak':
      return { background: 'var(--danger-bg)', color: 'var(--danger)' };
    case 'Pending Manager':
    case 'Pending Director':
    case 'Submitted':
    case 'Diproses':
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
