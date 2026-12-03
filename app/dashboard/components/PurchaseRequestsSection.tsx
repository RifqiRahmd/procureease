'use client';

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Pencil,
  Plus,
  Send,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import Modal from './Modal';
import SearchableSelect from './SearchableSelect';
import StatusSelect, { type StatusOption } from './StatusSelect';
import {
  formatDateShort,
  formatDateTime,
  formatRupiah,
  getStatusBadgeStyle,
} from './procurementUtils';
import type { ItemVariant, PurchaseRequest, SupplierItem } from '../types';

interface PurchaseRequestsSectionProps {
  role: string;
  purchaseRequests: PurchaseRequest[];
  variants: ItemVariant[];
  supplierItems: SupplierItem[];
  onRefresh: () => Promise<void>;
  onNotify?: (message: string) => void;
  onCreatePoFromPr?: (pr: PurchaseRequest) => void;
}

interface DraftPrItem {
  variant_id: number;
  label: string;
  satuan: string;
  harga_referensi: number;
  jumlah: number;
  catatan: string;
}

export default function PurchaseRequestsSection({
  role,
  purchaseRequests,
  variants,
  supplierItems,
  onRefresh,
  onNotify,
  onCreatePoFromPr,
}: PurchaseRequestsSectionProps) {
  const isWarehouse = role === 'warehouse';
  const isStaff = role === 'staff';

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editingPrId, setEditingPrId] = useState<number | null>(null);
  const [nomorPr, setNomorPr] = useState('');
  const [tanggalDibutuhkan, setTanggalDibutuhkan] = useState('');
  const [tujuanPengajuan, setTujuanPengajuan] = useState('');
  const [catatan, setCatatan] = useState('');
  const [draftItems, setDraftItems] = useState<DraftPrItem[]>([]);

  const [pickVariantId, setPickVariantId] = useState('');
  const [pickQty, setPickQty] = useState('1');
  const [pickNote, setPickNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [detailPr, setDetailPr] = useState<PurchaseRequest | null>(null);
  const [processPr, setProcessPr] = useState<PurchaseRequest | null>(null);
  const [processStatus, setProcessStatus] = useState<'Diproses' | 'Selesai' | 'Ditolak'>('Diproses');
  const [processNote, setProcessNote] = useState('');

  // Map variant_id -> highest reference price from supplierItems
  const maxPriceMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const row of supplierItems) {
      const vid = Number(row.variant_id);
      const price = Number(row.price || 0);
      const prev = map.get(vid) ?? 0;
      if (price > prev) map.set(vid, price);
    }
    return map;
  }, [supplierItems]);

  const variantOptions = useMemo(
    () =>
      variants.map((v) => {
        const refPrice = maxPriceMap.get(Number(v.id)) ?? 0;
        const unit = v.unit_symbol || v.unit_name;
        return {
          value: String(v.id),
          label: `${v.item_name} — ${v.type_name} (${v.brand_name})${v.specification ? ` • ${v.specification}` : ''} [${unit}]${refPrice > 0 ? ` — Est. ${formatRupiah(refPrice)}` : ''}`,
        };
      }),
    [variants, maxPriceMap]
  );

  const filteredList = useMemo(() => {
    if (statusFilter === 'ALL') return purchaseRequests;
    return purchaseRequests.filter((pr) => pr.status === statusFilter);
  }, [purchaseRequests, statusFilter]);

  const statusFilterOptions = useMemo<StatusOption[]>(() => {
    const countOf = (st: string) => purchaseRequests.filter((p) => p.status === st).length;
    const opts: StatusOption[] = [
      { value: 'ALL', label: 'Semua Status', dotColor: 'var(--primary)', count: purchaseRequests.length },
    ];
    if (isWarehouse) {
      opts.push({ value: 'Draft', label: 'Draft', dotColor: 'var(--text-muted)', count: countOf('Draft') });
    }
    opts.push(
      { value: 'Submitted', label: 'Submitted', dotColor: 'var(--warning)', count: countOf('Submitted') },
      { value: 'Diproses', label: 'Diproses', dotColor: 'var(--warning)', count: countOf('Diproses') },
      { value: 'Selesai', label: 'Selesai', dotColor: 'var(--success)', count: countOf('Selesai') },
      { value: 'Ditolak', label: 'Ditolak', dotColor: 'var(--danger)', count: countOf('Ditolak') }
    );
    return opts;
  }, [purchaseRequests, isWarehouse]);

  const processStatusOptions: StatusOption[] = [
    { value: 'Diproses', label: 'Diproses', dotColor: 'var(--warning)' },
    { value: 'Selesai', label: 'Selesai', dotColor: 'var(--success)' },
    { value: 'Ditolak', label: 'Ditolak', dotColor: 'var(--danger)' },
  ];

  const openCreateModal = () => {
    setEditingPrId(null);
    setNomorPr('');
    setTanggalDibutuhkan('');
    setTujuanPengajuan('');
    setCatatan('');
    setDraftItems([]);
    setPickVariantId('');
    setPickQty('1');
    setPickNote('');
    setError('');
    setFormOpen(true);
  };

  const openEditModal = (pr: PurchaseRequest) => {
    setEditingPrId(pr.id);
    setNomorPr(pr.nomor_pr);
    setTanggalDibutuhkan(pr.tanggal_dibutuhkan ? String(pr.tanggal_dibutuhkan).slice(0, 10) : '');
    setTujuanPengajuan(pr.tujuan_pengajuan ?? '');
    setCatatan(pr.catatan ?? '');
    setDraftItems(
      pr.items.map((it) => ({
        variant_id: Number(it.variant_id),
        label: `${it.item_name} — ${it.type_name} (${it.brand_name})`,
        satuan: it.satuan || '-',
        harga_referensi: Number(it.harga_referensi || 0),
        jumlah: Number(it.jumlah),
        catatan: it.catatan ?? '',
      }))
    );
    setPickVariantId('');
    setPickQty('1');
    setPickNote('');
    setError('');
    setFormOpen(true);
  };

  const handleAddDraftItem = () => {
    const vid = Number(pickVariantId);
    const v = variants.find((item) => Number(item.id) === vid);
    if (!v) return;

    const variantId = Number(v.id);
    const qty = Math.max(1, Number(pickQty) || 1);
    const note = pickNote.trim();
    const refPrice = maxPriceMap.get(variantId) ?? 0;
    const satuan = v.unit_symbol || v.unit_name;

    setDraftItems((prev) => {
      const idx = prev.findIndex((d) => Number(d.variant_id) === variantId && d.catatan === note);
      if (idx !== -1) {
        return prev.map((d, i) => (i === idx ? { ...d, jumlah: d.jumlah + qty } : d));
      }
      return [
        ...prev,
        {
          variant_id: variantId,
          label: `${v.item_name} — ${v.type_name} (${v.brand_name})`,
          satuan,
          harga_referensi: refPrice,
          jumlah: qty,
          catatan: note,
        },
      ];
    });

    setPickVariantId('');
    setPickQty('1');
    setPickNote('');
  };

  const handleSavePr = async (submit: boolean) => {
    if (draftItems.length === 0) {
      setError('Tambahkan minimal 1 barang terlebih dahulu.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const url = editingPrId ? `/api/purchase-requests/${editingPrId}` : '/api/purchase-requests';
      const method = editingPrId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nomor_pr: nomorPr.trim() || undefined,
          tanggal_dibutuhkan: tanggalDibutuhkan || null,
          tujuan_pengajuan: tujuanPengajuan.trim() || null,
          catatan: catatan.trim() || null,
          submit,
          items: draftItems.map((d) => ({
            variant_id: d.variant_id,
            jumlah: d.jumlah,
            catatan: d.catatan,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal menyimpan Purchase Request');
        return;
      }
      setFormOpen(false);
      await onRefresh();
      onNotify?.(submit ? 'Purchase Request berhasil diajukan' : 'Draft Purchase Request tersimpan');
    } catch {
      setError('Terjadi kesalahan jaringan');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitDraft = async (pr: PurchaseRequest) => {
    if (!confirm(`Ajukan PR ${pr.nomor_pr} ke Procurement Staff?`)) return;
    const res = await fetch(`/api/purchase-requests/${pr.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'submit' }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.error || 'Gagal mengajukan PR');
      return;
    }
    await onRefresh();
    onNotify?.(`PR ${pr.nomor_pr} berhasil diajukan`);
  };

  const handleDeleteDraft = async (pr: PurchaseRequest) => {
    if (!confirm(`Hapus draft PR ${pr.nomor_pr}?`)) return;
    const res = await fetch(`/api/purchase-requests/${pr.id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) {
      alert(json.error || 'Gagal menghapus PR');
      return;
    }
    await onRefresh();
    onNotify?.(`Draft PR ${pr.nomor_pr} dihapus`);
  };

  const handleConfirmProcess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!processPr) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/purchase-requests/${processPr.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: processStatus, keterangan: processNote }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json.error || 'Gagal memproses PR');
        return;
      }
      const processedNo = processPr.nomor_pr;
      setProcessPr(null);
      setProcessNote('');
      await onRefresh();
      onNotify?.(`PR ${processedNo} diperbarui ke status ${processStatus}`);
    } finally {
      setSubmitting(false);
    }
  };

  const draftEstimateTotal = draftItems.reduce(
    (sum, it) => sum + it.jumlah * it.harga_referensi,
    0
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Modal Create / Edit PR (Warehouse only) */}
      <Modal
        open={isWarehouse && formOpen}
        title={editingPrId ? 'Edit Draft Purchase Request' : 'Buat Purchase Request Baru'}
        onClose={() => setFormOpen(false)}
        maxWidth={840}
      >
        {error && (
          <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 13 }}>
            {error}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12, marginBottom: 16 }}>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Nomor PR (opsional, otomatis jika kosong)
            </label>
            <input
              type="text"
              className="form-control"
              placeholder="Otomatis: PR-YYYYMMDD-XXXX"
              value={nomorPr}
              onChange={(e) => setNomorPr(e.target.value)}
              style={{ borderRadius: 10 }}
            />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Tanggal Dibutuhkan
            </label>
            <input
              type="date"
              className="form-control"
              value={tanggalDibutuhkan}
              onChange={(e) => setTanggalDibutuhkan(e.target.value)}
              style={{ borderRadius: 10 }}
            />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Tujuan Pengajuan
            </label>
            <input
              type="text"
              className="form-control"
              placeholder="Misal: Restock Gudang Utama"
              value={tujuanPengajuan}
              onChange={(e) => setTujuanPengajuan(e.target.value)}
              style={{ borderRadius: 10 }}
            />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Catatan Umum
            </label>
            <input
              type="text"
              className="form-control"
              placeholder="Catatan tambahan..."
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              style={{ borderRadius: 10 }}
            />
          </div>
        </div>

        {/* Add item row */}
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-color)',
            marginBottom: 16,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10, color: 'var(--text-primary)' }}>
            Tambah Item Barang
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
            <div className="form-group" style={{ flex: '2 1 260px' }}>
              <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>
                Variasi Barang *
              </label>
              <SearchableSelect
                placeholder="Cari barang, jenis, brand..."
                value={pickVariantId}
                onChange={setPickVariantId}
                options={variantOptions}
              />
            </div>
            <div className="form-group" style={{ flex: '0 0 95px' }}>
              <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>
                Jumlah *
              </label>
              <input
                type="number"
                min={1}
                step="any"
                className="form-control"
                value={pickQty}
                onChange={(e) => setPickQty(e.target.value)}
                style={{ borderRadius: 10 }}
              />
            </div>
            <div className="form-group" style={{ flex: '1 1 160px' }}>
              <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>
                Catatan Item
              </label>
              <input
                type="text"
                className="form-control"
                placeholder="Opsional..."
                value={pickNote}
                onChange={(e) => setPickNote(e.target.value)}
                style={{ borderRadius: 10 }}
              />
            </div>
            <button
              type="button"
              onClick={handleAddDraftItem}
              disabled={!pickVariantId}
              className="btn btn-primary"
              style={{
                padding: '10px 14px',
                borderRadius: 10,
                fontWeight: 600,
                fontSize: 13,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 41,
              }}
            >
              <Plus size={15} />
              Tambah
            </button>
          </div>
        </div>

        {/* Items list */}
        <div style={{ overflowX: 'auto', marginBottom: 16 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={{ padding: '8px' }}>Barang</th>
                <th style={{ padding: '8px', width: 90 }}>Qty</th>
                <th style={{ padding: '8px' }}>Satuan</th>
                <th style={{ padding: '8px' }}>Est. Harga</th>
                <th style={{ padding: '8px' }}>Subtotal Est.</th>
                <th style={{ padding: '8px' }}>Catatan</th>
                <th style={{ padding: '8px', textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {draftItems.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)' }}>
                    Belum ada barang ditambahkan.
                  </td>
                </tr>
              ) : (
                draftItems.map((it, idx) => (
                  <tr key={`${it.variant_id}-${idx}`} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '8px', fontWeight: 600 }}>{it.label}</td>
                    <td style={{ padding: '8px' }}>
                      <input
                        type="number"
                        min={1}
                        step="any"
                        className="form-control"
                        value={it.jumlah}
                        onChange={(e) => {
                          const next = Math.max(1, Number(e.target.value) || 1);
                          setDraftItems((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, jumlah: next } : row))
                          );
                        }}
                        style={{ padding: '5px 8px', borderRadius: 8, width: 76, fontSize: 12.5 }}
                      />
                    </td>
                    <td style={{ padding: '8px' }}>{it.satuan}</td>
                    <td style={{ padding: '8px' }}>
                      {it.harga_referensi > 0 ? formatRupiah(it.harga_referensi) : '-'}
                    </td>
                    <td style={{ padding: '8px', fontWeight: 600 }}>
                      {it.harga_referensi > 0 ? formatRupiah(it.jumlah * it.harga_referensi) : '-'}
                    </td>
                    <td style={{ padding: '8px' }}>{it.catatan || '-'}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                        style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>
            Total Estimasi:{' '}
            <span style={{ color: 'var(--primary)' }}>{formatRupiah(draftEstimateTotal)}</span>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="btn"
              onClick={() => setFormOpen(false)}
              style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontWeight: 600 }}
            >
              Batal
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSavePr(false)}
              className="btn"
              style={{ padding: '10px 16px', borderRadius: 10, background: 'var(--primary-bg)', color: 'var(--primary)', fontWeight: 600 }}
            >
              Simpan Draft
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSavePr(true)}
              className="btn btn-primary"
              style={{ padding: '10px 18px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Send size={15} />
              Ajukan PR
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal Detail PR */}
      <Modal
        open={Boolean(detailPr)}
        title={detailPr ? `Detail Purchase Request — ${detailPr.nomor_pr}` : ''}
        onClose={() => setDetailPr(null)}
        maxWidth={820}
      >
        {detailPr && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 10,
                padding: 14,
                borderRadius: 10,
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                fontSize: 13,
              }}
            >
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Pemohon (Warehouse)</div>
                <div style={{ fontWeight: 600 }}>{detailPr.warehouse_user_name}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Status</div>
                <span
                  style={{
                    ...getStatusBadgeStyle(detailPr.status),
                    display: 'inline-block',
                    marginTop: 2,
                    padding: '3px 9px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 700,
                  }}
                >
                  {detailPr.status}
                </span>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tanggal Pengajuan</div>
                <div style={{ fontWeight: 600 }}>{formatDateShort(detailPr.tanggal_pengajuan)}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tanggal Dibutuhkan</div>
                <div style={{ fontWeight: 600 }}>{formatDateShort(detailPr.tanggal_dibutuhkan)}</div>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tujuan &amp; Catatan</div>
                <div>
                  {detailPr.tujuan_pengajuan || '-'}
                  {detailPr.catatan ? ` — ${detailPr.catatan}` : ''}
                </div>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '8px' }}>Barang</th>
                    <th style={{ padding: '8px' }}>Spesifikasi</th>
                    <th style={{ padding: '8px' }}>Qty</th>
                    <th style={{ padding: '8px' }}>Harga Ref.</th>
                    <th style={{ padding: '8px' }}>Subtotal Est.</th>
                    <th style={{ padding: '8px' }}>Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {detailPr.items.map((it) => (
                    <tr key={it.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '8px' }}>
                        <div style={{ fontWeight: 600 }}>{it.item_name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {it.category_name} • {it.type_name} • {it.brand_name}
                        </div>
                      </td>
                      <td style={{ padding: '8px' }}>{it.spesifikasi || '-'}</td>
                      <td style={{ padding: '8px', fontWeight: 600 }}>
                        {it.jumlah} {it.satuan || ''}
                      </td>
                      <td style={{ padding: '8px' }}>{formatRupiah(it.harga_referensi)}</td>
                      <td style={{ padding: '8px', fontWeight: 600 }}>
                        {formatRupiah(it.subtotal_estimasi)}
                      </td>
                      <td style={{ padding: '8px' }}>{it.catatan || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ textAlign: 'right', fontSize: 14, fontWeight: 700 }}>
              Total Estimasi:{' '}
              <span style={{ color: 'var(--primary)' }}>{formatRupiah(detailPr.total_estimasi)}</span>
            </div>

            {detailPr.history.length > 0 && (
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Riwayat Aktivitas</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {detailPr.history.map((h) => (
                    <div
                      key={h.id}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        background: 'var(--bg-primary)',
                        fontSize: 12,
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <strong>{h.aktivitas}</strong> oleh <strong>{h.user_name}</strong>
                        {h.keterangan ? ` — "${h.keterangan}"` : ''}
                      </div>
                      <div style={{ color: 'var(--text-muted)' }}>{formatDateTime(h.created_at)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Staff Proses PR */}
      <Modal
        open={isStaff && Boolean(processPr)}
        title={processPr ? `Proses Purchase Request — ${processPr.nomor_pr}` : ''}
        onClose={() => setProcessPr(null)}
        maxWidth={500}
      >
        <form onSubmit={handleConfirmProcess} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Update Status PR *
            </label>
            <StatusSelect
              fullWidth
              options={processStatusOptions}
              value={processStatus}
              onChange={(val) =>
                setProcessStatus(val as 'Diproses' | 'Selesai' | 'Ditolak')
              }
            />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Keterangan / Catatan Proses
            </label>
            <textarea
              rows={3}
              className="form-control"
              placeholder="Misal: Sedang dibuatkan PO ke supplier..."
              value={processNote}
              onChange={(e) => setProcessNote(e.target.value)}
              style={{ borderRadius: 10 }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button
              type="button"
              className="btn"
              onClick={() => setProcessPr(null)}
              style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary"
              style={{ padding: '10px 16px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <CheckCircle2 size={15} />
              Simpan Status
            </button>
          </div>
        </form>
      </Modal>

      {/* Main Card */}
      <div className="card" style={{ padding: 24 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 16,
          }}
        >
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
              Purchase Request ({filteredList.length})
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
              {isWarehouse
                ? 'Buat dan ajukan permintaan pengadaan stok gudang ke tim Procurement.'
                : isStaff
                ? 'Tinjau dan proses Purchase Request dari Warehouse.'
                : 'Daftar Purchase Request yang telah diajukan oleh Warehouse.'}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <StatusSelect
              align="right"
              minWidth={195}
              options={statusFilterOptions}
              value={statusFilter}
              onChange={setStatusFilter}
            />

            {isWarehouse && (
              <button
                type="button"
                onClick={openCreateModal}
                className="btn btn-primary"
                style={{
                  padding: '10px 16px',
                  borderRadius: 10,
                  fontWeight: 600,
                  fontSize: 13,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Plus size={16} />
                Buat Purchase Request
              </button>
            )}
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
              <th style={{ padding: '10px 8px' }}>Nomor PR</th>
              <th style={{ padding: '10px 8px' }}>Pemohon</th>
              <th style={{ padding: '10px 8px' }}>Tgl Pengajuan</th>
              <th style={{ padding: '10px 8px' }}>Tgl Dibutuhkan</th>
              <th style={{ padding: '10px 8px' }}>Tujuan</th>
              <th style={{ padding: '10px 8px' }}>Jml Item</th>
              <th style={{ padding: '10px 8px' }}>Est. Total</th>
              <th style={{ padding: '10px 8px' }}>Status</th>
              <th style={{ padding: '10px 8px', textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filteredList.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                  Belum ada data Purchase Request.
                </td>
              </tr>
            ) : (
              filteredList.map((pr) => (
                <tr key={pr.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '10px 8px', fontWeight: 700 }}>{pr.nomor_pr}</td>
                  <td style={{ padding: '10px 8px' }}>{pr.warehouse_user_name}</td>
                  <td style={{ padding: '10px 8px' }}>{formatDateShort(pr.tanggal_pengajuan)}</td>
                  <td style={{ padding: '10px 8px' }}>{formatDateShort(pr.tanggal_dibutuhkan)}</td>
                  <td style={{ padding: '10px 8px', maxWidth: 200 }}>{pr.tujuan_pengajuan || '-'}</td>
                  <td style={{ padding: '10px 8px' }}>{pr.items.length} item</td>
                  <td style={{ padding: '10px 8px', fontWeight: 600 }}>
                    {formatRupiah(pr.total_estimasi)}
                  </td>
                  <td style={{ padding: '10px 8px' }}>
                    <span
                      style={{
                        ...getStatusBadgeStyle(pr.status),
                        padding: '3px 10px',
                        borderRadius: 999,
                        fontSize: 11.5,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {pr.status}
                    </span>
                  </td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setDetailPr(pr)}
                      style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}
                      title="Lihat Detail"
                    >
                      <Eye size={14} />
                    </button>

                    {isWarehouse && pr.status === 'Draft' && (
                      <>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => openEditModal(pr)}
                          style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }}
                          title="Edit Draft"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => handleSubmitDraft(pr)}
                          style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--success-bg)', color: 'var(--success)' }}
                          title="Ajukan PR"
                        >
                          <Send size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => handleDeleteDraft(pr)}
                          style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}
                          title="Hapus Draft"
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}

                    {isStaff && (pr.status === 'Submitted' || pr.status === 'Diproses') && (
                      <>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => {
                            setProcessPr(pr);
                            setProcessStatus(pr.status === 'Submitted' ? 'Diproses' : 'Selesai');
                            setProcessNote('');
                          }}
                          style={{
                            padding: '6px 10px',
                            marginRight: 6,
                            borderRadius: 8,
                            background: 'var(--warning-bg)',
                            color: 'var(--warning)',
                            fontSize: 12,
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                          title="Proses status PR"
                        >
                          <ClipboardCheck size={13} />
                          Proses
                        </button>
                        {onCreatePoFromPr && (
                          <button
                            type="button"
                            className="btn"
                            onClick={() => onCreatePoFromPr(pr)}
                            style={{
                              padding: '6px 10px',
                              borderRadius: 8,
                              background: 'var(--primary-bg)',
                              color: 'var(--primary)',
                              fontSize: 12,
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                            title="Buat Purchase Order dari PR ini"
                          >
                            <ShoppingCart size={13} />
                            Buat PO
                          </button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
