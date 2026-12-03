'use client';

import { useMemo, useState } from 'react';
import { Eye, FileDown, Minus, Plus, RotateCcw, Trash2 } from 'lucide-react';
import Modal from './Modal';
import SearchableSelect from './SearchableSelect';
import type { RequestItemEntry, RequestMetadata, SupplierItem } from '../types';

interface PurchaseRequestSectionProps {
  catalogItems: SupplierItem[];
  requestItems: RequestItemEntry[];
  requestMeta: RequestMetadata;
  onChangeItems: React.Dispatch<React.SetStateAction<RequestItemEntry[]>>;
  onChangeMeta: React.Dispatch<React.SetStateAction<RequestMetadata>>;
  onNotify?: (message: string) => void;
}

const formatRupiah = (val: string | number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(val || 0));

const formatDateId = (dateStr: string) => {
  if (!dateStr) return '-';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
};

interface PrintableSheetProps {
  items: RequestItemEntry[];
  meta: RequestMetadata;
  totalQty: number;
  totalEstimate: number;
}

function PrintableRequestSheet({ items, meta, totalQty, totalEstimate }: PrintableSheetProps) {
  return (
    <div
      style={{
        background: '#ffffff',
        color: '#0f172a',
        padding: '24px 28px',
        fontFamily: 'Arial, Helvetica, sans-serif',
        fontSize: 12,
        lineHeight: 1.45,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingBottom: 14,
          marginBottom: 16,
          borderBottom: '2px solid #0f172a',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* Native img ensures immediate raster rendering during PDF print */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/asset/azm_logo.png"
            alt="PT. Aldzama"
            style={{ height: 42, width: 69, objectFit: 'contain' }}
          />
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', letterSpacing: 0.3 }}>
              PT. ALDZAMA
            </div>
            <div style={{ fontSize: 11, color: '#475569' }}>
              ProcureEase — Formulir Pengajuan Pengadaan Barang
            </div>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', letterSpacing: 0.4 }}>
            DAFTAR PERMINTAAN BARANG
          </div>
          <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
            No. Dokumen: <strong style={{ color: '#0f172a' }}>{meta.doc_number || '-'}</strong>
          </div>
        </div>
      </div>

      {/* Metadata */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '8px 24px',
          padding: '12px 14px',
          background: '#f8fafc',
          border: '1px solid #cbd5e1',
          borderRadius: 6,
          marginBottom: 16,
          fontSize: 11.5,
        }}
      >
        <div>
          <span style={{ color: '#475569' }}>Nama Pemohon: </span>
          <strong>{meta.requester_name || '-'}</strong>
        </div>
        <div>
          <span style={{ color: '#475569' }}>Tanggal Permintaan: </span>
          <strong>{formatDateId(meta.request_date)}</strong>
        </div>
        <div>
          <span style={{ color: '#475569' }}>Divisi / Departemen: </span>
          <strong>{meta.department || '-'}</strong>
        </div>
        <div>
          <span style={{ color: '#475569' }}>Tanggal Dibutuhkan: </span>
          <strong>{formatDateId(meta.needed_date)}</strong>
        </div>
        {meta.general_notes && (
          <div style={{ gridColumn: '1 / -1', marginTop: 2 }}>
            <span style={{ color: '#475569' }}>Keperluan / Catatan: </span>
            <span>{meta.general_notes}</span>
          </div>
        )}
      </div>

      {/* Table */}
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          fontSize: 11,
          marginBottom: 14,
        }}
      >
        <thead>
          <tr style={{ background: '#f1f5f9' }}>
            <th style={{ border: '1px solid #cbd5e1', padding: '7px 6px', textAlign: 'center', width: 32 }}>
              No
            </th>
            <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'left' }}>
              Nama Barang &amp; Detail
            </th>
            <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'left' }}>
              Spesifikasi
            </th>
            <th style={{ border: '1px solid #cbd5e1', padding: '7px 6px', textAlign: 'center', width: 48 }}>
              Qty
            </th>
            <th style={{ border: '1px solid #cbd5e1', padding: '7px 6px', textAlign: 'center', width: 62 }}>
              Satuan
            </th>
            {meta.show_prices && (
              <>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'right', width: 105 }}>
                  Est. Harga
                </th>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'right', width: 115 }}>
                  Subtotal
                </th>
              </>
            )}
            <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'left' }}>
              Catatan
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, idx) => {
            const details = [item.category_name, item.type_name, item.brand_name]
              .filter(Boolean)
              .join(' • ');
            const subtotal = item.qty * item.estimated_price;
            return (
              <tr key={item.uid} style={{ breakInside: 'avoid' }}>
                <td style={{ border: '1px solid #cbd5e1', padding: '7px 6px', textAlign: 'center' }}>
                  {idx + 1}
                </td>
                <td style={{ border: '1px solid #cbd5e1', padding: '7px 8px' }}>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{item.item_name}</div>
                  {details && <div style={{ fontSize: 10, color: '#475569' }}>{details}</div>}
                </td>
                <td style={{ border: '1px solid #cbd5e1', padding: '7px 8px' }}>
                  {item.specification || '-'}
                </td>
                <td style={{ border: '1px solid #cbd5e1', padding: '7px 6px', textAlign: 'center', fontWeight: 700 }}>
                  {item.qty}
                </td>
                <td style={{ border: '1px solid #cbd5e1', padding: '7px 6px', textAlign: 'center' }}>
                  {item.unit_label || '-'}
                </td>
                {meta.show_prices && (
                  <>
                    <td style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'right' }}>
                      {item.estimated_price > 0 ? formatRupiah(item.estimated_price) : '-'}
                    </td>
                    <td style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'right', fontWeight: 600 }}>
                      {item.estimated_price > 0 ? formatRupiah(subtotal) : '-'}
                    </td>
                  </>
                )}
                <td style={{ border: '1px solid #cbd5e1', padding: '7px 8px' }}>
                  {item.notes || '-'}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr style={{ background: '#f8fafc', fontWeight: 700 }}>
            <td
              colSpan={3}
              style={{ border: '1px solid #cbd5e1', padding: '8px', textAlign: 'right' }}
            >
              Total ({items.length} jenis barang)
            </td>
            <td style={{ border: '1px solid #cbd5e1', padding: '8px 6px', textAlign: 'center' }}>
              {totalQty}
            </td>
            <td style={{ border: '1px solid #cbd5e1', padding: '8px 6px' }} />
            {meta.show_prices && (
              <>
                <td style={{ border: '1px solid #cbd5e1', padding: '8px' }} />
                <td style={{ border: '1px solid #cbd5e1', padding: '8px', textAlign: 'right' }}>
                  {formatRupiah(totalEstimate)}
                </td>
              </>
            )}
            <td style={{ border: '1px solid #cbd5e1', padding: '8px' }} />
          </tr>
        </tfoot>
      </table>

      {/* Signatures */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 24,
          marginTop: 28,
          textAlign: 'center',
          fontSize: 11,
          breakInside: 'avoid',
        }}
      >
        <div>
          <div style={{ color: '#475569', marginBottom: 52 }}>Diminta oleh,</div>
          <div style={{ borderTop: '1px solid #0f172a', paddingTop: 4, fontWeight: 700 }}>
            {meta.requester_name || '( Pemohon )'}
          </div>
          {meta.department && (
            <div style={{ fontSize: 10, color: '#475569' }}>{meta.department}</div>
          )}
        </div>
        <div>
          <div style={{ color: '#475569', marginBottom: 52 }}>Diperiksa oleh,</div>
          <div style={{ borderTop: '1px solid #0f172a', paddingTop: 4, fontWeight: 700 }}>
            ( Procurement / Gudang )
          </div>
        </div>
        <div>
          <div style={{ color: '#475569', marginBottom: 52 }}>Disetujui oleh,</div>
          <div style={{ borderTop: '1px solid #0f172a', paddingTop: 4, fontWeight: 700 }}>
            ( Pimpinan / Manager )
          </div>
        </div>
      </div>
    </div>
  );
}

