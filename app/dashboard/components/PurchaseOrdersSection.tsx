'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import Modal from './Modal';
import SearchableSelect from './SearchableSelect';
import StatusSelect, { type StatusOption } from './StatusSelect';
import {
  formatDateShort,
  formatDateTime,
  formatRupiah,
  getPoStatusLabel,
  getStatusBadgeStyle,
} from './procurementUtils';
import type { PurchaseOrder, PurchaseRequest, Supplier, SupplierItem } from '../types';

interface PurchaseOrdersSectionProps {
  role: string;
  purchaseOrders: PurchaseOrder[];
  suppliers: Supplier[];
  supplierItems: SupplierItem[];
  prSourceForPo: PurchaseRequest | null;
  onClearPrSource: () => void;
  onRefresh: () => Promise<void>;
  onNotify?: (message: string) => void;
}

interface DraftPoItem {
  supplier_item_id: number;
  variant_id: number;
  label: string;
  satuan: string;
  harga_satuan: number;
  jumlah: number;
  catatan: string;
}

export default function PurchaseOrdersSection({
  role,
  purchaseOrders,
  suppliers,
  supplierItems,
  prSourceForPo,
  onClearPrSource,
  onRefresh,
  onNotify,
}: PurchaseOrdersSectionProps) {
  const isStaff = role === 'staff';
  const isManager = role === 'manager';
  const isDirector = role === 'director';

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editingPoId, setEditingPoId] = useState<number | null>(null);
  const [nomorPo, setNomorPo] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [tanggalPo, setTanggalPo] = useState('');
  const [tanggalPengiriman, setTanggalPengiriman] = useState('');
  const [alamatPengiriman, setAlamatPengiriman] = useState('');
  const [catatan, setCatatan] = useState('');
  const [pajakPersen, setPajakPersen] = useState<'11' | '12'>('11');
  const [biayaLain, setBiayaLain] = useState('0');
  const [draftItems, setDraftItems] = useState<DraftPoItem[]>([]);

  const [pickSupplierItemId, setPickSupplierItemId] = useState('');
  const [pickQty, setPickQty] = useState('1');
  const [pickNote, setPickNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [detailPo, setDetailPo] = useState<PurchaseOrder | null>(null);
  const [approvalTarget, setApprovalTarget] = useState<PurchaseOrder | null>(null);
  const [approvalNote, setApprovalNote] = useState('');

  // Auto-open PO form when Staff clicks "Buat PO" from a PR
  useEffect(() => {
    if (!isStaff || !prSourceForPo) return;
    const timer = window.setTimeout(() => {
      setEditingPoId(null);
      setNomorPo('');
      setSupplierId('');
      setTanggalPo(new Date().toISOString().slice(0, 10));
      setTanggalPengiriman(
        prSourceForPo.tanggal_dibutuhkan
          ? String(prSourceForPo.tanggal_dibutuhkan).slice(0, 10)
          : ''
      );
      setAlamatPengiriman('');
      setCatatan(`Ref PR: ${prSourceForPo.nomor_pr}${prSourceForPo.tujuan_pengajuan ? ` (${prSourceForPo.tujuan_pengajuan})` : ''}`);
      setPajakPersen('11');
      setBiayaLain('0');
      setDraftItems([]);
      setPickSupplierItemId('');
      setPickQty('1');
      setPickNote('');
      setError('');
      setFormOpen(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isStaff, prSourceForPo]);

  const supplierProducts = useMemo(() => {
    const sid = Number(supplierId);
    if (!sid) return [];
    return supplierItems.filter((si) => Number(si.supplier_id) === sid);
  }, [supplierItems, supplierId]);

  const filteredList = useMemo(() => {
    if (statusFilter === 'ALL') return purchaseOrders;
    return purchaseOrders.filter((po) => po.status === statusFilter);
  }, [purchaseOrders, statusFilter]);

  const statusFilterOptions = useMemo<StatusOption[]>(() => {
    const countOf = (st: string) => purchaseOrders.filter((p) => p.status === st).length;
    const opts: StatusOption[] = [
      { value: 'ALL', label: 'Semua Status', dotColor: 'var(--primary)', count: purchaseOrders.length },
    ];
    if (isStaff) {
      opts.push({ value: 'Draft', label: 'Draft', dotColor: 'var(--text-muted)', count: countOf('Draft') });
    }
    opts.push(
      { value: 'Pending Manager', label: 'Menunggu Manajer (Tahap 1)', dotColor: 'var(--warning)', count: countOf('Pending Manager') },
      { value: 'Pending Director', label: 'Menunggu Direksi (Tahap 2)', dotColor: 'var(--warning)', count: countOf('Pending Director') },
      { value: 'Approved', label: 'Disetujui', dotColor: 'var(--success)', count: countOf('Approved') },
      { value: 'Rejected', label: 'Ditolak', dotColor: 'var(--danger)', count: countOf('Rejected') }
    );
    return opts;
  }, [purchaseOrders, isStaff]);

  const canCurrentUserApprove = (po: PurchaseOrder): boolean => {
    if (isManager && po.status === 'Pending Manager') return true;
    if (isDirector && po.status === 'Pending Director') return true;
    return false;
  };

  const openCreateModal = () => {
    onClearPrSource();
    setEditingPoId(null);
    setNomorPo('');
    setSupplierId('');
    setTanggalPo(new Date().toISOString().slice(0, 10));
    setTanggalPengiriman('');
    setAlamatPengiriman('');
    setCatatan('');
    setPajakPersen('11');
    setBiayaLain('0');
    setDraftItems([]);
    setPickSupplierItemId('');
    setPickQty('1');
    setPickNote('');
    setError('');
    setFormOpen(true);
  };

  const openEditModal = (po: PurchaseOrder) => {
    onClearPrSource();
    setEditingPoId(po.id);
    setNomorPo(po.nomor_po);
    setSupplierId(String(po.supplier_id));
    setTanggalPo(po.tanggal_po ? String(po.tanggal_po).slice(0, 10) : '');
    setTanggalPengiriman(po.tanggal_pengiriman ? String(po.tanggal_pengiriman).slice(0, 10) : '');
    setAlamatPengiriman(po.alamat_pengiriman ?? '');
    setCatatan(po.catatan ?? '');
    const inferredTaxRate: '11' | '12' =
      Number(po.subtotal) > 0 && (Number(po.pajak) / Number(po.subtotal)) * 100 >= 11.5
        ? '12'
        : '11';
    setPajakPersen(inferredTaxRate);
    setBiayaLain(String(po.biaya_lain ?? 0));
    setDraftItems(
      po.items.map((it) => ({
        supplier_item_id: Number(it.supplier_item_id),
        variant_id: Number(it.variant_id),
        label: `${it.item_name} — ${it.type_name} (${it.brand_name})`,
        satuan: it.satuan || '-',
        harga_satuan: Number(it.harga_satuan),
        jumlah: Number(it.jumlah),
        catatan: it.catatan ?? '',
      }))
    );
    setPickSupplierItemId('');
    setPickQty('1');
    setPickNote('');
    setError('');
    setFormOpen(true);
  };

  const handleSelectSupplier = (nextSupplierId: string) => {
    setSupplierId(nextSupplierId);
    setPickSupplierItemId('');

    const sid = Number(nextSupplierId);
    if (prSourceForPo && sid) {
      // Auto-populate PR items that this supplier provides
      const matched: DraftPoItem[] = [];
      for (const prItem of prSourceForPo.items) {
        const offer = supplierItems.find(
          (si) =>
            Number(si.supplier_id) === sid &&
            Number(si.variant_id) === Number(prItem.variant_id)
        );
        if (offer) {
          matched.push({
            supplier_item_id: Number(offer.id),
            variant_id: Number(offer.variant_id),
            label: `${offer.item_name} — ${offer.type_name} (${offer.brand_name})`,
            satuan: offer.unit_symbol || offer.unit_name,
            harga_satuan: Number(offer.price || 0),
            jumlah: Number(prItem.jumlah),
            catatan: prItem.catatan ?? '',
          });
        }
      }
      setDraftItems(matched);
    } else {
      setDraftItems([]);
    }
  };

  const handleAddDraftItem = () => {
    const siId = Number(pickSupplierItemId);
    const offer = supplierProducts.find((s) => Number(s.id) === siId);
    if (!offer) return;

    const offerId = Number(offer.id);
    const qty = Math.max(1, Number(pickQty) || 1);
    const note = pickNote.trim();
    const satuan = offer.unit_symbol || offer.unit_name;

    setDraftItems((prev) => {
      const idx = prev.findIndex(
        (d) => Number(d.supplier_item_id) === offerId && d.catatan === note
      );
      if (idx !== -1) {
        return prev.map((d, i) => (i === idx ? { ...d, jumlah: d.jumlah + qty } : d));
      }
      return [
        ...prev,
        {
          supplier_item_id: offerId,
          variant_id: Number(offer.variant_id),
          label: `${offer.item_name} — ${offer.type_name} (${offer.brand_name})`,
          satuan,
          harga_satuan: Number(offer.price || 0),
          jumlah: qty,
          catatan: note,
        },
      ];
    });

    setPickSupplierItemId('');
    setPickQty('1');
    setPickNote('');
  };

  const handleSavePo = async (submit: boolean) => {
    if (!supplierId) {
      setError('Supplier wajib dipilih.');
      return;
    }
    if (draftItems.length === 0) {
      setError('Tambahkan minimal 1 item produk dari supplier.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const url = editingPoId ? `/api/purchase-orders/${editingPoId}` : '/api/purchase-orders';
      const method = editingPoId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nomor_po: nomorPo.trim() || undefined,
          supplier_id: Number(supplierId),
          tanggal_po: tanggalPo || undefined,
          tanggal_pengiriman: tanggalPengiriman || null,
          alamat_pengiriman: alamatPengiriman.trim() || null,
          catatan: catatan.trim() || null,
          pajak_persen: Number(pajakPersen),
          biaya_lain: Number(biayaLain) || 0,
          submit,
          items: draftItems.map((d) => ({
            supplier_item_id: d.supplier_item_id,
            jumlah: d.jumlah,
            catatan: d.catatan,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal menyimpan Purchase Order');
        return;
      }
      setFormOpen(false);
      onClearPrSource();
      await onRefresh();
      onNotify?.(
        submit
          ? 'Purchase Order diajukan untuk Approval Manajer (Tahap 1)'
          : 'Draft Purchase Order tersimpan'
      );
    } catch {
      setError('Terjadi kesalahan jaringan');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitDraft = async (po: PurchaseOrder) => {
    if (!confirm(`Ajukan PO ${po.nomor_po} untuk approval Manajer?`)) return;
    const res = await fetch(`/api/purchase-orders/${po.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'submit' }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.error || 'Gagal mengajukan PO');
      return;
    }
    await onRefresh();
    onNotify?.(`PO ${po.nomor_po} diajukan ke Manajer`);
  };

  const handleDeleteDraft = async (po: PurchaseOrder) => {
    if (!confirm(`Hapus draft PO ${po.nomor_po}?`)) return;
    const res = await fetch(`/api/purchase-orders/${po.id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) {
      alert(json.error || 'Gagal menghapus PO');
      return;
    }
    await onRefresh();
    onNotify?.(`Draft PO ${po.nomor_po} dihapus`);
  };

  const handleApprovalAction = async (action: 'approve' | 'reject') => {
    if (!approvalTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/purchase-orders/${approvalTarget.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, catatan: approvalNote }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json.error || 'Gagal memproses approval PO');
        return;
      }
      const poNo = approvalTarget.nomor_po;
      setApprovalTarget(null);
      setApprovalNote('');
      await onRefresh();
      onNotify?.(
        action === 'approve'
          ? `PO ${poNo} disetujui`
          : `PO ${poNo} ditolak`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const taxOptions: StatusOption[] = [
    { value: '11', label: 'PPN 11%' },
    { value: '12', label: 'PPN 12%' },
  ];

  const draftSubtotal = draftItems.reduce((sum, it) => sum + it.jumlah * it.harga_satuan, 0);
  const draftTaxAmount = Math.round(draftSubtotal * (Number(pajakPersen) / 100) * 100) / 100;
  const draftGrandTotal = draftSubtotal + draftTaxAmount + Math.max(0, Number(biayaLain) || 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Modal Create / Edit PO (Staff only) */}
      <Modal
        open={isStaff && formOpen}
        title={editingPoId ? 'Edit Draft Purchase Order' : 'Buat Purchase Order Baru'}
        onClose={() => {
          setFormOpen(false);
          onClearPrSource();
        }}
        maxWidth={880}
      >
        {error && (
          <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 13 }}>
            {error}
          </div>
        )}

        {prSourceForPo && (
          <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)', fontSize: 12.5 }}>
            Membuat PO dari referensi <strong>{prSourceForPo.nomor_pr}</strong> ({prSourceForPo.items.length} item). Pilih Supplier di bawah untuk memuat penawaran item yang tersedia.
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 14 }}>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Nomor PO (otomatis jika kosong)
            </label>
            <input
              type="text"
              className="form-control"
              placeholder="Otomatis: PO-YYYYMMDD-XXXX"
              value={nomorPo}
              onChange={(e) => setNomorPo(e.target.value)}
              style={{ borderRadius: 10 }}
            />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Supplier *
            </label>
            <SearchableSelect
              required
              allowClear={false}
              placeholder="Pilih supplier..."
              value={supplierId}
              onChange={handleSelectSupplier}
              options={suppliers.map((s) => ({
                value: String(s.id),
                label: s.supplier_name,
              }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Tanggal PO
            </label>
            <input
              type="date"
              className="form-control"
              value={tanggalPo}
              onChange={(e) => setTanggalPo(e.target.value)}
              style={{ borderRadius: 10 }}
            />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Tanggal Pengiriman
            </label>
            <input
              type="date"
              className="form-control"
              value={tanggalPengiriman}
              onChange={(e) => setTanggalPengiriman(e.target.value)}
              style={{ borderRadius: 10 }}
            />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Alamat Pengiriman
            </label>
            <input
              type="text"
              className="form-control"
              placeholder="Alamat gudang / kantor..."
              value={alamatPengiriman}
              onChange={(e) => setAlamatPengiriman(e.target.value)}
              style={{ borderRadius: 10 }}
            />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Catatan PO
            </label>
            <input
              type="text"
              className="form-control"
              placeholder="Catatan..."
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              style={{ borderRadius: 10 }}
            />
          </div>
        </div>

        {/* Item Picker */}
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-color)',
            marginBottom: 14,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>
            Tambah Produk Supplier
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
            <div className="form-group" style={{ flex: '2 1 260px' }}>
              <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>
                Produk Supplier *
              </label>
              <SearchableSelect
                disabled={!supplierId}
                placeholder={supplierId ? 'Pilih produk dari supplier...' : 'Pilih supplier dulu'}
                value={pickSupplierItemId}
                onChange={setPickSupplierItemId}
                options={supplierProducts.map((sp) => ({
                  value: String(sp.id),
                  label: `${sp.item_name} — ${sp.type_name} (${sp.brand_name}) [${sp.unit_symbol || sp.unit_name}] — ${formatRupiah(sp.price)}`,
                }))}
              />
            </div>
            <div className="form-group" style={{ flex: '0 0 95px' }}>
              <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>
                Qty *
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
              disabled={!pickSupplierItemId}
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

        {/* Draft items table */}
        <div style={{ overflowX: 'auto', marginBottom: 14 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={{ padding: '8px' }}>Produk</th>
                <th style={{ padding: '8px', width: 90 }}>Qty</th>
                <th style={{ padding: '8px' }}>Satuan</th>
                <th style={{ padding: '8px' }}>Harga Satuan</th>
                <th style={{ padding: '8px' }}>Subtotal</th>
                <th style={{ padding: '8px' }}>Catatan</th>
                <th style={{ padding: '8px', textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {draftItems.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)' }}>
                    Belum ada produk ditambahkan.
                  </td>
                </tr>
              ) : (
                draftItems.map((it, idx) => (
                  <tr key={`${it.supplier_item_id}-${idx}`} style={{ borderBottom: '1px solid var(--border-color)' }}>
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
                    <td style={{ padding: '8px' }}>{formatRupiah(it.harga_satuan)}</td>
                    <td style={{ padding: '8px', fontWeight: 600 }}>
                      {formatRupiah(it.jumlah * it.harga_satuan)}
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

        {/* Tax & extra costs + totals */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 16 }}>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Pajak (PPN)
            </label>
            <StatusSelect
              fullWidth
              options={taxOptions}
              value={pajakPersen}
              onChange={(val) => setPajakPersen(val === '12' ? '12' : '11')}
            />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
              Biaya Lain (IDR)
            </label>
            <input
              type="number"
              min={0}
              className="form-control"
              value={biayaLain}
              onChange={(e) => setBiayaLain(e.target.value)}
              style={{ borderRadius: 10 }}
            />
          </div>
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 10,
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 2,
            }}
          >
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Subtotal: {formatRupiah(draftSubtotal)}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Pajak ({pajakPersen}%): {formatRupiah(draftTaxAmount)}
            </div>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--primary)' }}>
              Grand Total: {formatRupiah(draftGrandTotal)}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setFormOpen(false);
              onClearPrSource();
            }}
            style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontWeight: 600 }}
          >
            Batal
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSavePo(false)}
            className="btn"
            style={{ padding: '10px 16px', borderRadius: 10, background: 'var(--primary-bg)', color: 'var(--primary)', fontWeight: 600 }}
          >
            Simpan Draft
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSavePo(true)}
            className="btn btn-primary"
            style={{ padding: '10px 18px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Send size={15} />
            Ajukan ke Manajer
          </button>
        </div>
      </Modal>

      {/* Modal Detail PO + 2-Stage Approval Timeline */}
      <Modal
        open={Boolean(detailPo)}
        title={detailPo ? `Detail Purchase Order — ${detailPo.nomor_po}` : ''}
        onClose={() => setDetailPo(null)}
        maxWidth={860}
      >
        {detailPo && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                gap: 10,
                padding: 14,
                borderRadius: 10,
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                fontSize: 13,
              }}
            >
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Supplier</div>
                <div style={{ fontWeight: 700 }}>{detailPo.supplier_name}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Dibuat oleh</div>
                <div style={{ fontWeight: 600 }}>{detailPo.staff_user_name}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tanggal PO</div>
                <div style={{ fontWeight: 600 }}>{formatDateShort(detailPo.tanggal_po)}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Status</div>
                <span
                  style={{
                    ...getStatusBadgeStyle(detailPo.status),
                    display: 'inline-block',
                    marginTop: 2,
                    padding: '3px 9px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 700,
                  }}
                >
                  {getPoStatusLabel(detailPo.status)}
                </span>
              </div>
              {detailPo.alamat_pengiriman && (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Alamat Pengiriman</div>
                  <div>{detailPo.alamat_pengiriman}</div>
                </div>
              )}
              {detailPo.catatan && (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Catatan</div>
                  <div>{detailPo.catatan}</div>
                </div>
              )}
            </div>

            {/* 2-Stage Approval Status */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
              {[1, 2].map((stage) => {
                const app = detailPo.approvals.find((a) => a.urutan_approval === stage);
                const stageTitle =
                  stage === 1 ? 'Approval Tahap 1 — Manajer' : 'Approval Tahap 2 — Direksi';
                const statusText = app ? app.status_approval : 'Belum diproses';
                return (
                  <div
                    key={stage}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-primary)',
                      fontSize: 12.5,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <strong>{stageTitle}</strong>
                      <span
                        style={{
                          ...getStatusBadgeStyle(app?.status_approval ?? 'Pending'),
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      >
                        {statusText}
                      </span>
                    </div>
                    {app ? (
                      <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                        Oleh: <strong style={{ color: 'var(--text-primary)' }}>{app.approver_name}</strong> ({formatDateTime(app.tanggal_approval)})
                        {app.catatan && <div>Catatan: &ldquo;{app.catatan}&rdquo;</div>}
                      </div>
                    ) : (
                      <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                        {stage === 2 && detailPo.status === 'Pending Manager'
                          ? 'Menunggu persetujuan Manajer terlebih dahulu'
                          : 'Menunggu approval'}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Items */}
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '8px' }}>Produk</th>
                    <th style={{ padding: '8px' }}>Spesifikasi</th>
                    <th style={{ padding: '8px' }}>Qty</th>
                    <th style={{ padding: '8px' }}>Harga Satuan</th>
                    <th style={{ padding: '8px' }}>Subtotal</th>
                    <th style={{ padding: '8px' }}>Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {detailPo.items.map((it) => (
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
                      <td style={{ padding: '8px' }}>{formatRupiah(it.harga_satuan)}</td>
                      <td style={{ padding: '8px', fontWeight: 600 }}>{formatRupiah(it.subtotal)}</td>
                      <td style={{ padding: '8px' }}>{it.catatan || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 20, flexWrap: 'wrap', fontSize: 13 }}>
              <span>Subtotal: <strong>{formatRupiah(detailPo.subtotal)}</strong></span>
              <span>
                Pajak
                {Number(detailPo.subtotal) > 0 && Number(detailPo.pajak) > 0
                  ? ` (${Math.round((Number(detailPo.pajak) / Number(detailPo.subtotal)) * 100)}%)`
                  : ''}
                : <strong>{formatRupiah(detailPo.pajak)}</strong>
              </span>
              <span>Biaya Lain: <strong>{formatRupiah(detailPo.biaya_lain)}</strong></span>
              <span style={{ fontSize: 15, color: 'var(--primary)' }}>
                Grand Total: <strong>{formatRupiah(detailPo.grand_total)}</strong>
              </span>
            </div>

            {detailPo.history.length > 0 && (
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Riwayat Aktivitas</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {detailPo.history.map((h) => (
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

      {/* Modal Approval PO (Manager Stage 1 / Director Stage 2) */}
      <Modal
        open={Boolean(approvalTarget)}
        title={
          approvalTarget
            ? `${isManager ? 'Approval Tahap 1 (Manajer)' : 'Approval Tahap 2 (Direksi)'} — ${approvalTarget.nomor_po}`
            : ''
        }
        onClose={() => setApprovalTarget(null)}
        maxWidth={540}
      >
        {approvalTarget && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-primary)', fontSize: 13 }}>
              <div>Supplier: <strong>{approvalTarget.supplier_name}</strong></div>
              <div>Grand Total: <strong style={{ color: 'var(--primary)' }}>{formatRupiah(approvalTarget.grand_total)}</strong></div>
              <div>Jumlah Item: <strong>{approvalTarget.items.length} item</strong></div>
            </div>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                Catatan Approval (opsional)
              </label>
              <textarea
                rows={3}
                className="form-control"
                placeholder="Catatan persetujuan atau alasan penolakan..."
                value={approvalNote}
                onChange={(e) => setApprovalNote(e.target.value)}
                style={{ borderRadius: 10 }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() => setApprovalTarget(null)}
                style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleApprovalAction('reject')}
                className="btn"
                style={{
                  padding: '10px 16px',
                  borderRadius: 10,
                  background: 'var(--danger-bg)',
                  color: 'var(--danger)',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <XCircle size={15} />
                Tolak
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleApprovalAction('approve')}
                className="btn btn-primary"
                style={{
                  padding: '10px 16px',
                  borderRadius: 10,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <CheckCircle2 size={15} />
                Setujui PO
              </button>
            </div>
          </div>
        )}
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
              Purchase Order ({filteredList.length})
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
              {isStaff
                ? 'Buat Purchase Order ke supplier dan ajukan untuk approval berjenjang (Manajer → Direksi).'
                : isManager
                ? 'Tinjau dan lakukan Approval Tahap 1 untuk Purchase Order yang diajukan Staff.'
                : 'Tinjau dan lakukan Approval Tahap 2 untuk Purchase Order yang telah disetujui Manajer.'}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <StatusSelect
              align="right"
              minWidth={230}
              options={statusFilterOptions}
              value={statusFilter}
              onChange={setStatusFilter}
            />

            {isStaff && (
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
                Buat Purchase Order
              </button>
            )}
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
              <th style={{ padding: '10px 8px' }}>Nomor PO</th>
              <th style={{ padding: '10px 8px' }}>Supplier</th>
              <th style={{ padding: '10px 8px' }}>Staff</th>
              <th style={{ padding: '10px 8px' }}>Tanggal PO</th>
              <th style={{ padding: '10px 8px' }}>Jml Item</th>
              <th style={{ padding: '10px 8px' }}>Grand Total</th>
              <th style={{ padding: '10px 8px' }}>Status</th>
              <th style={{ padding: '10px 8px', textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filteredList.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                  Belum ada data Purchase Order.
                </td>
              </tr>
            ) : (
              filteredList.map((po) => (
                <tr key={po.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '10px 8px', fontWeight: 700 }}>{po.nomor_po}</td>
                  <td style={{ padding: '10px 8px', fontWeight: 600 }}>{po.supplier_name}</td>
                  <td style={{ padding: '10px 8px' }}>{po.staff_user_name}</td>
                  <td style={{ padding: '10px 8px' }}>{formatDateShort(po.tanggal_po)}</td>
                  <td style={{ padding: '10px 8px' }}>{po.items.length} item</td>
                  <td style={{ padding: '10px 8px', fontWeight: 700 }}>{formatRupiah(po.grand_total)}</td>
                  <td style={{ padding: '10px 8px' }}>
                    <span
                      style={{
                        ...getStatusBadgeStyle(po.status),
                        padding: '3px 10px',
                        borderRadius: 999,
                        fontSize: 11.5,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {getPoStatusLabel(po.status)}
                    </span>
                  </td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setDetailPo(po)}
                      style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}
                      title="Lihat Detail"
                    >
                      <Eye size={14} />
                    </button>

                    {isStaff && po.status === 'Draft' && (
                      <>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => openEditModal(po)}
                          style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }}
                          title="Edit Draft"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => handleSubmitDraft(po)}
                          style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--success-bg)', color: 'var(--success)' }}
                          title="Ajukan ke Manajer"
                        >
                          <Send size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => handleDeleteDraft(po)}
                          style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}
                          title="Hapus Draft"
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}

                    {canCurrentUserApprove(po) && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          setApprovalTarget(po);
                          setApprovalNote('');
                        }}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 8,
                          fontSize: 12,
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        <ShieldCheck size={14} />
                        Approval
                      </button>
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
