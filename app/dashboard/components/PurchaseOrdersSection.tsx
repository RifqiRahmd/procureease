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
  formatCurrency,
  formatDateShort,
  formatDateTime,
  getPoStatusLabel,
  getStatusBadgeStyle,
} from './procurementUtils';
import type { PurchaseOrder, PurchaseRequest, Supplier, SupplierItem } from '../types';

interface PurchaseOrdersSectionProps {
  role: string;
  currentUserId?: number;
  purchaseOrders: PurchaseOrder[];
  purchaseRequests: PurchaseRequest[];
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
  currency_id: number;
  currency_code: string;
  currency_symbol: string | null;
  harga_satuan: number;
  jumlah: number;
  catatan: string;
}

interface PrAssignmentRow {
  pr_detail_id: number;
  variant_id: number;
  label: string;
  satuan: string;
  spesifikasi: string;
  included: boolean;
  jumlah: number;
  supplier_item_id: string;
  catatan: string;
}

export default function PurchaseOrdersSection({
  role,
  currentUserId,
  purchaseOrders,
  purchaseRequests,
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
  const [selectedPrId, setSelectedPrId] = useState('');
  const [nomorPo, setNomorPo] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [tanggalPo, setTanggalPo] = useState('');
  const [tanggalPengiriman, setTanggalPengiriman] = useState('');
  const [catatan, setCatatan] = useState('');
  const [pajakPersen, setPajakPersen] = useState<'11' | '12'>('11');
  const [biayaLain, setBiayaLain] = useState('0');
  const [draftItems, setDraftItems] = useState<DraftPoItem[]>([]);
  const [prAssignments, setPrAssignments] = useState<PrAssignmentRow[]>([]);

  const [pickSupplierItemId, setPickSupplierItemId] = useState('');
  const [pickQty, setPickQty] = useState('1');
  const [pickNote, setPickNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [detailPo, setDetailPo] = useState<PurchaseOrder | null>(null);
  const [approvalTarget, setApprovalTarget] = useState<PurchaseOrder | null>(null);
  const [approvalNote, setApprovalNote] = useState('');

  const buildPrAssignments = (pr: PurchaseRequest): PrAssignmentRow[] =>
    pr.items.map((it) => {
      const vid = Number(it.variant_id);
      const offers = supplierItems
        .filter((si) => Number(si.variant_id) === vid)
        .sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
      return {
        pr_detail_id: Number(it.id),
        variant_id: vid,
        label: `${it.item_name} — ${it.type_name} (${it.brand_name})`,
        satuan: it.satuan || '-',
        spesifikasi: it.spesifikasi || '',
        included: offers.length > 0,
        jumlah: Number(it.jumlah),
        supplier_item_id: offers.length === 1 ? String(offers[0].id) : '',
        catatan: it.catatan ?? '',
      };
    });

  // Auto-open PO form when Staff clicks "Buat PO" from a PR
  useEffect(() => {
    if (!isStaff || !prSourceForPo) return;
    const timer = window.setTimeout(() => {
      setEditingPoId(null);
      setSelectedPrId(String(prSourceForPo.id));
      setNomorPo('');
      setSupplierId('');
      setTanggalPo(new Date().toISOString().slice(0, 10));
      setTanggalPengiriman(
        prSourceForPo.tanggal_dibutuhkan
          ? String(prSourceForPo.tanggal_dibutuhkan).slice(0, 10)
          : ''
      );
      setCatatan(`Ref PR: ${prSourceForPo.nomor_pr}${prSourceForPo.tujuan_pengajuan ? ` (${prSourceForPo.tujuan_pengajuan})` : ''}`);
      setPajakPersen('11');
      setBiayaLain('0');
      setDraftItems([]);
      setPrAssignments(
        prSourceForPo.items.map((it) => {
          const vid = Number(it.variant_id);
          const offers = supplierItems
            .filter((si) => Number(si.variant_id) === vid)
            .sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
          return {
            pr_detail_id: Number(it.id),
            variant_id: vid,
            label: `${it.item_name} — ${it.type_name} (${it.brand_name})`,
            satuan: it.satuan || '-',
            spesifikasi: it.spesifikasi || '',
            included: offers.length > 0,
            jumlah: Number(it.jumlah),
            supplier_item_id: offers.length === 1 ? String(offers[0].id) : '',
            catatan: it.catatan ?? '',
          };
        })
      );
      setPickSupplierItemId('');
      setPickQty('1');
      setPickNote('');
      setError('');
      setFormOpen(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isStaff, prSourceForPo, supplierItems]);

  const availablePrs = useMemo(
    () =>
      purchaseRequests.filter(
        (pr) => pr.status === 'Submitted' || pr.status === 'Diproses'
      ),
    [purchaseRequests]
  );

  const activePr = useMemo(() => {
    if (!selectedPrId) return null;
    const pid = Number(selectedPrId);
    return (
      availablePrs.find((p) => Number(p.id) === pid) ??
      (prSourceForPo && Number(prSourceForPo.id) === pid ? prSourceForPo : null)
    );
  }, [selectedPrId, availablePrs, prSourceForPo]);

  const splitPoGroups = useMemo(() => {
    if (!activePr) return [];
    const taxRate = Number(pajakPersen) / 100;
    const extraCost = Math.max(0, Number(biayaLain) || 0);
    const groupMap = new Map<
      string,
      {
        supplierId: number;
        supplierName: string;
        currencyId: number;
        currencyCode: string;
        currencySymbol: string | null;
        items: Array<{
          supplier_item_id: number;
          label: string;
          satuan: string;
          jumlah: number;
          harga_satuan: number;
          catatan: string;
        }>;
      }
    >();

    for (const row of prAssignments) {
      if (!row.included || !row.supplier_item_id) continue;
      const offer = supplierItems.find((si) => Number(si.id) === Number(row.supplier_item_id));
      if (!offer) continue;

      const sid = Number(offer.supplier_id);
      const cid = Number(offer.currency_id || 1);
      const code = offer.currency_code || 'IDR';
      const symbol = offer.currency_symbol ?? (code === 'IDR' ? 'Rp' : null);
      const groupKey = `${sid}-${cid}`;

      const entry = groupMap.get(groupKey) ?? {
        supplierId: sid,
        supplierName: offer.supplier_name,
        currencyId: cid,
        currencyCode: code,
        currencySymbol: symbol,
        items: [],
      };
      entry.items.push({
        supplier_item_id: Number(offer.id),
        label: row.label,
        satuan: row.satuan,
        jumlah: row.jumlah,
        harga_satuan: Number(offer.price || 0),
        catatan: row.catatan,
      });
      groupMap.set(groupKey, entry);
    }

    return Array.from(groupMap.values()).map((g) => {
      const subtotal = g.items.reduce((s, it) => s + it.jumlah * it.harga_satuan, 0);
      const taxAmount = Math.round(subtotal * taxRate * 100) / 100;
      const grandTotal = subtotal + taxAmount + extraCost;
      return { ...g, subtotal, taxAmount, grandTotal };
    });
  }, [activePr, prAssignments, supplierItems, pajakPersen, biayaLain]);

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
    setSelectedPrId('');
    setNomorPo('');
    setSupplierId('');
    setTanggalPo(new Date().toISOString().slice(0, 10));
    setTanggalPengiriman('');
    setCatatan('');
    setPajakPersen('11');
    setBiayaLain('0');
    setDraftItems([]);
    setPrAssignments([]);
    setPickSupplierItemId('');
    setPickQty('1');
    setPickNote('');
    setError('');
    setFormOpen(true);
  };

  const openEditModal = (po: PurchaseOrder) => {
    onClearPrSource();
    setEditingPoId(po.id);
    setSelectedPrId('');
    setPrAssignments([]);
    setNomorPo(po.nomor_po);
    setSupplierId(String(po.supplier_id));
    setTanggalPo(po.tanggal_po ? String(po.tanggal_po).slice(0, 10) : '');
    setTanggalPengiriman(po.tanggal_pengiriman ? String(po.tanggal_pengiriman).slice(0, 10) : '');
    setCatatan(po.catatan ?? '');
    const inferredTaxRate: '11' | '12' =
      Number(po.subtotal) > 0 && (Number(po.pajak) / Number(po.subtotal)) * 100 >= 11.5
        ? '12'
        : '11';
    setPajakPersen(inferredTaxRate);
    setBiayaLain(String(po.biaya_lain ?? 0));
    const poCurrencyId = Number(po.currency_id || 1);
    const poCurrencyCode = po.currency_code || 'IDR';
    const poCurrencySymbol = po.currency_symbol ?? (poCurrencyCode === 'IDR' ? 'Rp' : null);
    setDraftItems(
      po.items.map((it) => ({
        supplier_item_id: Number(it.supplier_item_id),
        variant_id: Number(it.variant_id),
        label: `${it.item_name} — ${it.type_name} (${it.brand_name})`,
        satuan: it.satuan || '-',
        currency_id: poCurrencyId,
        currency_code: poCurrencyCode,
        currency_symbol: poCurrencySymbol,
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

  const handleSelectPr = (prIdStr: string) => {
    setSelectedPrId(prIdStr);
    if (!prIdStr) {
      if (prSourceForPo) onClearPrSource();
      setPrAssignments([]);
      setDraftItems([]);
      return;
    }

    const pid = Number(prIdStr);
    const chosenPr =
      availablePrs.find((p) => Number(p.id) === pid) ??
      (prSourceForPo && Number(prSourceForPo.id) === pid ? prSourceForPo : null);
    if (!chosenPr) return;

    if (chosenPr.tanggal_dibutuhkan) {
      setTanggalPengiriman(String(chosenPr.tanggal_dibutuhkan).slice(0, 10));
    }
    setCatatan(
      `Ref PR: ${chosenPr.nomor_pr}${chosenPr.tujuan_pengajuan ? ` (${chosenPr.tujuan_pengajuan})` : ''}`
    );
    setPrAssignments(buildPrAssignments(chosenPr));
  };

  const handleSelectSupplier = (nextSupplierId: string) => {
    setSupplierId(nextSupplierId);
    setPickSupplierItemId('');
    setDraftItems([]);
  };

  const handlePickCheapestAll = () => {
    setPrAssignments((prev) =>
      prev.map((row) => {
        const offers = supplierItems
          .filter((si) => Number(si.variant_id) === row.variant_id)
          .sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
        if (offers.length === 0) return row;
        return {
          ...row,
          included: true,
          supplier_item_id: String(offers[0].id),
        };
      })
    );
  };

  const handleAddDraftItem = () => {
    const siId = Number(pickSupplierItemId);
    const offer = supplierProducts.find((s) => Number(s.id) === siId);
    if (!offer) return;

    const offerCurrencyId = Number(offer.currency_id || 1);
    if (draftItems.length > 0 && Number(draftItems[0].currency_id) !== offerCurrencyId) {
      setError('Semua item dalam satu PO harus menggunakan mata uang yang sama.');
      return;
    }

    setError('');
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
          currency_id: offerCurrencyId,
          currency_code: offer.currency_code || 'IDR',
          currency_symbol: offer.currency_symbol ?? null,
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

  const isPrSplitMode = !editingPoId && Boolean(activePr);

  const handleSavePo = async (submit: boolean) => {
    if (isPrSplitMode && activePr) {
      const missingSupplier = prAssignments.some((row) => row.included && !row.supplier_item_id);
      if (missingSupplier) {
        setError('Pilih supplier untuk semua item PR yang dicentang, atau hapus centang item yang belum ingin dibuatkan PO.');
        return;
      }
      if (splitPoGroups.length === 0) {
        setError('Centang minimal 1 item PR dan pilih suppliernya.');
        return;
      }

      setError('');
      setSubmitting(true);
      try {
        const res = await fetch('/api/purchase-orders/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pr_id: Number(activePr.id),
            tanggal_po: tanggalPo || undefined,
            tanggal_pengiriman: tanggalPengiriman || null,
            catatan: catatan.trim() || null,
            pajak_persen: Number(pajakPersen),
            biaya_lain: Number(biayaLain) || 0,
            submit,
            groups: splitPoGroups.map((g) => ({
              supplier_id: g.supplierId,
              nomor_po: splitPoGroups.length === 1 ? nomorPo.trim() || undefined : undefined,
              items: g.items.map((it) => ({
                supplier_item_id: it.supplier_item_id,
                jumlah: it.jumlah,
                catatan: it.catatan,
              })),
            })),
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Gagal membuat Purchase Order');
          return;
        }
        const createdCount = Array.isArray(json.data) ? json.data.length : splitPoGroups.length;
        setFormOpen(false);
        onClearPrSource();
        await onRefresh();
        onNotify?.(
          submit
            ? `${createdCount} Purchase Order berhasil dibuat & diajukan ke Manajer`
            : `${createdCount} Draft Purchase Order berhasil dibuat`
        );
      } catch {
        setError('Terjadi kesalahan jaringan');
      } finally {
        setSubmitting(false);
      }
      return;
    }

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
  const draftCurrencyCode = draftItems[0]?.currency_code || 'IDR';
  const draftCurrencySymbol =
    draftItems[0]?.currency_symbol ?? (draftCurrencyCode === 'IDR' ? 'Rp' : null);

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

        {!editingPoId && (
          <div
            style={{
              marginBottom: 14,
              padding: 12,
              borderRadius: 12,
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                Referensi Purchase Request dari Warehouse (Opsional)
              </label>
              <SearchableSelect
                placeholder={
                  availablePrs.length > 0
                    ? 'Pilih PR untuk memilih supplier tiap item (auto-split PO per supplier)...'
                    : 'Belum ada PR berstatus Submitted / Diproses'
                }
                disabled={availablePrs.length === 0 && !activePr}
                value={selectedPrId}
                onChange={handleSelectPr}
                options={availablePrs.map((pr) => ({
                  value: String(pr.id),
                  label: `${pr.nomor_pr} — ${pr.warehouse_user_name} (${pr.items.length} item)${pr.tujuan_pengajuan ? ` • ${pr.tujuan_pengajuan}` : ''}`,
                }))}
              />
            </div>
            {activePr && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Pilih supplier untuk setiap item PR di bawah. Jika item berasal dari beberapa supplier berbeda, sistem otomatis memecah menjadi beberapa PO (1 PO per supplier).
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 14 }}>
          {(!isPrSplitMode || splitPoGroups.length <= 1) && (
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
          )}
          {!isPrSplitMode && (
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
          )}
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

        {isPrSplitMode && activePr ? (
          <>
            {/* Per-item supplier assignment */}
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                marginBottom: 14,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  marginBottom: 12,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                  Daftar Item {activePr.nomor_pr} — Pilih Supplier per Barang
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={handlePickCheapestAll}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 8,
                    background: 'var(--primary-bg)',
                    color: 'var(--primary)',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  Pilih Harga Termurah Semua
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {prAssignments.map((row, idx) => {
                  const offers = supplierItems
                    .filter((si) => Number(si.variant_id) === row.variant_id)
                    .sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
                  const chosenOffer = offers.find(
                    (o) => String(o.id) === row.supplier_item_id
                  );
                  const lineSubtotal = chosenOffer
                    ? row.jumlah * Number(chosenOffer.price || 0)
                    : 0;

                  return (
                    <div
                      key={row.pr_detail_id}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-color)',
                        opacity: row.included ? 1 : 0.6,
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 10,
                        alignItems: 'center',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={row.included}
                        disabled={offers.length === 0}
                        onChange={(e) =>
                          setPrAssignments((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, included: e.target.checked } : r
                            )
                          )
                        }
                        title={offers.length === 0 ? 'Belum ada penawaran supplier' : 'Sertakan item ini'}
                      />

                      <div style={{ flex: '2 1 210px', minWidth: 180 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)' }}>
                          {row.label}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {row.spesifikasi ? `${row.spesifikasi} • ` : ''}
                          Satuan: {row.satuan}
                          {row.catatan ? ` • Catatan: ${row.catatan}` : ''}
                        </div>
                      </div>

                      <div style={{ flex: '0 0 88px' }}>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          disabled={!row.included}
                          className="form-control"
                          value={row.jumlah}
                          onChange={(e) => {
                            const next = Math.max(1, Number(e.target.value) || 1);
                            setPrAssignments((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, jumlah: next } : r))
                            );
                          }}
                          style={{ padding: '7px 8px', borderRadius: 8, fontSize: 12.5 }}
                        />
                      </div>

                      <div style={{ flex: '2 1 240px' }}>
                        {offers.length === 0 ? (
                          <div style={{ fontSize: 12, color: 'var(--warning)', fontWeight: 600 }}>
                            Belum ada penawaran supplier
                          </div>
                        ) : (
                          <SearchableSelect
                            disabled={!row.included}
                            placeholder="Pilih supplier & harga..."
                            value={row.supplier_item_id}
                            onChange={(val) =>
                              setPrAssignments((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, supplier_item_id: val } : r
                                )
                              )
                            }
                            options={offers.map((o) => ({
                              value: String(o.id),
                              label: `${o.supplier_name} — ${formatCurrency(o.price, o.currency_code, o.currency_symbol)}`,
                            }))}
                          />
                        )}
                      </div>

                      <div
                        style={{
                          flex: '0 0 115px',
                          textAlign: 'right',
                          fontSize: 13,
                          fontWeight: 700,
                          color: chosenOffer ? 'var(--primary)' : 'var(--text-muted)',
                        }}
                      >
                        {chosenOffer
                          ? formatCurrency(
                              lineSubtotal,
                              chosenOffer.currency_code,
                              chosenOffer.currency_symbol
                            )
                          : '-'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tax & Biaya Lain + Split PO Preview */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 14 }}>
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
                  Biaya Lain per PO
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
            </div>

            {splitPoGroups.length > 0 && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-color)',
                  marginBottom: 16,
                }}
              >
                <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8, color: 'var(--text-primary)' }}>
                  Ringkasan Split PO Otomatis ({splitPoGroups.length} dokumen PO akan dibuat):
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10 }}>
                  {splitPoGroups.map((g, idx) => (
                    <div
                      key={`${g.supplierId}-${g.currencyId}`}
                      style={{
                        padding: 10,
                        borderRadius: 10,
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-color)',
                        fontSize: 12,
                      }}
                    >
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                        PO #{idx + 1} — {g.supplierName} ({g.currencyCode})
                      </div>
                      <div style={{ color: 'var(--text-muted)' }}>
                        {g.items.length} item • Subtotal: {formatCurrency(g.subtotal, g.currencyCode, g.currencySymbol)}
                      </div>
                      <div style={{ color: 'var(--text-muted)' }}>
                        PPN ({pajakPersen}%): {formatCurrency(g.taxAmount, g.currencyCode, g.currencySymbol)}
                      </div>
                      <div style={{ fontWeight: 700, color: 'var(--primary)', marginTop: 2 }}>
                        Grand Total: {formatCurrency(g.grandTotal, g.currencyCode, g.currencySymbol)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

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
                Simpan Draft ({splitPoGroups.length} PO)
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSavePo(true)}
                className="btn btn-primary"
                style={{ padding: '10px 18px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Send size={15} />
                Ajukan ke Manajer ({splitPoGroups.length} PO)
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Single-supplier Item Picker */}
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
                  label: `${sp.item_name} — ${sp.type_name} (${sp.brand_name}) [${sp.unit_symbol || sp.unit_name}] — ${formatCurrency(sp.price, sp.currency_code, sp.currency_symbol)}`,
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
                    <td style={{ padding: '8px' }}>
                      {formatCurrency(it.harga_satuan, it.currency_code, it.currency_symbol)}
                    </td>
                    <td style={{ padding: '8px', fontWeight: 600 }}>
                      {formatCurrency(it.jumlah * it.harga_satuan, it.currency_code, it.currency_symbol)}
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
              Biaya Lain ({draftCurrencyCode})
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
              Subtotal: {formatCurrency(draftSubtotal, draftCurrencyCode, draftCurrencySymbol)}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Pajak ({pajakPersen}%): {formatCurrency(draftTaxAmount, draftCurrencyCode, draftCurrencySymbol)}
            </div>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--primary)' }}>
              Grand Total: {formatCurrency(draftGrandTotal, draftCurrencyCode, draftCurrencySymbol)}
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
          </>
        )}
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
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Dikerjakan / Dibuat oleh</div>
                <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span>{detailPo.staff_user_name}</span>
                  {currentUserId !== undefined && Number(detailPo.staff_user_id) === currentUserId && (
                    <span
                      style={{
                        padding: '1px 7px',
                        borderRadius: 999,
                        background: 'var(--primary-bg)',
                        color: 'var(--primary)',
                        fontSize: 10.5,
                        fontWeight: 700,
                      }}
                    >
                      Anda
                    </span>
                  )}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tanggal PO</div>
                <div style={{ fontWeight: 600 }}>{formatDateShort(detailPo.tanggal_po)}</div>
              </div>
              {detailPo.pr_nomor && (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Referensi PR</div>
                  <div style={{ fontWeight: 700, color: 'var(--primary)' }}>{detailPo.pr_nomor}</div>
                </div>
              )}
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Mata Uang</div>
                <div style={{ fontWeight: 600 }}>{detailPo.currency_code || 'IDR'}</div>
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
                      <td style={{ padding: '8px' }}>
                        {formatCurrency(
                          it.harga_satuan,
                          detailPo.currency_code || 'IDR',
                          detailPo.currency_symbol ?? (detailPo.currency_code ? null : 'Rp')
                        )}
                      </td>
                      <td style={{ padding: '8px', fontWeight: 600 }}>
                        {formatCurrency(
                          it.subtotal,
                          detailPo.currency_code || 'IDR',
                          detailPo.currency_symbol ?? (detailPo.currency_code ? null : 'Rp')
                        )}
                      </td>
                      <td style={{ padding: '8px' }}>{it.catatan || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 20, flexWrap: 'wrap', fontSize: 13 }}>
              <span>
                Subtotal:{' '}
                <strong>
                  {formatCurrency(
                    detailPo.subtotal,
                    detailPo.currency_code || 'IDR',
                    detailPo.currency_symbol ?? (detailPo.currency_code ? null : 'Rp')
                  )}
                </strong>
              </span>
              <span>
                Pajak
                {Number(detailPo.subtotal) > 0 && Number(detailPo.pajak) > 0
                  ? ` (${Math.round((Number(detailPo.pajak) / Number(detailPo.subtotal)) * 100)}%)`
                  : ''}
                :{' '}
                <strong>
                  {formatCurrency(
                    detailPo.pajak,
                    detailPo.currency_code || 'IDR',
                    detailPo.currency_symbol ?? (detailPo.currency_code ? null : 'Rp')
                  )}
                </strong>
              </span>
              <span>
                Biaya Lain:{' '}
                <strong>
                  {formatCurrency(
                    detailPo.biaya_lain,
                    detailPo.currency_code || 'IDR',
                    detailPo.currency_symbol ?? (detailPo.currency_code ? null : 'Rp')
                  )}
                </strong>
              </span>
              <span style={{ fontSize: 15, color: 'var(--primary)' }}>
                Grand Total:{' '}
                <strong>
                  {formatCurrency(
                    detailPo.grand_total,
                    detailPo.currency_code || 'IDR',
                    detailPo.currency_symbol ?? (detailPo.currency_code ? null : 'Rp')
                  )}
                </strong>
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
              <div>
                Grand Total:{' '}
                <strong style={{ color: 'var(--primary)' }}>
                  {formatCurrency(
                    approvalTarget.grand_total,
                    approvalTarget.currency_code || 'IDR',
                    approvalTarget.currency_symbol ?? (approvalTarget.currency_code ? null : 'Rp')
                  )}
                </strong>
              </div>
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
              <th style={{ padding: '10px 8px' }}>Dikerjakan Oleh</th>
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
              filteredList.map((po) => {
                const isOwnPo =
                  currentUserId !== undefined && Number(po.staff_user_id) === currentUserId;
                const creatorInitial = (po.staff_user_name || 'S').charAt(0).toUpperCase();
                const stage1 = po.approvals.find((a) => Number(a.urutan_approval) === 1);
                const stage2 = po.approvals.find((a) => Number(a.urutan_approval) === 2);

                return (
                <tr key={po.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '10px 8px' }}>
                    <div style={{ fontWeight: 700 }}>{po.nomor_po}</div>
                    {po.pr_nomor && (
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Ref: {po.pr_nomor}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '10px 8px', fontWeight: 600 }}>{po.supplier_name}</td>
                  <td style={{ padding: '10px 8px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <span
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            background: 'var(--primary-bg)',
                            color: 'var(--primary)',
                            fontSize: 11,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {creatorInitial}
                        </span>
                        <span style={{ fontWeight: 600 }}>{po.staff_user_name}</span>
                        {isOwnPo && (
                          <span
                            style={{
                              padding: '1px 6px',
                              borderRadius: 999,
                              background: 'var(--primary-bg)',
                              color: 'var(--primary)',
                              fontSize: 10,
                              fontWeight: 700,
                            }}
                          >
                            Anda
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        {stage1 && (
                          <span
                            style={{
                              ...getStatusBadgeStyle(stage1.status_approval),
                              padding: '1px 7px',
                              borderRadius: 6,
                              fontSize: 10.5,
                              fontWeight: 600,
                            }}
                            title="Approval Tahap 1 (Manajer)"
                          >
                            Mgr: {stage1.approver_name}
                          </span>
                        )}
                        {stage2 && (
                          <span
                            style={{
                              ...getStatusBadgeStyle(stage2.status_approval),
                              padding: '1px 7px',
                              borderRadius: 6,
                              fontSize: 10.5,
                              fontWeight: 600,
                            }}
                            title="Approval Tahap 2 (Direksi)"
                          >
                            Dir: {stage2.approver_name}
                          </span>
                        )}
                        {po.status === 'Pending Manager' && (
                          <span
                            style={{
                              padding: '1px 7px',
                              borderRadius: 6,
                              background: 'var(--bg-tertiary)',
                              color: 'var(--text-muted)',
                              fontSize: 10.5,
                              fontWeight: 600,
                            }}
                          >
                            Giliran: Manajer
                          </span>
                        )}
                        {po.status === 'Pending Director' && (
                          <span
                            style={{
                              padding: '1px 7px',
                              borderRadius: 6,
                              background: 'var(--bg-tertiary)',
                              color: 'var(--text-muted)',
                              fontSize: 10.5,
                              fontWeight: 600,
                            }}
                          >
                            Giliran: Direksi
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '10px 8px' }}>{formatDateShort(po.tanggal_po)}</td>
                  <td style={{ padding: '10px 8px' }}>{po.items.length} item</td>
                  <td style={{ padding: '10px 8px', fontWeight: 700 }}>
                    {formatCurrency(
                      po.grand_total,
                      po.currency_code || 'IDR',
                      po.currency_symbol ?? (po.currency_code ? null : 'Rp')
                    )}
                  </td>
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
                );
              })
            )}
          </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