const emptyManualForm = {
  item_name: '',
  category_name: '',
  type_name: '',
  brand_name: '',
  specification: '',
  unit_label: 'pcs',
  estimated_price: '0',
  qty: '1',
  notes: '',
};

export default function PurchaseRequestSection({
  catalogItems,
  requestItems,
  requestMeta,
  onChangeItems,
  onChangeMeta,
  onNotify,
}: PurchaseRequestSectionProps) {
  const [inputMode, setInputMode] = useState<'catalog' | 'manual'>('catalog');
  const [filterCategory, setFilterCategory] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [catalogQty, setCatalogQty] = useState('1');
  const [catalogNotes, setCatalogNotes] = useState('');
  const [manualForm, setManualForm] = useState(emptyManualForm);
  const [previewOpen, setPreviewOpen] = useState(false);

  const categoryOptions = useMemo(() => {
    const unique = Array.from(new Set(catalogItems.map((c) => c.category_name))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return unique.map((name) => ({ value: name, label: name }));
  }, [catalogItems]);

  const filteredCatalog = useMemo(() => {
    if (!filterCategory) return catalogItems;
    return catalogItems.filter((c) => c.category_name === filterCategory);
  }, [catalogItems, filterCategory]);

  const selectedProduct = useMemo(
    () => catalogItems.find((c) => String(c.variant_id) === selectedVariantId) ?? null,
    [catalogItems, selectedVariantId]
  );

  const totalQty = useMemo(
    () => requestItems.reduce((sum, item) => sum + item.qty, 0),
    [requestItems]
  );

  const totalEstimate = useMemo(
    () => requestItems.reduce((sum, item) => sum + item.qty * item.estimated_price, 0),
    [requestItems]
  );

  const handleAddFromCatalog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;

    const qty = Math.max(1, Math.floor(Number(catalogQty) || 1));
    const trimmedNotes = catalogNotes.trim();

    onChangeItems((prev) => {
      const existingIdx = prev.findIndex(
        (row) => row.variant_id === selectedProduct.variant_id && row.notes === trimmedNotes
      );
      if (existingIdx !== -1) {
        return prev.map((row, idx) =>
          idx === existingIdx ? { ...row, qty: row.qty + qty } : row
        );
      }

      const uid = trimmedNotes
        ? `var-${selectedProduct.variant_id}-${Date.now()}`
        : `var-${selectedProduct.variant_id}`;

      const entry: RequestItemEntry = {
        uid: prev.some((r) => r.uid === uid) ? `${uid}-${Date.now()}` : uid,
        variant_id: selectedProduct.variant_id,
        category_name: selectedProduct.category_name,
        item_name: selectedProduct.item_name,
        type_name: selectedProduct.type_name,
        brand_name: selectedProduct.brand_name,
        specification: selectedProduct.specification || '',
        unit_label: selectedProduct.unit_symbol || selectedProduct.unit_name,
        estimated_price: Number(selectedProduct.price || 0),
        qty,
        notes: trimmedNotes,
      };
      return [...prev, entry];
    });

    onNotify?.(
      `${selectedProduct.item_name} (${selectedProduct.brand_name}) x${qty} berhasil ditambahkan ke daftar`
    );
    setSelectedVariantId('');
    setCatalogQty('1');
    setCatalogNotes('');
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    const name = manualForm.item_name.trim();
    if (!name) return;

    const qty = Math.max(1, Math.floor(Number(manualForm.qty) || 1));
    const price = Math.max(0, Number(manualForm.estimated_price) || 0);

    const entry: RequestItemEntry = {
      uid: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      variant_id: null,
      category_name: manualForm.category_name.trim() || 'Lainnya',
      item_name: name,
      type_name: manualForm.type_name.trim(),
      brand_name: manualForm.brand_name.trim(),
      specification: manualForm.specification.trim(),
      unit_label: manualForm.unit_label.trim() || 'pcs',
      estimated_price: price,
      qty,
      notes: manualForm.notes.trim(),
    };

    onChangeItems((prev) => [...prev, entry]);
    onNotify?.(`${name} x${qty} berhasil ditambahkan ke daftar`);
    setManualForm(emptyManualForm);
  };

  const updateItemQty = (uid: string, nextQty: number) => {
    const safeQty = Math.max(1, Math.floor(nextQty || 1));
    onChangeItems((prev) =>
      prev.map((row) => (row.uid === uid ? { ...row, qty: safeQty } : row))
    );
  };

  const updateItemNotes = (uid: string, notes: string) => {
    onChangeItems((prev) =>
      prev.map((row) => (row.uid === uid ? { ...row, notes } : row))
    );
  };

  const removeItem = (uid: string) => {
    onChangeItems((prev) => prev.filter((row) => row.uid !== uid));
  };

  const clearAllItems = () => {
    if (!confirm('Kosongkan semua barang dari daftar permintaan ini?')) return;
    onChangeItems([]);
  };

  const handleSavePdf = () => {
    if (requestItems.length === 0) return;
    const originalTitle = document.title;
    const safeDoc = (requestMeta.doc_number || 'Permintaan_Barang').replace(/[^\w.-]+/g, '_');
    document.title = `${safeDoc}_PT_Aldzama`;

    const restoreTitle = () => {
      document.title = originalTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.print();
    setTimeout(restoreTitle, 1000);
  };

  return (
    <>
      <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Preview PDF Modal */}
        <Modal
          open={previewOpen}
          title="Preview Dokumen Permintaan Barang (A4)"
          onClose={() => setPreviewOpen(false)}
          maxWidth={900}
        >
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: 10,
              overflow: 'hidden',
              marginBottom: 16,
            }}
          >
            <PrintableRequestSheet
              items={requestItems}
              meta={requestMeta}
              totalQty={totalQty}
              totalEstimate={totalEstimate}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button
              type="button"
              className="btn"
              onClick={() => setPreviewOpen(false)}
              style={{
                padding: '10px 16px',
                borderRadius: 10,
                background: 'var(--bg-tertiary)',
                color: 'var(--text-primary)',
                fontWeight: 600,
              }}
            >
              Tutup
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSavePdf}
              style={{
                padding: '10px 18px',
                borderRadius: 10,
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <FileDown size={16} />
              Save as PDF
            </button>
          </div>
        </Modal>

        {/* Card 1: Informasi Pemohon & Dokumen */}
        <div className="card" style={{ padding: 24 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 14px', color: 'var(--text-primary)' }}>
            Informasi Permintaan Barang
          </h3>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 12,
            }}
          >            
            <div className="form-group">
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                Nama Pemohon
              </label>
              <input
                type="text"
                className="form-control"
                placeholder="Nama lengkap pemohon"
                value={requestMeta.requester_name}
                onChange={(e) => onChangeMeta({ ...requestMeta, requester_name: e.target.value })}
                style={{ borderRadius: 10 }}
              />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                Divisi / Departemen
              </label>
              <input
                type="text"
                className="form-control"
                placeholder="Misal: Operasional / IT / Gudang"
                value={requestMeta.department}
                onChange={(e) => onChangeMeta({ ...requestMeta, department: e.target.value })}
                style={{ borderRadius: 10 }}
              />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                Tanggal Permintaan
              </label>
              <input
                type="date"
                className="form-control"
                value={requestMeta.request_date}
                onChange={(e) => onChangeMeta({ ...requestMeta, request_date: e.target.value })}
                style={{ borderRadius: 10 }}
              />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                Tanggal Dibutuhkan (Opsional)
              </label>
              <input
                type="date"
                className="form-control"
                value={requestMeta.needed_date}
                onChange={(e) => onChangeMeta({ ...requestMeta, needed_date: e.target.value })}
                style={{ borderRadius: 10 }}
              />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                Keperluan / Catatan Umum
              </label>
              <input
                type="text"
                className="form-control"
                placeholder="Misal: Kebutuhan stok bulanan kantor"
                value={requestMeta.general_notes}
                onChange={(e) => onChangeMeta({ ...requestMeta, general_notes: e.target.value })}
                style={{ borderRadius: 10 }}
              />
            </div>
          </div>
        </div>

        {/* Card 2: Tambah Barang ke List */}
        <div className="card" style={{ padding: 24 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              marginBottom: 14,
            }}
          >
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
              Tambah Barang ke Daftar Permintaan
            </h3>
            <div style={{ display: 'inline-flex', gap: 6, background: 'var(--bg-primary)', padding: 4, borderRadius: 10, border: '1px solid var(--border-color)' }}>
              <button
                type="button"
                className="btn"
                onClick={() => setInputMode('catalog')}
                style={{
                  padding: '7px 12px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 600,
                  background: inputMode === 'catalog' ? 'var(--primary)' : 'transparent',
                  color: inputMode === 'catalog' ? '#ffffff' : 'var(--text-muted)',
                }}
              >
                Pilih dari Master Barang
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setInputMode('manual')}
                style={{
                  padding: '7px 12px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 600,
                  background: inputMode === 'manual' ? 'var(--primary)' : 'transparent',
                  color: inputMode === 'manual' ? '#ffffff' : 'var(--text-muted)',
                }}
              >
                Input Manual
              </button>
            </div>
          </div>

          {inputMode === 'catalog' ? (
            <form onSubmit={handleAddFromCatalog} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 10,
                  alignItems: 'flex-end',
                }}
              >
                <div className="form-group" style={{ flex: '1 1 180px' }}>
                  <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                    Filter Kategori
                  </label>
                  <SearchableSelect
                    placeholder="Semua kategori..."
                    value={filterCategory}
                    onChange={(val) => {
                      setFilterCategory(val);
                      setSelectedVariantId('');
                    }}
                    options={categoryOptions}
                  />
                </div>

                <div className="form-group" style={{ flex: '2 1 280px' }}>
                  <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                    Pilih Barang *
                  </label>
                  <SearchableSelect
                    required
                    allowClear={false}
                    placeholder="Cari nama barang, jenis, brand, atau spesifikasi..."
                    value={selectedVariantId}
                    onChange={(val) => setSelectedVariantId(val)}
                    options={filteredCatalog.map((c) => ({
                      value: String(c.variant_id),
                      label: `${c.item_name} — ${c.type_name} (${c.brand_name})${c.specification ? ` • ${c.specification}` : ''} [${c.unit_symbol || c.unit_name}]`,
                    }))}
                  />
                </div>

                <div className="form-group" style={{ flex: '0 0 95px' }}>
                  <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                    Qty *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    className="form-control"
                    value={catalogQty}
                    onChange={(e) => setCatalogQty(e.target.value)}
                    style={{ borderRadius: 10 }}
                  />
                </div>

                <div className="form-group" style={{ flex: '1 1 180px' }}>
                  <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                    Catatan Item
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Opsional..."
                    value={catalogNotes}
                    onChange={(e) => setCatalogNotes(e.target.value)}
                    style={{ borderRadius: 10 }}
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{
                    padding: '10px 16px',
                    borderRadius: 10,
                    fontWeight: 600,
                    fontSize: 13,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    whiteSpace: 'nowrap',
                    height: 41,
                  }}
                >
                  <Plus size={16} />
                  Tambah
                </button>
              </div>

              {selectedProduct && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: 'var(--primary-bg)',
                    color: 'var(--text-primary)',
                    fontSize: 12.5,
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '6px 18px',
                  }}
                >
                  <span>
                    <strong>Kategori:</strong> {selectedProduct.category_name}
                  </span>
                  <span>
                    <strong>Satuan:</strong> {selectedProduct.unit_symbol || selectedProduct.unit_name}
                  </span>
                  <span>
                    <strong>Estimasi Harga:</strong> {formatRupiah(selectedProduct.price)}
                  </span>
                  {selectedProduct.specification && (
                    <span>
                      <strong>Spesifikasi:</strong> {selectedProduct.specification}
                    </span>
                  )}
                </div>
              )}
            </form>
          ) : (
            <form
              onSubmit={handleAddManual}
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                gap: 10,
                alignItems: 'end',
              }}
            >
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                  Nama Barang *
                </label>
                <input
                  type="text"
                  required
                  className="form-control"
                  placeholder="Misal: Kertas A4 80gr"
                  value={manualForm.item_name}
                  onChange={(e) => setManualForm({ ...manualForm, item_name: e.target.value })}
                  style={{ borderRadius: 10 }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                  Kategori
                </label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Misal: ATK"
                  value={manualForm.category_name}
                  onChange={(e) => setManualForm({ ...manualForm, category_name: e.target.value })}
                  style={{ borderRadius: 10 }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                  Jenis / Brand
                </label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Misal: PaperOne"
                  value={manualForm.brand_name}
                  onChange={(e) => setManualForm({ ...manualForm, brand_name: e.target.value })}
                  style={{ borderRadius: 10 }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                  Spesifikasi
                </label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Misal: 1 rim = 500 lembar"
                  value={manualForm.specification}
                  onChange={(e) => setManualForm({ ...manualForm, specification: e.target.value })}
                  style={{ borderRadius: 10 }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                  Qty *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  className="form-control"
                  value={manualForm.qty}
                  onChange={(e) => setManualForm({ ...manualForm, qty: e.target.value })}
                  style={{ borderRadius: 10 }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                  Satuan *
                </label>
                <input
                  type="text"
                  required
                  className="form-control"
                  placeholder="pcs / rim / box"
                  value={manualForm.unit_label}
                  onChange={(e) => setManualForm({ ...manualForm, unit_label: e.target.value })}
                  style={{ borderRadius: 10 }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                  Estimasi Harga (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  className="form-control"
                  value={manualForm.estimated_price}
                  onChange={(e) => setManualForm({ ...manualForm, estimated_price: e.target.value })}
                  style={{ borderRadius: 10 }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                  Catatan Item
                </label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Opsional..."
                  value={manualForm.notes}
                  onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })}
                  style={{ borderRadius: 10 }}
                />
              </div>
              <div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{
                    width: '100%',
                    padding: '10px 16px',
                    borderRadius: 10,
                    fontWeight: 600,
                    fontSize: 13,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    height: 41,
                  }}
                >
                  <Plus size={16} />
                  Tambah Manual
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Card 3: Tabel List Permintaan */}
        <div className="card" style={{ padding: 24, overflowX: 'auto' }}>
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
                Daftar Barang Diminta ({requestItems.length} item • {totalQty} qty)
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                Anda juga bisa menambahkan langsung dari tab Master Data Barang melalui tombol &ldquo;+ Minta&rdquo;.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12.5,
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  userSelect: 'none',
                }}
              >
                <input
                  type="checkbox"
                  checked={requestMeta.show_prices}
                  onChange={(e) => onChangeMeta({ ...requestMeta, show_prices: e.target.checked })}
                />
                Sertakan Harga di PDF
              </label>

              <button
                type="button"
                className="btn"
                disabled={requestItems.length === 0}
                onClick={clearAllItems}
                style={{
                  padding: '9px 13px',
                  borderRadius: 10,
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <RotateCcw size={14} />
                Kosongkan
              </button>

              <button
                type="button"
                className="btn"
                disabled={requestItems.length === 0}
                onClick={() => setPreviewOpen(true)}
                style={{
                  padding: '9px 14px',
                  borderRadius: 10,
                  background: 'var(--primary-bg)',
                  color: 'var(--primary)',
                  fontSize: 13,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Eye size={15} />
                Preview PDF
              </button>

              <button
                type="button"
                className="btn btn-primary"
                disabled={requestItems.length === 0}
                onClick={handleSavePdf}
                style={{
                  padding: '9px 16px',
                  borderRadius: 10,
                  fontSize: 13,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <FileDown size={15} />
                Save as PDF
              </button>
            </div>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={{ padding: '10px 8px', width: 40 }}>No</th>
                <th style={{ padding: '10px 8px' }}>Nama Barang</th>
                <th style={{ padding: '10px 8px' }}>Spesifikasi</th>
                <th style={{ padding: '10px 8px', width: 145 }}>Qty</th>
                <th style={{ padding: '10px 8px' }}>Satuan</th>
                <th style={{ padding: '10px 8px' }}>Est. Harga</th>
                <th style={{ padding: '10px 8px' }}>Subtotal</th>
                <th style={{ padding: '10px 8px', minWidth: 150 }}>Catatan</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {requestItems.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
                    Daftar permintaan masih kosong. Pilih barang di atas atau tambahkan dari tab Master Data Barang.
                  </td>
                </tr>
              ) : (
                requestItems.map((row, idx) => {
                  const detailLine = [row.category_name, row.type_name, row.brand_name]
                    .filter(Boolean)
                    .join(' • ');
                  const subtotal = row.qty * row.estimated_price;
                  return (
                    <tr key={row.uid} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '10px 8px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                      <td style={{ padding: '10px 8px' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{row.item_name}</div>
                        {detailLine && (
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                            {detailLine}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '10px 8px', maxWidth: 220 }}>{row.specification || '-'}</td>
                      <td style={{ padding: '10px 8px' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => updateItemQty(row.uid, row.qty - 1)}
                            disabled={row.qty <= 1}
                            style={{
                              padding: 6,
                              borderRadius: 7,
                              background: 'var(--bg-tertiary)',
                              color: 'var(--text-primary)',
                            }}
                            title="Kurangi"
                          >
                            <Minus size={13} />
                          </button>
                          <input
                            type="number"
                            min={1}
                            value={row.qty}
                            onChange={(e) => updateItemQty(row.uid, Number(e.target.value))}
                            className="form-control"
                            style={{
                              width: 58,
                              padding: '5px 6px',
                              textAlign: 'center',
                              borderRadius: 8,
                              fontSize: 13,
                              fontWeight: 600,
                            }}
                          />
                          <button
                            type="button"
                            className="btn"
                            onClick={() => updateItemQty(row.uid, row.qty + 1)}
                            style={{
                              padding: 6,
                              borderRadius: 7,
                              background: 'var(--bg-tertiary)',
                              color: 'var(--text-primary)',
                            }}
                            title="Tambah"
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                      </td>
                      <td style={{ padding: '10px 8px' }}>{row.unit_label}</td>
                      <td style={{ padding: '10px 8px' }}>
                        {row.estimated_price > 0 ? formatRupiah(row.estimated_price) : '-'}
                      </td>
                      <td style={{ padding: '10px 8px', fontWeight: 600 }}>
                        {row.estimated_price > 0 ? formatRupiah(subtotal) : '-'}
                      </td>
                      <td style={{ padding: '10px 8px' }}>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Catatan..."
                          value={row.notes}
                          onChange={(e) => updateItemNotes(row.uid, e.target.value)}
                          style={{ padding: '6px 10px', borderRadius: 8, fontSize: 12.5 }}
                        />
                      </td>
                      <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => removeItem(row.uid)}
                          style={{
                            padding: 6,
                            borderRadius: 8,
                            background: 'var(--danger-bg)',
                            color: 'var(--danger)',
                          }}
                          title="Hapus dari daftar"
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

          {requestItems.length > 0 && (
            <div
              style={{
                marginTop: 16,
                padding: '12px 16px',
                borderRadius: 10,
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
                fontSize: 13.5,
              }}
            >
              <div style={{ color: 'var(--text-muted)' }}>
                Total Jenis Barang: <strong style={{ color: 'var(--text-primary)' }}>{requestItems.length}</strong> &nbsp;|&nbsp; Total Qty:{' '}
                <strong style={{ color: 'var(--text-primary)' }}>{totalQty}</strong>
              </div>
              <div>
                Estimasi Total Biaya:{' '}
                <strong style={{ fontSize: 15, color: 'var(--primary)' }}>
                  {formatRupiah(totalEstimate)}
                </strong>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Print-only A4 layout */}
      <div className="print-only">
        <PrintableRequestSheet
          items={requestItems}
          meta={requestMeta}
          totalQty={totalQty}
          totalEstimate={totalEstimate}
        />
      </div>
    </>
  );
}
