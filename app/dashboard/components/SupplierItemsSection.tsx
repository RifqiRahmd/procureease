'use client';

import { useMemo, useState } from 'react';
import { History, Pencil, Plus, RotateCcw, Search, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import Modal from './Modal';
import SearchableSelect from './SearchableSelect';
import SupplierPriceDropdown from './SupplierPriceDropdown';
import { formatCurrency, formatDateTime } from './procurementUtils';
import type { Currency, ItemVariant, Supplier, SupplierItem, SupplierItemPriceHistory } from '../types';

interface SupplierItemsSectionProps {
  supplierItems: SupplierItem[];
  variants: ItemVariant[];
  suppliers: Supplier[];
  currencies: Currency[];
  canManage: boolean;
  onRefresh: () => Promise<void>;
  onAddToRequest?: (row: SupplierItem) => void;
  onNotify?: (message: string) => void;
}

const emptyForm = {
  variant_id: '',
  supplier_id: '',
  currency_id: '1',
  price: '0',
  keterangan: '',
};

export default function SupplierItemsSection({
  supplierItems,
  variants,
  suppliers,
  currencies,
  canManage,
  onRefresh,
  onAddToRequest,
  onNotify,
}: SupplierItemsSectionProps) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedItem, setSelectedItem] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedOfferByVariant, setSelectedOfferByVariant] = useState<Record<number, number>>({});
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyRows, setHistoryRows] = useState<SupplierItemPriceHistory[]>([]);
  const [historyTitle, setHistoryTitle] = useState('Riwayat Perubahan Harga');

  const categoryOptions = useMemo(() => {
    const unique = Array.from(new Set(supplierItems.map((r) => r.category_name))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return unique.map((name) => ({ value: name, label: name }));
  }, [supplierItems]);

  const itemOptions = useMemo(() => {
    if (!selectedCategory) return [];
    const unique = Array.from(
      new Set(
        supplierItems
          .filter((r) => r.category_name === selectedCategory)
          .map((r) => r.item_name)
      )
    ).sort((a, b) => a.localeCompare(b, 'id'));
    return unique.map((name) => ({ value: name, label: name }));
  }, [supplierItems, selectedCategory]);

  const typeOptions = useMemo(() => {
    if (!selectedCategory || !selectedItem) return [];
    const unique = Array.from(
      new Set(
        supplierItems
          .filter((r) => r.category_name === selectedCategory && r.item_name === selectedItem)
          .map((r) => r.type_name)
      )
    ).sort((a, b) => a.localeCompare(b, 'id'));
    return unique.map((name) => ({ value: name, label: name }));
  }, [supplierItems, selectedCategory, selectedItem]);

  const brandOptions = useMemo(() => {
    if (!selectedCategory || !selectedItem || !selectedType) return [];
    const unique = Array.from(
      new Set(
        supplierItems
          .filter(
            (r) =>
              r.category_name === selectedCategory &&
              r.item_name === selectedItem &&
              r.type_name === selectedType
          )
          .map((r) => r.brand_name)
      )
    ).sort((a, b) => a.localeCompare(b, 'id'));
    return unique.map((name) => ({ value: name, label: name }));
  }, [supplierItems, selectedCategory, selectedItem, selectedType]);

  const groupedFiltered = useMemo(() => {
    const groupsMap = new Map<
      number,
      { variantId: number; representative: SupplierItem; offers: SupplierItem[] }
    >();

    for (const row of supplierItems) {
      const variantId = Number(row.variant_id);
      const existing = groupsMap.get(variantId);
      if (!existing) {
        groupsMap.set(variantId, {
          variantId,
          representative: row,
          offers: [row],
        });
      } else {
        existing.offers.push(row);
        if (!canManage && Number(row.price) > Number(existing.representative.price)) {
          existing.representative = row;
        }
      }
    }

    const q = search.trim().toLowerCase();

    const groups = Array.from(groupsMap.values())
      .map((group) => {
        const sortedOffers = [...group.offers].sort(
          (a, b) =>
            Number(a.price || 0) - Number(b.price || 0) ||
            a.supplier_name.localeCompare(b.supplier_name, 'id')
        );
        return {
          variantId: group.variantId,
          offers: sortedOffers,
          representative: canManage ? sortedOffers[0] : group.representative,
        };
      })
      .filter(({ representative, offers }) => {
        if (!canManage) {
          if (selectedCategory && representative.category_name !== selectedCategory) return false;
          if (selectedItem && representative.item_name !== selectedItem) return false;
          if (selectedType && representative.type_name !== selectedType) return false;
          if (selectedBrand && representative.brand_name !== selectedBrand) return false;
        }

        if (!q) return true;
        return (
          representative.item_name.toLowerCase().includes(q) ||
          representative.category_name.toLowerCase().includes(q) ||
          representative.type_name.toLowerCase().includes(q) ||
          representative.brand_name.toLowerCase().includes(q) ||
          representative.specification.toLowerCase().includes(q) ||
          (canManage && offers.some((o) => o.supplier_name.toLowerCase().includes(q)))
        );
      })
      .sort((a, b) => {
        const rA = a.representative;
        const rB = b.representative;
        return (
          rA.category_name.localeCompare(rB.category_name, 'id') ||
          rA.item_name.localeCompare(rB.item_name, 'id') ||
          rA.type_name.localeCompare(rB.type_name, 'id') ||
          rA.brand_name.localeCompare(rB.brand_name, 'id')
        );
      });

    return groups;
  }, [
    supplierItems,
    canManage,
    selectedCategory,
    selectedItem,
    selectedType,
    selectedBrand,
    search,
  ]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingId(null);
    setForm(emptyForm);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const url = editingId ? `/api/supplier-items/${editingId}` : '/api/supplier-items';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variant_id: Number(form.variant_id),
          supplier_id: Number(form.supplier_id),
          currency_id: Number(form.currency_id || 1),
          price: Number(form.price),
          ...(editingId && form.keterangan.trim() ? { keterangan: form.keterangan.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal menyimpan penawaran produk');
        return;
      }
      const wasEditing = Boolean(editingId);
      closeModal();
      await onRefresh();
      onNotify?.(wasEditing ? 'Penawaran produk berhasil diperbarui' : 'Barang berhasil ditambahkan');
    } catch {
      setError('Terjadi kesalahan jaringan');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (row: SupplierItem) => {
    setEditingId(row.id);
    setForm({
      variant_id: String(row.variant_id),
      supplier_id: String(row.supplier_id),
      currency_id: String(row.currency_id || 1),
      price: String(row.price),
      keterangan: '',
    });
    setError('');
    setModalOpen(true);
  };

  const openHistoryModal = async (variantId?: number, label?: string) => {
    setHistoryTitle(label ? `Riwayat Harga: ${label}` : 'Riwayat Perubahan Harga Semua Barang');
    setHistoryError('');
    setHistoryRows([]);
    setHistoryLoading(true);
    setHistoryOpen(true);
    try {
      const qs = variantId ? `?variant_id=${variantId}` : '';
      const res = await fetch(`/api/price-history${qs}`);
      const json = await res.json();
      if (!res.ok) {
        setHistoryError(json.error || 'Gagal memuat riwayat harga');
        return;
      }
      setHistoryRows(json.data ?? []);
    } catch {
      setHistoryError('Terjadi kesalahan jaringan');
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Hapus penawaran produk ini?')) return;
    setError('');
    const res = await fetch(`/api/supplier-items/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Gagal menghapus penawaran produk');
      return;
    }
    await onRefresh();
  };

  const selectedCurrency =
    currencies.find((c) => Number(c.id) === Number(form.currency_id || 1)) ?? null;

  const currencyOptions =
    currencies.length > 0
      ? currencies.map((c) => ({
          value: String(c.id),
          label: `${c.currency_code} — ${c.currency_name}${c.currency_symbol ? ` (${c.currency_symbol})` : ''}`,
        }))
      : [{ value: '1', label: 'IDR — Rupiah Indonesia (Rp)' }];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Modal
        open={canManage && modalOpen}
        title={editingId ? 'Edit Penawaran Produk' : 'Tambah Penawaran Produk'}
        onClose={closeModal}
      >
        {error && (
          <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 13 }}>
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Variasi Barang *</label>
            <SearchableSelect
              required
              allowClear={false}
              placeholder="Cari barang, jenis, brand, atau spesifikasi..."
              value={form.variant_id}
              onChange={(val) => setForm({ ...form, variant_id: val })}
              options={variants.map((v) => ({
                value: String(v.id),
                label: `${v.item_name} — ${v.type_name} (${v.brand_name})${v.specification ? ` • ${v.specification}` : ''} [${v.unit_symbol || v.unit_name}]`,
              }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Supplier *</label>
            <SearchableSelect
              required
              allowClear={false}
              placeholder="Cari atau pilih supplier..."
              value={form.supplier_id}
              onChange={(val) => setForm({ ...form, supplier_id: val })}
              options={suppliers.map((s) => ({
                value: String(s.id),
                label: s.supplier_name,
              }))}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Mata Uang *</label>
              <SearchableSelect
                required
                allowClear={false}
                placeholder="Pilih mata uang..."
                value={form.currency_id}
                onChange={(val) => setForm({ ...form, currency_id: val })}
                options={currencyOptions}
              />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>
                Harga ({selectedCurrency?.currency_code || 'IDR'}) *
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                className="form-control"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                style={{ borderRadius: 10 }}
              />
            </div>
          </div>
          {editingId !== null && (
            <div className="form-group">
              <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Keterangan Perubahan</label>
              <input
                type="text"
                className="form-control"
                placeholder="Opsional, misal: Penyesuaian harga supplier kuartal ini"
                value={form.keterangan}
                onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                style={{ borderRadius: 10 }}
              />
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <button
              type="button"
              className="btn"
              onClick={closeModal}
              style={{ padding: '10px 16px', borderRadius: 10, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{ padding: '10px 18px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={16} />
              {loading ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambah Penawaran'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={canManage && historyOpen}
        title={historyTitle}
        onClose={() => setHistoryOpen(false)}
        maxWidth={860}
      >
        {historyError ? (
          <div style={{ padding: '12px 14px', borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 13 }}>
            {historyError}
          </div>
        ) : historyLoading ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            Memuat riwayat perubahan harga...
          </div>
        ) : historyRows.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            Belum ada riwayat perubahan harga tercatat.
          </div>
        ) : (
          <div style={{ overflowX: 'auto', maxHeight: 460 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                  <th style={{ padding: '8px 8px' }}>Tanggal</th>
                  <th style={{ padding: '8px 8px' }}>Barang &amp; Variasi</th>
                  <th style={{ padding: '8px 8px' }}>Supplier</th>
                  <th style={{ padding: '8px 8px', textAlign: 'right' }}>Harga Lama</th>
                  <th style={{ padding: '8px 8px', textAlign: 'right' }}>Harga Baru</th>
                  <th style={{ padding: '8px 8px' }}>Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {historyRows.map((h) => {
                  const oldCode = h.old_currency_code || h.new_currency_code || 'IDR';
                  const oldSymbol = h.old_currency_symbol || h.new_currency_symbol || 'Rp';
                  const newCode = h.new_currency_code || 'IDR';
                  const newSymbol = h.new_currency_symbol || 'Rp';
                  const sameCur = oldCode === newCode;
                  const oldVal = Number(h.harga_sebelumnya ?? 0);
                  const newVal = Number(h.harga_baru ?? 0);
                  const isUp = sameCur && newVal > oldVal;
                  const isDown = sameCur && newVal < oldVal;

                  return (
                    <tr key={h.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '8px 8px', whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                        {formatDateTime(h.tanggal_perubahan)}
                      </td>
                      <td style={{ padding: '8px 8px' }}>
                        <div style={{ fontWeight: 600 }}>{h.item_name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {h.type_name} ({h.brand_name})
                        </div>
                      </td>
                      <td style={{ padding: '8px 8px' }}>{h.supplier_name}</td>
                      <td style={{ padding: '8px 8px', textAlign: 'right', whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                        {h.harga_sebelumnya !== null ? formatCurrency(h.harga_sebelumnya, oldCode, oldSymbol) : '-'}
                      </td>
                      <td style={{ padding: '8px 8px', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700 }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            color: isUp ? 'var(--danger)' : isDown ? 'var(--success)' : 'var(--text-primary)',
                          }}
                        >
                          {formatCurrency(h.harga_baru, newCode, newSymbol)}
                          {isUp && <TrendingUp size={13} />}
                          {isDown && <TrendingDown size={13} />}
                        </span>
                      </td>
                      <td style={{ padding: '8px 8px', color: 'var(--text-secondary)' }}>
                        {h.keterangan || '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      <div className="card" style={{ padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
            Tampilan Produk ({groupedFiltered.length})
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', minWidth: 240 }}>
              <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="form-control"
                placeholder={canManage ? 'Cari barang, jenis, brand, supplier...' : 'Cari kategori, barang, jenis, brand...'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: 36, borderRadius: 10 }}
              />
            </div>
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => openHistoryModal()}
                  className="btn"
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    fontWeight: 600,
                    fontSize: 13,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <History size={15} />
                  Riwayat Harga
                </button>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="btn btn-primary"
                  style={{ padding: '10px 16px', borderRadius: 10, fontWeight: 600, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Plus size={16} />
                  Tambah Produk
                </button>
              </>
            )}
          </div>
        </div>

        {!canManage && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 10,
              marginBottom: 16,
              padding: 14,
              borderRadius: 12,
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              alignItems: 'end',
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                1. Kategori
              </label>
              <SearchableSelect
                placeholder="Pilih kategori..."
                value={selectedCategory}
                onChange={(val) => {
                  setSelectedCategory(val);
                  setSelectedItem('');
                  setSelectedType('');
                  setSelectedBrand('');
                }}
                options={categoryOptions}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                2. Nama Barang
              </label>
              <SearchableSelect
                disabled={!selectedCategory}
                placeholder={selectedCategory ? 'Pilih nama barang...' : 'Pilih kategori dulu'}
                value={selectedItem}
                onChange={(val) => {
                  setSelectedItem(val);
                  setSelectedType('');
                  setSelectedBrand('');
                }}
                options={itemOptions}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                3. Jenis
              </label>
              <SearchableSelect
                disabled={!selectedItem}
                placeholder={selectedItem ? 'Pilih jenis...' : 'Pilih barang dulu'}
                value={selectedType}
                onChange={(val) => {
                  setSelectedType(val);
                  setSelectedBrand('');
                }}
                options={typeOptions}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                4. Brand
              </label>
              <SearchableSelect
                disabled={!selectedType}
                placeholder={selectedType ? 'Pilih brand...' : 'Pilih jenis dulu'}
                value={selectedBrand}
                onChange={(val) => setSelectedBrand(val)}
                options={brandOptions}
              />
            </div>

            {selectedCategory && (
              <div>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setSelectedCategory('');
                    setSelectedItem('');
                    setSelectedType('');
                    setSelectedBrand('');
                  }}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: 10,
                    background: 'var(--bg-tertiary)',
                    color: 'var(--text-primary)',
                    fontSize: 13,
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  <RotateCcw size={14} />
                  Reset
                </button>
              </div>
            )}
          </div>
        )}

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={{ padding: '10px 8px' }}>Kategori</th>
                <th style={{ padding: '10px 8px' }}>Nama Barang</th>
                <th style={{ padding: '10px 8px' }}>Jenis</th>
                <th style={{ padding: '10px 8px' }}>Brand</th>
                <th style={{ padding: '10px 8px' }}>Spesifikasi</th>
                <th style={{ padding: '10px 8px' }}>Satuan</th>
                <th style={{ padding: '10px 8px' }}>Harga</th>
                {canManage && <th style={{ padding: '10px 8px' }}>Supplier</th>}
                {(canManage || onAddToRequest) && <th style={{ padding: '10px 8px', textAlign: 'right' }}>Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {groupedFiltered.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 9 : onAddToRequest ? 8 : 7} style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
                    Belum ada data penawaran produk.
                  </td>
                </tr>
              ) : (
                groupedFiltered.map(({ variantId, representative, offers }) => {
                  const selectedId = selectedOfferByVariant[variantId] ?? Number(offers[0].id);
                  const activeOffer =
                    offers.find((o) => Number(o.id) === selectedId) ?? representative;

                  return (
                    <tr key={variantId} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '10px 8px' }}>{representative.category_name}</td>
                      <td style={{ padding: '10px 8px', fontWeight: 600 }}>{representative.item_name}</td>
                      <td style={{ padding: '10px 8px' }}>{representative.type_name}</td>
                      <td style={{ padding: '10px 8px' }}>{representative.brand_name}</td>
                      <td style={{ padding: '10px 8px', maxWidth: 240 }}>{representative.specification || '-'}</td>
                      <td style={{ padding: '10px 8px' }}>{representative.unit_symbol || representative.unit_name}</td>
                      <td style={{ padding: '10px 8px', fontWeight: 600 }}>
                        {canManage ? (
                          <SupplierPriceDropdown
                            offers={offers}
                            selectedOfferId={Number(activeOffer.id)}
                            onSelect={(offerId) =>
                              setSelectedOfferByVariant((prev) => ({ ...prev, [variantId]: offerId }))
                            }
                          />
                        ) : (
                          formatCurrency(
                            representative.price,
                            representative.currency_code,
                            representative.currency_symbol
                          )
                        )}
                      </td>
                      {canManage && (
                        <td style={{ padding: '10px 8px' }}>{activeOffer.supplier_name}</td>
                      )}
                      {canManage ? (
                        <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="btn"
                            onClick={() =>
                              openHistoryModal(
                                variantId,
                                `${representative.item_name} — ${representative.type_name} (${representative.brand_name})`
                              )
                            }
                            style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)' }}
                            title="Riwayat perubahan harga barang ini"
                          >
                            <History size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => handleEdit(activeOffer)}
                            style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }}
                            title="Edit penawaran supplier terpilih"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => handleDelete(Number(activeOffer.id))}
                            style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}
                            title="Hapus penawaran supplier terpilih"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      ) : onAddToRequest ? (
                        <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => onAddToRequest(representative)}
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
                            title="Tambahkan ke daftar permintaan barang"
                          >
                            <Plus size={13} />
                            Minta
                          </button>
                        </td>
                      ) : null}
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
