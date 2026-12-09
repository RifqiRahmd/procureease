'use client';

import { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Database,
  Eye,
  FileText,
  Pencil,
  Plus,
  Printer,
  Send,
  ShoppingCart,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import Modal from './Modal';
import SearchableSelect from './SearchableSelect';
import StatusSelect, { type StatusOption } from './StatusSelect';
import {
  formatCurrency,
  formatDateShort,
  formatDateTime,
  getRfqStatusLabel,
  getStatusBadgeStyle,
} from './procurementUtils';
import type {
  Currency,
  ItemVariant,
  Rfq,
  RfqQuotation,
  RfqQuotationDetail,
  RfqSupplier,
  Supplier,
  SupplierItem,
} from '../types';

interface RfqSectionProps {
  role: string;
  currentUserId?: number;
  rfqs: Rfq[];
  variants: ItemVariant[];
  supplierItems: SupplierItem[];
  suppliers: Supplier[];
  currencies: Currency[];
  onRefresh: () => Promise<void>;
  onNotify?: (message: string) => void;
  onGoToPo?: () => void;
}

interface DraftRfqItem {
  registered_variant_id: number | null;
  nama_barang: string;
  kategori_barang: string;
  jenis_barang: string;
  brand: string;
  spesifikasi: string;
  jumlah: number;
  satuan: string;
  catatan: string;
}

interface QuotationLineForm {
  rfq_detail_id: number;
  label: string;
  requested_qty: number;
  satuan: string;
  included: boolean;
  harga_satuan: string;
  currency_id: string;
  jumlah_ditawarkan: string;
  spesifikasi_penawaran: string;
  catatan: string;
}

export default function RfqSection({
  role,
  currentUserId,
  rfqs,
  variants,
  supplierItems,
  suppliers,
  currencies,
  onRefresh,
  onNotify,
  onGoToPo,
}: RfqSectionProps) {
  const canCreate = role === 'user' || role === 'warehouse' || role === 'staff';
  const canManage = role === 'staff' || role === 'manager' || role === 'director';
  const isStaff = role === 'staff';

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editingRfqId, setEditingRfqId] = useState<number | null>(null);
  const [nomorRfq, setNomorRfq] = useState('');
  const [tanggalDibutuhkan, setTanggalDibutuhkan] = useState('');
  const [tujuanPengajuan, setTujuanPengajuan] = useState('');
  const [catatan, setCatatan] = useState('');
  const [draftItems, setDraftItems] = useState<DraftRfqItem[]>([]);

  const [itemInputMode, setItemInputMode] = useState<'manual' | 'catalog'>('manual');
  const [pickVariantId, setPickVariantId] = useState('');
  const [pickCatalogQty, setPickCatalogQty] = useState('1');
  const [pickCatalogNote, setPickCatalogNote] = useState('');

  const [manualName, setManualName] = useState('');
  const [manualCategory, setManualCategory] = useState('');
  const [manualType, setManualType] = useState('');
  const [manualBrand, setManualBrand] = useState('');
  const [manualSpec, setManualSpec] = useState('');
  const [manualQty, setManualQty] = useState('1');
  const [manualUnit, setManualUnit] = useState('pcs');
  const [manualNote, setManualNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Detail modal state (derived from rfqs prop so it stays fresh after onRefresh)
  const [detailRfqId, setDetailRfqId] = useState<number | null>(null);
  const [detailTab, setDetailTab] = useState<'items' | 'suppliers' | 'compare'>('items');
  const [detailError, setDetailError] = useState('');

  // Invite supplier form
  const [inviteSupplierId, setInviteSupplierId] = useState('');
  const [inviteDeadline, setInviteDeadline] = useState('');
  const [inviteNote, setInviteNote] = useState('');

  // Quotation form modal
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [editingQuotationId, setEditingQuotationId] = useState<number | null>(null);
  const [quoteRfqSupplier, setQuoteRfqSupplier] = useState<RfqSupplier | null>(null);
  const [quoteNomor, setQuoteNomor] = useState('');
  const [quoteDate, setQuoteDate] = useState('');
  const [quoteValidUntil, setQuoteValidUntil] = useState('');
  const [quoteDeliveryTime, setQuoteDeliveryTime] = useState('');
  const [quotePaymentTerms, setQuotePaymentTerms] = useState('');
  const [quoteFile, setQuoteFile] = useState('');
  const [quoteNote, setQuoteNote] = useState('');
  const [quoteLines, setQuoteLines] = useState<QuotationLineForm[]>([]);
  const [quoteError, setQuoteError] = useState('');

  // Winner selection overrides map: { [rfqId]: { [rfqDetailId]: quotationDetailId | null } }
  const [winnerOverrides, setWinnerOverrides] = useState<
    Record<number, Record<number, number | null>>
  >({});

  // Printable RFQ letter target
  const [printData, setPrintData] = useState<{ rfq: Rfq; supplier: RfqSupplier } | null>(null);

  const detailRfq = useMemo(
    () => rfqs.find((r) => Number(r.id) === detailRfqId) ?? null,
    [rfqs, detailRfqId]
  );

  // Catalog variant options (works for both staff/warehouse with variants and user with supplierItems)
  const catalogOptions = useMemo(() => {
    if (variants.length > 0) {
      return variants.map((v) => {
        const unit = v.unit_symbol || v.unit_name;
        return {
          variant_id: Number(v.id),
          item_name: v.item_name,
          category_name: v.category_name,
          type_name: v.type_name,
          brand_name: v.brand_name,
          specification: v.specification || '',
          unit_label: unit,
          label: `${v.item_name} — ${v.type_name} (${v.brand_name})${v.specification ? ` • ${v.specification}` : ''} [${unit}]`,
        };
      });
    }
    const seen = new Map<number, SupplierItem>();
    for (const si of supplierItems) {
      const vid = Number(si.variant_id);
      if (!seen.has(vid)) seen.set(vid, si);
    }
    return Array.from(seen.values()).map((si) => {
      const unit = si.unit_symbol || si.unit_name;
      return {
        variant_id: Number(si.variant_id),
        item_name: si.item_name,
        category_name: si.category_name,
        type_name: si.type_name,
        brand_name: si.brand_name,
        specification: si.specification || '',
        unit_label: unit,
        label: `${si.item_name} — ${si.type_name} (${si.brand_name})${si.specification ? ` • ${si.specification}` : ''} [${unit}]`,
      };
    });
  }, [variants, supplierItems]);

  const currencyOptions = useMemo(
    () =>
      currencies.length > 0
        ? currencies.map((c) => ({
            value: String(c.id),
            label: `${c.currency_code}${c.currency_symbol ? ` (${c.currency_symbol})` : ''}`,
          }))
        : [{ value: '1', label: 'IDR (Rp)' }],
    [currencies]
  );

  const filteredList = useMemo(() => {
    if (statusFilter === 'ALL') return rfqs;
    return rfqs.filter((r) => r.status === statusFilter);
  }, [rfqs, statusFilter]);

  const statusFilterOptions = useMemo<StatusOption[]>(() => {
    const countOf = (st: string) => rfqs.filter((r) => r.status === st).length;
    const opts: StatusOption[] = [
      { value: 'ALL', label: 'Semua Status', dotColor: 'var(--primary)', count: rfqs.length },
    ];
    if (canCreate) {
      opts.push({ value: 'Draft', label: 'Draft', dotColor: 'var(--text-muted)', count: countOf('Draft') });
    }
    opts.push(
      { value: 'Submitted', label: 'Diajukan', dotColor: 'var(--warning)', count: countOf('Submitted') },            
      { value: 'Completed', label: 'Selesai', dotColor: 'var(--success)', count: countOf('Completed') },
      { value: 'Rejected', label: 'Ditolak', dotColor: 'var(--danger)', count: countOf('Rejected') }
    );
    return opts;
  }, [rfqs, canCreate]);

  const resetFormFields = () => {
    setNomorRfq('');
    setTanggalDibutuhkan('');
    setTujuanPengajuan('');
    setCatatan('');
    setDraftItems([]);
    setPickVariantId('');
    setPickCatalogQty('1');
    setPickCatalogNote('');
    setManualName('');
    setManualCategory('');
    setManualType('');
    setManualBrand('');
    setManualSpec('');
    setManualQty('1');
    setManualUnit('pcs');
    setManualNote('');
    setError('');
  };

  const openCreateModal = () => {
    setEditingRfqId(null);
    resetFormFields();
    setItemInputMode('manual');
    setFormOpen(true);
  };

  const openEditModal = (rfq: Rfq) => {
    setEditingRfqId(rfq.id);
    setNomorRfq(rfq.nomor_rfq);
    setTanggalDibutuhkan(rfq.tanggal_dibutuhkan ? String(rfq.tanggal_dibutuhkan).slice(0, 10) : '');
    setTujuanPengajuan(rfq.tujuan_pengajuan ?? '');
    setCatatan(rfq.catatan ?? '');
    setDraftItems(
      rfq.items.map((it) => ({
        registered_variant_id: it.registered_variant_id ?? null,
        nama_barang: it.nama_barang,
        kategori_barang: it.kategori_barang ?? '',
        jenis_barang: it.jenis_barang ?? '',
        brand: it.brand ?? '',
        spesifikasi: it.spesifikasi ?? '',
        jumlah: Number(it.jumlah),
        satuan: it.satuan || 'pcs',
        catatan: it.catatan ?? '',
      }))
    );
    setError('');
    setFormOpen(true);
  };

  const handleAddManualItem = () => {
    if (!manualName.trim()) {
      setError('Nama barang wajib diisi');
      return;
    }
    const qty = Math.max(1, Number(manualQty) || 1);
    setDraftItems((prev) => [
      ...prev,
      {
        registered_variant_id: null,
        nama_barang: manualName.trim(),
        kategori_barang: manualCategory.trim(),
        jenis_barang: manualType.trim(),
        brand: manualBrand.trim(),
        spesifikasi: manualSpec.trim(),
        jumlah: qty,
        satuan: manualUnit.trim() || 'pcs',
        catatan: manualNote.trim(),
      },
    ]);
    setManualName('');
    setManualCategory('');
    setManualType('');
    setManualBrand('');
    setManualSpec('');
    setManualQty('1');
    setManualUnit('pcs');
    setManualNote('');
    setError('');
  };

  const handleAddCatalogItem = () => {
    const vid = Number(pickVariantId);
    const chosen = catalogOptions.find((c) => c.variant_id === vid);
    if (!chosen) return;
    const qty = Math.max(1, Number(pickCatalogQty) || 1);
    const note = pickCatalogNote.trim();

    setDraftItems((prev) => {
      const idx = prev.findIndex((d) => d.registered_variant_id === vid && d.catatan === note);
      if (idx !== -1) {
        return prev.map((d, i) => (i === idx ? { ...d, jumlah: d.jumlah + qty } : d));
      }
      return [
        ...prev,
        {
          registered_variant_id: vid,
          nama_barang: chosen.item_name,
          kategori_barang: chosen.category_name,
          jenis_barang: chosen.type_name,
          brand: chosen.brand_name,
          spesifikasi: chosen.specification,
          jumlah: qty,
          satuan: chosen.unit_label,
          catatan: note,
        },
      ];
    });
    setPickVariantId('');
    setPickCatalogQty('1');
    setPickCatalogNote('');
    setError('');
  };

  const handleSaveRfq = async (submit: boolean) => {
    if (draftItems.length === 0) {
      setError('Tambahkan minimal 1 item barang untuk RFQ.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const url = editingRfqId ? `/api/rfqs/${editingRfqId}` : '/api/rfqs';
      const method = editingRfqId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nomor_rfq: nomorRfq.trim() || undefined,
          tanggal_dibutuhkan: tanggalDibutuhkan || null,
          tujuan_pengajuan: tujuanPengajuan.trim() || null,
          catatan: catatan.trim() || null,
          submit,
          items: draftItems,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal menyimpan RFQ');
        return;
      }
      setFormOpen(false);
      await onRefresh();
      onNotify?.(submit ? 'RFQ berhasil diajukan' : 'Draft RFQ berhasil disimpan');
    } catch {
      setError('Terjadi kesalahan jaringan');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitDraft = async (rfq: Rfq) => {
    if (!confirm(`Ajukan RFQ ${rfq.nomor_rfq}?`)) return;
    const res = await fetch(`/api/rfqs/${rfq.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'submit' }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.error || 'Gagal mengajukan RFQ');
      return;
    }
    await onRefresh();
    onNotify?.(`RFQ ${rfq.nomor_rfq} berhasil diajukan`);
  };

  const handleDeleteDraft = async (rfq: Rfq) => {
    if (!confirm(`Hapus draft RFQ ${rfq.nomor_rfq}?`)) return;
    const res = await fetch(`/api/rfqs/${rfq.id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) {
      alert(json.error || 'Gagal menghapus RFQ');
      return;
    }
    await onRefresh();
    onNotify?.(`Draft RFQ ${rfq.nomor_rfq} dihapus`);
  };

  const handleUpdateStatus = async (rfqId: number, status: string) => {
    setDetailError('');
    setSubmitting(true);
    try {
      const res = await fetch(`/api/rfqs/${rfqId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_status', status }),
      });
      const json = await res.json();
      if (!res.ok) {
        setDetailError(json.error || 'Gagal mengubah status RFQ');
        return;
      }
      await onRefresh();
      onNotify?.(`Status RFQ diperbarui ke ${getRfqStatusLabel(status)}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleInviteSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailRfq || !inviteSupplierId) return;
    setDetailError('');
    setSubmitting(true);
    try {
      const res = await fetch(`/api/rfqs/${detailRfq.id}/suppliers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplier_id: Number(inviteSupplierId),
          batas_penawaran: inviteDeadline || null,
          catatan: inviteNote.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setDetailError(json.error || 'Gagal mengundang supplier');
        return;
      }
      setInviteSupplierId('');
      setInviteDeadline('');
      setInviteNote('');
      await onRefresh();
      onNotify?.('Supplier berhasil ditambahkan ke RFQ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveInvitedSupplier = async (rfqId: number, rfqSupplierId: number) => {
    if (!confirm('Hapus supplier ini dari undangan RFQ?')) return;
    setDetailError('');
    const res = await fetch(
      `/api/rfqs/${rfqId}/suppliers?rfq_supplier_id=${rfqSupplierId}`,
      { method: 'DELETE' }
    );
    const json = await res.json();
    if (!res.ok) {
      setDetailError(json.error || 'Gagal menghapus supplier');
      return;
    }
    await onRefresh();
    onNotify?.('Supplier dihapus dari daftar undangan');
  };

  const openQuotationModal = (rs: RfqSupplier, existing?: RfqQuotation) => {
    if (!detailRfq) return;
    setQuoteRfqSupplier(rs);
    setEditingQuotationId(existing ? existing.id : null);
    setQuoteNomor(existing?.nomor_quotation ?? '');
    setQuoteDate(
      existing?.tanggal_quotation
        ? String(existing.tanggal_quotation).slice(0, 10)
        : new Date().toISOString().slice(0, 10)
    );
    setQuoteValidUntil(existing?.berlaku_sampai ? String(existing.berlaku_sampai).slice(0, 10) : '');
    setQuoteDeliveryTime(existing?.waktu_pengiriman ?? '');
    setQuotePaymentTerms(existing?.payment_terms ?? '');
    setQuoteFile(existing?.file_quotation ?? '');
    setQuoteNote(existing?.catatan ?? '');
    setQuoteLines(
      detailRfq.items.map((det) => {
        const matched = existing?.items.find((qd) => Number(qd.rfq_detail_id) === Number(det.id));
        const unitLabel = det.satuan || 'pcs';
        return {
          rfq_detail_id: Number(det.id),
          label: `${det.nama_barang}${det.brand ? ` (${det.brand})` : ''}${det.spesifikasi ? ` • ${det.spesifikasi}` : ''}`,
          requested_qty: Number(det.jumlah),
          satuan: unitLabel,
          included: existing ? Boolean(matched) : true,
          harga_satuan: matched ? String(matched.harga_satuan) : '0',
          currency_id: matched ? String(matched.currency_id || 1) : '1',
          jumlah_ditawarkan: matched?.jumlah_ditawarkan !== null && matched?.jumlah_ditawarkan !== undefined
            ? String(matched.jumlah_ditawarkan)
            : String(det.jumlah),
          spesifikasi_penawaran: matched?.spesifikasi_penawaran ?? det.spesifikasi ?? '',
          catatan: matched?.catatan ?? '',
        };
      })
    );
    setQuoteError('');
    setQuoteModalOpen(true);
  };

  const handleSaveQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailRfq || !quoteRfqSupplier) return;
    const activeLines = quoteLines.filter((l) => l.included);
    if (activeLines.length === 0) {
      setQuoteError('Pilih minimal 1 item yang ditawarkan.');
      return;
    }

    setQuoteError('');
    setSubmitting(true);
    try {
      const method = editingQuotationId ? 'PUT' : 'POST';
      const res = await fetch(`/api/rfqs/${detailRfq.id}/quotations`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quotation_id: editingQuotationId ?? undefined,
          rfq_supplier_id: quoteRfqSupplier.id,
          nomor_quotation: quoteNomor.trim() || null,
          tanggal_quotation: quoteDate || null,
          berlaku_sampai: quoteValidUntil || null,
          waktu_pengiriman: quoteDeliveryTime.trim() || null,
          payment_terms: quotePaymentTerms.trim() || null,
          file_quotation: quoteFile.trim() || null,
          catatan: quoteNote.trim() || null,
          items: activeLines.map((l) => ({
            rfq_detail_id: l.rfq_detail_id,
            harga_satuan: Number(l.harga_satuan || 0),
            currency_id: Number(l.currency_id || 1),
            jumlah_ditawarkan: Number(l.jumlah_ditawarkan || l.requested_qty),
            spesifikasi_penawaran: l.spesifikasi_penawaran.trim() || null,
            catatan: l.catatan.trim() || null,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setQuoteError(json.error || 'Gagal menyimpan quotation');
        return;
      }
      setQuoteModalOpen(false);
      await onRefresh();
      setDetailTab('compare');
      onNotify?.(
        editingQuotationId ? 'Quotation berhasil diperbarui' : 'Quotation supplier berhasil dicatat'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const getSelectedQuotationDetailId = (rfq: Rfq, rfqDetailId: number): number | null => {
    const overrideMap = winnerOverrides[rfq.id];
    if (overrideMap && Object.prototype.hasOwnProperty.call(overrideMap, rfqDetailId)) {
      return overrideMap[rfqDetailId];
    }
    for (const sup of rfq.suppliers) {
      for (const q of sup.quotations) {
        const hit = q.items.find(
          (qd) => Number(qd.rfq_detail_id) === rfqDetailId && qd.is_selected
        );
        if (hit) return Number(hit.id);
      }
    }
    return null;
  };

  const handleSaveWinners = async () => {
    if (!detailRfq) return;
    setDetailError('');
    setSubmitting(true);
    try {
      const selections = detailRfq.items.map((det) => ({
        rfq_detail_id: Number(det.id),
        quotation_detail_id: getSelectedQuotationDetailId(detailRfq, Number(det.id)),
      }));
      const res = await fetch(`/api/rfqs/${detailRfq.id}/quotations`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'select_winners', selections }),
      });
      const json = await res.json();
      if (!res.ok) {
        setDetailError(json.error || 'Gagal menyimpan pemenang quotation');
        return;
      }
      setWinnerOverrides((prev) => {
        const next = { ...prev };
        delete next[detailRfq.id];
        return next;
      });
      await onRefresh();
      onNotify?.('Pemenang penawaran RFQ berhasil disimpan');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSyncToCatalog = async () => {
    if (!detailRfq) return;
    setDetailError('');
    setSubmitting(true);
    try {
      const res = await fetch(`/api/rfqs/${detailRfq.id}/quotations`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync_to_catalog' }),
      });
      const json = await res.json();
      if (!res.ok) {
        setDetailError(json.error || 'Gagal menyimpan ke katalog supplier');
        return;
      }
      await onRefresh();
      const { syncedCount = 0, missingVariantCount = 0 } = json.data ?? {};
      if (syncedCount === 0 && missingVariantCount > 0) {
        setDetailError(
          `Belum ada item pemenang yang ditautkan ke Variasi Barang (${missingVariantCount} item belum ditautkan). Tautkan di tab Detail & Item terlebih dahulu.`
        );
      } else {
        onNotify?.(
          `${syncedCount} harga pemenang disimpan ke Katalog Supplier${
            missingVariantCount > 0 ? ` (${missingVariantCount} item belum ditautkan)` : ''
          }`
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePoFromRfqWinners = async () => {
    if (!detailRfq) return;
    const selectedEntries: Array<{
      supplierId: number;
      currencyId: number;
      supplierItemId: number | null;
      qty: number;
      label: string;
    }> = [];

    for (const sup of detailRfq.suppliers) {
      for (const q of sup.quotations) {
        for (const qd of q.items) {
          if (qd.is_selected) {
            const det = detailRfq.items.find((d) => Number(d.id) === Number(qd.rfq_detail_id));
            selectedEntries.push({
              supplierId: Number(sup.supplier_id),
              currencyId: Number(qd.currency_id || 1),
              supplierItemId: qd.supplier_item_id ? Number(qd.supplier_item_id) : null,
              qty: Number(qd.jumlah_ditawarkan ?? det?.jumlah ?? 1),
              label: det?.nama_barang || 'Item',
            });
          }
        }
      }
    }

    if (selectedEntries.length === 0) {
      setDetailError('Pilih dan simpan pemenang penawaran terlebih dahulu.');
      return;
    }

    const readyEntries = selectedEntries.filter((e) => e.supplierItemId !== null);
    if (readyEntries.length === 0) {
      setDetailError(
        'Item pemenang belum memiliki ID Penawaran Supplier. Tautkan Variasi Barang di tab Detail & Item lalu klik "Simpan Harga ke Katalog".'
      );
      return;
    }

    if (readyEntries.length < selectedEntries.length) {
      if (
        !confirm(
          `${readyEntries.length} dari ${selectedEntries.length} item pemenang siap dibuatkan Draft PO (${selectedEntries.length - readyEntries.length} item belum tersinkron ke katalog). Lanjutkan?`
        )
      ) {
        return;
      }
    } else if (!confirm(`Buat Draft Purchase Order dari ${readyEntries.length} item pemenang RFQ ${detailRfq.nomor_rfq}?`)) {
      return;
    }

    const groupMap = new Map<
      string,
      { supplier_id: number; items: Array<{ supplier_item_id: number; jumlah: number; catatan: string }> }
    >();
    for (const entry of readyEntries) {
      const key = `${entry.supplierId}-${entry.currencyId}`;
      const g = groupMap.get(key) ?? { supplier_id: entry.supplierId, items: [] };
      g.items.push({
        supplier_item_id: entry.supplierItemId!,
        jumlah: entry.qty,
        catatan: `Dari ${detailRfq.nomor_rfq}`,
      });
      groupMap.set(key, g);
    }

    setDetailError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/purchase-orders/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tanggal_pengiriman: detailRfq.tanggal_dibutuhkan
            ? String(detailRfq.tanggal_dibutuhkan).slice(0, 10)
            : null,
          catatan: `Ref RFQ: ${detailRfq.nomor_rfq}${detailRfq.tujuan_pengajuan ? ` (${detailRfq.tujuan_pengajuan})` : ''}`,
          pajak_persen: 11,
          biaya_lain: 0,
          submit: false,
          groups: Array.from(groupMap.values()),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setDetailError(json.error || 'Gagal membuat PO dari RFQ');
        return;
      }

      await fetch(`/api/rfqs/${detailRfq.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_status',
          status: 'Completed',
          keterangan: 'PO dibuat dari pemenang RFQ',
        }),
      });

      const createdCount = Array.isArray(json.data) ? json.data.length : groupMap.size;
      setDetailRfqId(null);
      await onRefresh();
      onNotify?.(`${createdCount} Draft PO berhasil dibuat dari RFQ ${detailRfq.nomor_rfq}`);
      onGoToPo?.();
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintRfq = (rfq: Rfq, supplier: RfqSupplier) => {
    setPrintData({ rfq, supplier });
    setTimeout(() => {
      window.print();
    }, 100);
  };

  return (
    <>
      <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Modal Create / Edit RFQ */}
        <Modal
          open={canCreate && formOpen}
          title={editingRfqId ? 'Edit Draft RFQ' : 'Buat Request for Quotation (RFQ)'}
          onClose={() => setFormOpen(false)}
          maxWidth={880}
        >
          {error && (
            <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 13 }}>
              {error}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 12, marginBottom: 16 }}>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Nomor RFQ (opsional)</label>
              <input
                type="text"
                className="form-control"
                placeholder="Otomatis jika kosong"
                value={nomorRfq}
                onChange={(e) => setNomorRfq(e.target.value)}
                style={{ borderRadius: 10 }}
              />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Tanggal Dibutuhkan</label>
              <input
                type="date"
                className="form-control"
                value={tanggalDibutuhkan}
                onChange={(e) => setTanggalDibutuhkan(e.target.value)}
                style={{ borderRadius: 10 }}
              />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Tujuan Pengajuan</label>
              <input
                type="text"
                className="form-control"
                placeholder="Misal: Pengadaan alat lab baru"
                value={tujuanPengajuan}
                onChange={(e) => setTujuanPengajuan(e.target.value)}
                style={{ borderRadius: 10 }}
              />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Catatan Umum</label>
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

          {/* Add Item Box */}
          <div
            style={{
              padding: 14,
              borderRadius: 12,
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-color)',
              marginBottom: 14,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                Tambah Barang yang Diminta Penawarannya
              </div>              
            </div>

            {itemInputMode === 'manual' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, alignItems: 'end' }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Nama Barang *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Misal: Helm Safety"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    style={{ borderRadius: 10 }}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Kategori</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Misal: APD"
                    value={manualCategory}
                    onChange={(e) => setManualCategory(e.target.value)}
                    style={{ borderRadius: 10 }}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Jenis</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Misal: Proyek"
                    value={manualType}
                    onChange={(e) => setManualType(e.target.value)}
                    style={{ borderRadius: 10 }}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Brand</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Opsional..."
                    value={manualBrand}
                    onChange={(e) => setManualBrand(e.target.value)}
                    style={{ borderRadius: 10 }}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Spesifikasi</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Warna, ukuran, dll"
                    value={manualSpec}
                    onChange={(e) => setManualSpec(e.target.value)}
                    style={{ borderRadius: 10 }}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Qty *</label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    className="form-control"
                    value={manualQty}
                    onChange={(e) => setManualQty(e.target.value)}
                    style={{ borderRadius: 10 }}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Satuan</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="pcs / unit"
                    value={manualUnit}
                    onChange={(e) => setManualUnit(e.target.value)}
                    style={{ borderRadius: 10 }}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Catatan</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Opsional..."
                    value={manualNote}
                    onChange={(e) => setManualNote(e.target.value)}
                    style={{ borderRadius: 10 }}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddManualItem}
                  className="btn btn-primary"
                  style={{ padding: '10px 14px', borderRadius: 10, fontWeight: 600, fontSize: 13, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 41 }}
                >
                  <Plus size={15} />
                  Tambah
                </button>
              </div>
            ) : (
              null
            )}
          </div>

          {/* Draft Items Table */}
          <div style={{ overflowX: 'auto', marginBottom: 16 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                  <th style={{ padding: '8px' }}>Nama Barang</th>
                  <th style={{ padding: '8px' }}>Detail / Spec</th>
                  <th style={{ padding: '8px', width: 90 }}>Qty</th>
                  <th style={{ padding: '8px' }}>Satuan</th>
                  <th style={{ padding: '8px' }}>Catatan</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {draftItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)' }}>
                      Belum ada barang ditambahkan ke RFQ.
                    </td>
                  </tr>
                ) : (
                  draftItems.map((it, idx) => {
                    const metaLine = [it.kategori_barang, it.jenis_barang, it.brand].filter(Boolean).join(' • ');
                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '8px' }}>
                          <div style={{ fontWeight: 600 }}>{it.nama_barang}</div>
                          {metaLine && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{metaLine}</div>}
                        </td>
                        <td style={{ padding: '8px' }}>{it.spesifikasi || '-'}</td>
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
                        <td style={{ padding: '8px' }}>{it.satuan || 'pcs'}</td>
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
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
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
              onClick={() => handleSaveRfq(false)}
              className="btn"
              style={{ padding: '10px 16px', borderRadius: 10, background: 'var(--primary-bg)', color: 'var(--primary)', fontWeight: 600 }}
            >
              Simpan Draft
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSaveRfq(true)}
              className="btn btn-primary"
              style={{ padding: '10px 18px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Send size={15} />
              Ajukan RFQ
            </button>
          </div>
        </Modal>

        {/* Modal Detail RFQ */}
        <Modal
          open={Boolean(detailRfq)}
          title={detailRfq ? `Detail RFQ — ${detailRfq.nomor_rfq}` : ''}
          onClose={() => {
            setDetailRfqId(null);
            setDetailError('');
          }}
          maxWidth={980}
        >
          {detailRfq && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {detailError && (
                <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 13 }}>
                  {detailError}
                </div>
              )}

              {/* Header Info */}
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
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Pemohon</div>
                  <div style={{ fontWeight: 600 }}>{detailRfq.user_name}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tanggal Pengajuan</div>
                  <div style={{ fontWeight: 600 }}>{formatDateShort(detailRfq.tanggal_pengajuan)}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tanggal Dibutuhkan</div>
                  <div style={{ fontWeight: 600 }}>{formatDateShort(detailRfq.tanggal_dibutuhkan)}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Status</div>
                  <span
                    style={{
                      ...getStatusBadgeStyle(detailRfq.status),
                      display: 'inline-block',
                      marginTop: 2,
                      padding: '3px 9px',
                      borderRadius: 999,
                      fontSize: 11.5,
                      fontWeight: 700,
                    }}
                  >
                    {getRfqStatusLabel(detailRfq.status)}
                  </span>
                </div>
                {detailRfq.tujuan_pengajuan && (
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tujuan</div>
                    <div>{detailRfq.tujuan_pengajuan}</div>
                  </div>
                )}
                {detailRfq.catatan && (
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Catatan</div>
                    <div>{detailRfq.catatan}</div>
                  </div>
                )}
              </div>

              {/* Staff Status Quick Actions */}
              {isStaff && detailRfq.status !== 'Draft' && detailRfq.status !== 'Completed' && detailRfq.status !== 'Rejected' && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleUpdateStatus(detailRfq.id, 'Rejected')}
                    className="btn"
                    style={{
                      padding: '7px 12px',
                      borderRadius: 9,
                      background: 'var(--danger-bg)',
                      color: 'var(--danger)',
                      fontSize: 12.5,
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <XCircle size={14} />
                    Tolak RFQ
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleUpdateStatus(detailRfq.id, 'Completed')}
                    className="btn"
                    style={{
                      padding: '7px 12px',
                      borderRadius: 9,
                      background: 'var(--success-bg)',
                      color: 'var(--success)',
                      fontSize: 12.5,
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <CheckCircle2 size={14} />
                    Tandai Selesai
                  </button>
                </div>
              )}

              {(!canManage || detailTab === 'items') && (
                <>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                          <th style={{ padding: '8px' }}>Nama Barang</th>
                          <th style={{ padding: '8px' }}>Spesifikasi</th>
                          <th style={{ padding: '8px' }}>Qty</th>
                          <th style={{ padding: '8px' }}>Catatan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailRfq.items.map((it) => {
                          const meta = [it.kategori_barang, it.jenis_barang, it.brand].filter(Boolean).join(' • ');
                          return (
                            <tr key={it.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                              <td style={{ padding: '8px' }}>
                                <div style={{ fontWeight: 600 }}>{it.nama_barang}</div>
                                {meta && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{meta}</div>}
                              </td>
                              <td style={{ padding: '8px' }}>{it.spesifikasi || '-'}</td>
                              <td style={{ padding: '8px', fontWeight: 600 }}>
                                {it.jumlah} {it.satuan || ''}
                              </td>
                              <td style={{ padding: '8px' }}>{it.catatan || '-'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>                  
                </>
              )}              
            </div>
          )}
        </Modal>

        {/* Modal Input / Edit Quotation */}
        <Modal
          open={isStaff && quoteModalOpen && Boolean(quoteRfqSupplier)}
          title={
            quoteRfqSupplier
              ? `${editingQuotationId ? 'Edit' : 'Input'} Quotation — ${quoteRfqSupplier.supplier_name}`
              : ''
          }
          onClose={() => setQuoteModalOpen(false)}
          maxWidth={900}
        >
          <form onSubmit={handleSaveQuotation} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {quoteError && (
              <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 13 }}>
                {quoteError}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 10 }}>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>No. Quotation</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Misal: QTN-2026-001"
                  value={quoteNomor}
                  onChange={(e) => setQuoteNomor(e.target.value)}
                  style={{ borderRadius: 10 }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Tanggal Quotation</label>
                <input
                  type="date"
                  className="form-control"
                  value={quoteDate}
                  onChange={(e) => setQuoteDate(e.target.value)}
                  style={{ borderRadius: 10 }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Berlaku Sampai</label>
                <input
                  type="date"
                  className="form-control"
                  value={quoteValidUntil}
                  onChange={(e) => setQuoteValidUntil(e.target.value)}
                  style={{ borderRadius: 10 }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Waktu Pengiriman</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Misal: 3-5 hari kerja"
                  value={quoteDeliveryTime}
                  onChange={(e) => setQuoteDeliveryTime(e.target.value)}
                  style={{ borderRadius: 10 }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Syarat Pembayaran</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Misal: NET 30 / CBD"
                  value={quotePaymentTerms}
                  onChange={(e) => setQuotePaymentTerms(e.target.value)}
                  style={{ borderRadius: 10 }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Referensi File / Link</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Nama file / URL (opsional)"
                  value={quoteFile}
                  onChange={(e) => setQuoteFile(e.target.value)}
                  style={{ borderRadius: 10 }}
                />
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '8px', width: 32 }}>Pilih</th>
                    <th style={{ padding: '8px' }}>Item RFQ</th>
                    <th style={{ padding: '8px', width: 120 }}>Mata Uang</th>
                    <th style={{ padding: '8px', width: 130 }}>Harga Satuan *</th>
                    <th style={{ padding: '8px', width: 85 }}>Qty Tawar</th>
                    <th style={{ padding: '8px' }}>Spec / Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {quoteLines.map((line, idx) => (
                    <tr key={line.rfq_detail_id} style={{ borderBottom: '1px solid var(--border-color)', opacity: line.included ? 1 : 0.55 }}>
                      <td style={{ padding: '8px' }}>
                        <input
                          type="checkbox"
                          checked={line.included}
                          onChange={(e) =>
                            setQuoteLines((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, included: e.target.checked } : row))
                            )
                          }
                        />
                      </td>
                      <td style={{ padding: '8px' }}>
                        <div style={{ fontWeight: 600 }}>{line.label}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          Diminta: {line.requested_qty} {line.satuan}
                        </div>
                      </td>
                      <td style={{ padding: '8px' }}>
                        <SearchableSelect
                          disabled={!line.included}
                          allowClear={false}
                          value={line.currency_id}
                          onChange={(val) =>
                            setQuoteLines((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, currency_id: val } : row))
                            )
                          }
                          options={currencyOptions}
                        />
                      </td>
                      <td style={{ padding: '8px' }}>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          disabled={!line.included}
                          className="form-control"
                          value={line.harga_satuan}
                          onChange={(e) =>
                            setQuoteLines((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, harga_satuan: e.target.value } : row))
                            )
                          }
                          style={{ padding: '6px 8px', borderRadius: 8 }}
                        />
                      </td>
                      <td style={{ padding: '8px' }}>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          disabled={!line.included}
                          className="form-control"
                          value={line.jumlah_ditawarkan}
                          onChange={(e) =>
                            setQuoteLines((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, jumlah_ditawarkan: e.target.value } : row))
                            )
                          }
                          style={{ padding: '6px 8px', borderRadius: 8 }}
                        />
                      </td>
                      <td style={{ padding: '8px' }}>
                        <input
                          type="text"
                          disabled={!line.included}
                          className="form-control"
                          placeholder="Spec penawaran..."
                          value={line.spesifikasi_penawaran}
                          onChange={(e) =>
                            setQuoteLines((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, spesifikasi_penawaran: e.target.value } : row
                              )
                            )
                          }
                          style={{ padding: '6px 8px', borderRadius: 8 }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="form-group">
              <label className="form-label" style={{ fontSize: 11.5, fontWeight: 600 }}>Catatan Quotation</label>
              <input
                type="text"
                className="form-control"
                placeholder="Catatan tambahan..."
                value={quoteNote}
                onChange={(e) => setQuoteNote(e.target.value)}
                style={{ borderRadius: 10 }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() => setQuoteModalOpen(false)}
                style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary"
                style={{ padding: '10px 18px', borderRadius: 10, fontWeight: 600 }}
              >
                {submitting ? 'Menyimpan...' : 'Simpan Quotation'}
              </button>
            </div>
          </form>
        </Modal>

        {/* Main Card */}
        <div className="card" style={{ padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                Request for Quotation / RFQ ({filteredList.length})
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                {canManage
                  ? 'Kelola permintaan penawaran harga ke supplier, catat quotation, dan pilih penawaran terbaik.'
                  : 'Ajukan permintaan penawaran harga untuk pengadaan barang baru maupun pembandingan harga.'}
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <StatusSelect
                align="right"
                minWidth={210}
                options={statusFilterOptions}
                value={statusFilter}
                onChange={setStatusFilter}
              />
              {canCreate && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="btn btn-primary"
                  style={{ padding: '10px 16px', borderRadius: 10, fontWeight: 600, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Plus size={16} />
                  Buat RFQ
                </button>
              )}
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                  <th style={{ padding: '10px 8px' }}>Nomor RFQ</th>
                  <th style={{ padding: '10px 8px' }}>Pemohon</th>
                  <th style={{ padding: '10px 8px' }}>Tujuan</th>
                  <th style={{ padding: '10px 8px' }}>Tgl Pengajuan</th>
                  <th style={{ padding: '10px 8px' }}>Tgl Dibutuhkan</th>
                  <th style={{ padding: '10px 8px' }}>Jml Item</th>                  
                  <th style={{ padding: '10px 8px' }}>Status</th>
                  <th style={{ padding: '10px 8px', textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredList.length === 0 ? (
                  <tr>
                    <td colSpan={canManage ? 9 : 8} style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                      Belum ada data RFQ.
                    </td>
                  </tr>
                ) : (
                  filteredList.map((rfq) => {
                    const isOwner = currentUserId !== undefined && Number(rfq.user_id) === currentUserId;
                    const qCount = rfq.suppliers.reduce((s, sup) => s + sup.quotations.length, 0);

                    return (
                      <tr key={rfq.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '10px 8px', fontWeight: 700 }}>{rfq.nomor_rfq}</td>
                        <td style={{ padding: '10px 8px' }}>{rfq.user_name}</td>
                        <td style={{ padding: '10px 8px', maxWidth: 220 }}>{rfq.tujuan_pengajuan || '-'}</td>
                        <td style={{ padding: '10px 8px' }}>{formatDateShort(rfq.tanggal_pengajuan)}</td>
                        <td style={{ padding: '10px 8px' }}>{formatDateShort(rfq.tanggal_dibutuhkan)}</td>
                        <td style={{ padding: '10px 8px' }}>{rfq.items.length} item</td>
                        <td style={{ padding: '10px 8px' }}>
                          <span
                            style={{
                              ...getStatusBadgeStyle(rfq.status),
                              padding: '3px 10px',
                              borderRadius: 999,
                              fontSize: 11.5,
                              fontWeight: 700,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {getRfqStatusLabel(rfq.status)}
                          </span>
                        </td>
                        <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => {
                              setDetailRfqId(rfq.id);
                              setDetailTab('items');
                              setDetailError('');
                            }}
                            style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}
                            title="Lihat Detail"
                          >
                            <Eye size={14} />
                          </button>

                          {isOwner && rfq.status === 'Draft' && (
                            <>
                              <button
                                type="button"
                                className="btn"
                                onClick={() => openEditModal(rfq)}
                                style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }}
                                title="Edit Draft"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                className="btn"
                                onClick={() => handleSubmitDraft(rfq)}
                                style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--success-bg)', color: 'var(--success)' }}
                                title="Ajukan RFQ"
                              >
                                <Send size={14} />
                              </button>
                              <button
                                type="button"
                                className="btn"
                                onClick={() => handleDeleteDraft(rfq)}
                                style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}
                                title="Hapus Draft"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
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

      {/* Printable A4 RFQ Letter */}
      {printData && (
        <div className="print-only" style={{ background: '#fff', color: '#0f172a', padding: '24px 28px', fontFamily: 'Arial, Helvetica, sans-serif', fontSize: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 14, marginBottom: 16, borderBottom: '2px solid #0f172a' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/asset/azm_logo.png" alt="PT. Aldzama" style={{ height: 42, width: 69, objectFit: 'contain' }} />
              <div>
                <div style={{ fontSize: 16, fontWeight: 800 }}>PT. ALDZAMA</div>
                <div style={{ fontSize: 11, color: '#475569' }}>Request for Quotation (Permintaan Penawaran Harga)</div>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 15, fontWeight: 800 }}>REQUEST FOR QUOTATION</div>
              <div style={{ fontSize: 11, color: '#475569' }}>No: <strong>{printData.rfq.nomor_rfq}</strong></div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 24px', padding: 12, background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 6, marginBottom: 16, fontSize: 11.5 }}>
            <div>
              <span style={{ color: '#475569' }}>Kepada Yth: </span>
              <strong>{printData.supplier.supplier_name}</strong>
              {printData.supplier.supplier_contact_person && (
                <div>UP: {printData.supplier.supplier_contact_person}</div>
              )}
            </div>
            <div>
              <div><span style={{ color: '#475569' }}>Tanggal: </span><strong>{formatDateShort(printData.supplier.tanggal_permintaan)}</strong></div>
              <div><span style={{ color: '#475569' }}>Batas Penawaran: </span><strong>{formatDateShort(printData.supplier.batas_penawaran)}</strong></div>
            </div>
            {printData.rfq.tujuan_pengajuan && (
              <div style={{ gridColumn: '1 / -1' }}>
                <span style={{ color: '#475569' }}>Keperluan: </span>
                {printData.rfq.tujuan_pengajuan}
              </div>
            )}
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, marginBottom: 18 }}>
            <thead>
              <tr style={{ background: '#f1f5f9' }}>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 6px', width: 32 }}>No</th>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'left' }}>Nama Barang &amp; Brand</th>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'left' }}>Spesifikasi</th>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 6px', textAlign: 'center', width: 60 }}>Qty</th>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 6px', textAlign: 'center', width: 65 }}>Satuan</th>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'left' }}>Catatan</th>
              </tr>
            </thead>
            <tbody>
              {printData.rfq.items.map((it, idx) => (
                <tr key={it.id}>
                  <td style={{ border: '1px solid #cbd5e1', padding: '7px 6px', textAlign: 'center' }}>{idx + 1}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '7px 8px' }}>
                    <strong>{it.nama_barang}</strong>
                    {(it.kategori_barang || it.jenis_barang || it.brand) && (
                      <div style={{ fontSize: 10, color: '#475569' }}>
                        {[it.kategori_barang, it.jenis_barang, it.brand].filter(Boolean).join(' • ')}
                      </div>
                    )}
                  </td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '7px 8px' }}>{it.spesifikasi || '-'}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '7px 6px', textAlign: 'center', fontWeight: 700 }}>{it.jumlah}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '7px 6px', textAlign: 'center' }}>{it.satuan || 'pcs'}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '7px 8px' }}>{it.catatan || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ fontSize: 11, color: '#475569', marginTop: 12 }}>
            Mohon mengirimkan surat penawaran harga resmi dengan mencantumkan harga satuan, syarat pembayaran, dan estimasi waktu pengiriman.
          </div>
          <div style={{ marginTop: 32, display: 'flex', justifyContent: 'flex-end' }}>
            <div style={{ width: 200, textAlign: 'center', fontSize: 11 }}>
              <div style={{ color: '#475569', marginBottom: 48 }}>Hormat kami,</div>
              <div style={{ borderTop: '1px solid #0f172a', paddingTop: 4, fontWeight: 700 }}>
                Procurement PT. Aldzama
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
