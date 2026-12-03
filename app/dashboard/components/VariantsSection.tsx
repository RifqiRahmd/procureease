'use client';

import { useState } from 'react';
import { Boxes, FolderOpen, Pencil, Plus, Tag, Trash2, Weight } from 'lucide-react';
import Modal from './Modal';
import SearchableSelect from './SearchableSelect';
import type { Brand, Category, Item, ItemType, ItemVariant, Unit } from '../types';

interface VariantsSectionProps {
  variants: ItemVariant[];
  items: Item[];
  itemTypes: ItemType[];
  brands: Brand[];
  units: Unit[];
  categories: Category[];
  onRefresh: () => Promise<void>;
  onNotify?: (message: string) => void;
}

const emptyVariantForm = { item_id: '', type_id: '', brand_id: '', unit_id: '', specification: '' };
const emptyCatForm = { category_name: '', description: '' };
const emptyItemForm = { category_id: '', item_name: '', description: '' };
const emptyTypeForm = { item_id: '', type_name: '' };

export default function VariantsSection({
  variants, items, itemTypes, brands, units, categories, onRefresh, onNotify,
}: VariantsSectionProps) {

  /* ── Variasi state ── */
  const [form, setForm] = useState(emptyVariantForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  /* ── Kategori modal state ── */
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState(emptyCatForm);
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [catError, setCatError] = useState('');
  const [catLoading, setCatLoading] = useState(false);

  /* ── Brand modal state ── */
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [brandName, setBrandName] = useState('');
  const [editingBrandId, setEditingBrandId] = useState<number | null>(null);
  const [brandError, setBrandError] = useState('');
  const [brandLoading, setBrandLoading] = useState(false);

  /* ── Satuan modal state ── */
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [unitForm, setUnitForm] = useState({ unit_name: '', unit_symbol: '' });
  const [editingUnitId, setEditingUnitId] = useState<number | null>(null);
  const [unitError, setUnitError] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);

  /* ── Barang & Jenis modal state ── */
  const [barangModalOpen, setBarangModalOpen] = useState(false);
  const [itemForm, setItemForm] = useState(emptyItemForm);
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [typeForm, setTypeForm] = useState(emptyTypeForm);
  const [editingTypeId, setEditingTypeId] = useState<number | null>(null);
  const [barangError, setBarangError] = useState('');
  const [barangLoading, setBarangLoading] = useState(false);

  const availableTypes = itemTypes.filter(
    (t) => form.item_id && String(t.item_id) === form.item_id
  );
  const availableTypesForForm = itemTypes.filter(
    (t) => typeForm.item_id && String(t.item_id) === typeForm.item_id
  );

  /* ══════════════════════════════════════
     VARIASI HANDLERS
  ══════════════════════════════════════ */
  const openCreate = () => { setEditingId(null); setForm(emptyVariantForm); setError(''); setModalOpen(true); };
  const closeModal = () => { setModalOpen(false); setEditingId(null); setForm(emptyVariantForm); setError(''); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      const url = editingId ? `/api/item-variants/${editingId}` : '/api/item-variants';
      const res = await fetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_id: Number(form.item_id), type_id: Number(form.type_id),
          brand_id: Number(form.brand_id), unit_id: Number(form.unit_id),
          specification: form.specification,
        }),
      });
      const json = await res.json();
      if (!res.ok) { setError(json.error || 'Gagal menyimpan variasi barang'); return; }
      const wasEditing = Boolean(editingId);
      closeModal(); await onRefresh();
      onNotify?.(wasEditing ? 'Variasi barang berhasil diperbarui' : 'Variasi barang berhasil ditambahkan');
    } catch { setError('Terjadi kesalahan jaringan'); } finally { setLoading(false); }
  };

  const handleEdit = (v: ItemVariant) => {
    setEditingId(v.id);
    setForm({ item_id: String(v.item_id), type_id: String(v.type_id), brand_id: String(v.brand_id), unit_id: String(v.unit_id), specification: v.specification ?? '' });
    setError(''); setModalOpen(true);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Hapus variasi barang ini?')) return;
    setError('');
    const res = await fetch(`/api/item-variants/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) { setError(json.error || 'Gagal menghapus variasi barang'); return; }
    await onRefresh();
  };

  /* ══════════════════════════════════════
     KATEGORI HANDLERS
  ══════════════════════════════════════ */
  const openCatModal = () => { setEditingCatId(null); setCatForm(emptyCatForm); setCatError(''); setCatModalOpen(true); };
  const closeCatModal = () => { setCatModalOpen(false); setEditingCatId(null); setCatForm(emptyCatForm); setCatError(''); };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault(); setCatError(''); setCatLoading(true);
    try {
      const url = editingCatId ? `/api/categories/${editingCatId}` : '/api/categories';
      const res = await fetch(url, { method: editingCatId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(catForm) });
      const json = await res.json();
      if (!res.ok) { setCatError(json.error || 'Gagal menyimpan kategori'); return; }
      setCatForm(emptyCatForm); setEditingCatId(null); await onRefresh();
    } finally { setCatLoading(false); }
  };

  const handleDeleteCategory = async (id: number) => {
    if (!confirm('Hapus kategori ini?')) return; setCatError('');
    const res = await fetch(`/api/categories/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) { setCatError(json.error || 'Gagal menghapus kategori'); return; }
    await onRefresh();
  };

  /* ══════════════════════════════════════
     BRAND HANDLERS
  ══════════════════════════════════════ */
  const openBrandModal = () => { setEditingBrandId(null); setBrandName(''); setBrandError(''); setBrandModalOpen(true); };
  const closeBrandModal = () => { setBrandModalOpen(false); setEditingBrandId(null); setBrandName(''); setBrandError(''); };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault(); setBrandError(''); setBrandLoading(true);
    try {
      const url = editingBrandId ? `/api/brands/${editingBrandId}` : '/api/brands';
      const res = await fetch(url, { method: editingBrandId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ brand_name: brandName }) });
      const json = await res.json();
      if (!res.ok) { setBrandError(json.error || 'Gagal menyimpan brand'); return; }
      setBrandName(''); setEditingBrandId(null); await onRefresh();
    } finally { setBrandLoading(false); }
  };

  const handleDeleteBrand = async (id: number) => {
    if (!confirm('Hapus brand ini?')) return; setBrandError('');
    const res = await fetch(`/api/brands/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) { setBrandError(json.error || 'Gagal menghapus brand'); return; }
    await onRefresh();
  };

  /* ══════════════════════════════════════
     SATUAN HANDLERS
  ══════════════════════════════════════ */
  const openUnitModal = () => { setEditingUnitId(null); setUnitForm({ unit_name: '', unit_symbol: '' }); setUnitError(''); setUnitModalOpen(true); };
  const closeUnitModal = () => { setUnitModalOpen(false); setEditingUnitId(null); setUnitForm({ unit_name: '', unit_symbol: '' }); setUnitError(''); };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault(); setUnitError(''); setUnitLoading(true);
    try {
      const url = editingUnitId ? `/api/units/${editingUnitId}` : '/api/units';
      const res = await fetch(url, { method: editingUnitId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(unitForm) });
      const json = await res.json();
      if (!res.ok) { setUnitError(json.error || 'Gagal menyimpan satuan'); return; }
      setUnitForm({ unit_name: '', unit_symbol: '' }); setEditingUnitId(null); await onRefresh();
    } finally { setUnitLoading(false); }
  };

  const handleDeleteUnit = async (id: number) => {
    if (!confirm('Hapus satuan ini?')) return; setUnitError('');
    const res = await fetch(`/api/units/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) { setUnitError(json.error || 'Gagal menghapus satuan'); return; }
    await onRefresh();
  };

  /* ══════════════════════════════════════
     BARANG & JENIS HANDLERS
  ══════════════════════════════════════ */
  const openBarangModal = () => { setEditingItemId(null); setEditingTypeId(null); setItemForm(emptyItemForm); setTypeForm(emptyTypeForm); setBarangError(''); setBarangModalOpen(true); };
  const closeBarangModal = () => { setBarangModalOpen(false); setEditingItemId(null); setEditingTypeId(null); setItemForm(emptyItemForm); setTypeForm(emptyTypeForm); setBarangError(''); };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault(); setBarangError(''); setBarangLoading(true);
    try {
      const url = editingItemId ? `/api/items/${editingItemId}` : '/api/items';
      const res = await fetch(url, {
        method: editingItemId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category_id: Number(itemForm.category_id), item_name: itemForm.item_name, description: itemForm.description }),
      });
      const json = await res.json();
      if (!res.ok) { setBarangError(json.error || 'Gagal menyimpan barang'); return; }
      const wasEditing = Boolean(editingItemId);
      setItemForm(emptyItemForm); setEditingItemId(null); await onRefresh();
      onNotify?.(wasEditing ? 'Barang berhasil diperbarui' : 'Barang berhasil ditambahkan');
    } finally { setBarangLoading(false); }
  };

  const handleDeleteItem = async (id: number) => {
    if (!confirm('Hapus barang ini?')) return; setBarangError('');
    const res = await fetch(`/api/items/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) { setBarangError(json.error || 'Gagal menghapus barang'); return; }
    await onRefresh();
  };

  const handleSaveType = async (e: React.FormEvent) => {
    e.preventDefault(); setBarangError(''); setBarangLoading(true);
    try {
      const url = editingTypeId ? `/api/item-types/${editingTypeId}` : '/api/item-types';
      const res = await fetch(url, {
        method: editingTypeId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: Number(typeForm.item_id), type_name: typeForm.type_name }),
      });
      const json = await res.json();
      if (!res.ok) { setBarangError(json.error || 'Gagal menyimpan jenis barang'); return; }
      setTypeForm(emptyTypeForm); setEditingTypeId(null); await onRefresh();
    } finally { setBarangLoading(false); }
  };

  const handleDeleteType = async (id: number) => {
    if (!confirm('Hapus jenis barang ini?')) return; setBarangError('');
    const res = await fetch(`/api/item-types/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) { setBarangError(json.error || 'Gagal menghapus jenis barang'); return; }
    await onRefresh();
  };

  /* ══════════════════════════════════════
     SHARED HELPERS
  ══════════════════════════════════════ */
  const btnSecondary: React.CSSProperties = { padding: '10px 14px', borderRadius: 10, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' };
  const errorBox = (msg: string) => (
    <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 13 }}>{msg}</div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── Modal: Tambah/Edit Variasi ── */}
      <Modal open={modalOpen} title={editingId ? 'Edit Variasi Barang' : 'Tambah Variasi Barang'} onClose={closeModal}>
        {error && errorBox(error)}
        <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Nama Barang *</label>
            <SearchableSelect required allowClear={false} placeholder="Cari atau pilih barang..." value={form.item_id}
              onChange={(val) => setForm({ ...form, item_id: val, type_id: '' })}
              options={items.map((i) => ({ value: String(i.id), label: `${i.item_name} (${i.category_name})` }))} />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Jenis Barang *</label>
            <SearchableSelect required allowClear={false}
              placeholder={form.item_id ? 'Cari atau pilih jenis...' : 'Pilih barang terlebih dahulu'}
              value={form.type_id} onChange={(val) => setForm({ ...form, type_id: val })}
              options={availableTypes.map((t) => ({ value: String(t.id), label: t.type_name }))} />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Brand *</label>
            <SearchableSelect required allowClear={false} placeholder="Cari atau pilih brand..." value={form.brand_id}
              onChange={(val) => setForm({ ...form, brand_id: val })}
              options={brands.map((b) => ({ value: String(b.id), label: b.brand_name }))} />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Satuan *</label>
            <SearchableSelect required allowClear={false} placeholder="Cari atau pilih satuan..." value={form.unit_id}
              onChange={(val) => setForm({ ...form, unit_id: val })}
              options={units.map((u) => ({ value: String(u.id), label: u.unit_symbol ? `${u.unit_name} (${u.unit_symbol})` : u.unit_name }))} />
          </div>
          <div className="form-group" style={{ gridColumn: '1 / -1' }}>
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Spesifikasi</label>
            <textarea rows={2} className="form-control" value={form.specification}
              onChange={(e) => setForm({ ...form, specification: e.target.value })} style={{ borderRadius: 10 }} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <button type="button" className="btn" onClick={closeModal} style={btnSecondary}>Batal</button>
            <button type="submit" disabled={loading} className="btn btn-primary" style={{ padding: '10px 18px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Plus size={16} />{loading ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambah Variasi'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Modal: Kelola Kategori ── */}
      <Modal open={catModalOpen} title={`Kelola Kategori (${categories.length})`} onClose={closeCatModal}>
        {catError && errorBox(catError)}
        <form onSubmit={handleSaveCategory} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <input className="form-control" required placeholder="Nama kategori..." value={catForm.category_name}
            onChange={(e) => setCatForm({ ...catForm, category_name: e.target.value })} style={{ flex: 1, minWidth: 150, borderRadius: 10 }} />
          <input className="form-control" placeholder="Deskripsi (opsional)" value={catForm.description}
            onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} style={{ flex: 1, minWidth: 150, borderRadius: 10 }} />
          <button type="submit" disabled={catLoading} className="btn btn-primary" style={{ padding: '10px 14px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={14} />{editingCatId ? 'Simpan' : 'Tambah'}
          </button>
          {editingCatId && <button type="button" className="btn" onClick={() => { setEditingCatId(null); setCatForm(emptyCatForm); }} style={btnSecondary}>Batal</button>}
        </form>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead><tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
            <th style={{ padding: '8px' }}>Nama Kategori</th><th style={{ padding: '8px' }}>Deskripsi</th><th style={{ padding: '8px', textAlign: 'right' }}>Aksi</th>
          </tr></thead>
          <tbody>
            {categories.length === 0
              ? <tr><td colSpan={3} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada kategori.</td></tr>
              : categories.map((c) => (
                <tr key={c.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '8px', fontWeight: 600 }}>{c.category_name}</td>
                  <td style={{ padding: '8px' }}>{c.description || '-'}</td>
                  <td style={{ padding: '8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button type="button" className="btn" onClick={() => { setEditingCatId(c.id); setCatForm({ category_name: c.category_name, description: c.description ?? '' }); }} style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }}><Pencil size={14} /></button>
                    <button type="button" className="btn" onClick={() => handleDeleteCategory(c.id)} style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </Modal>

      {/* ── Modal: Kelola Brand ── */}
      <Modal open={brandModalOpen} title={`Kelola Brand (${brands.length})`} onClose={closeBrandModal}>
        {brandError && errorBox(brandError)}
        <form onSubmit={handleSaveBrand} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <input className="form-control" required placeholder="Nama brand..." value={brandName}
            onChange={(e) => setBrandName(e.target.value)} style={{ flex: 1, minWidth: 200, borderRadius: 10 }} />
          <button type="submit" disabled={brandLoading} className="btn btn-primary" style={{ padding: '10px 14px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={14} />{editingBrandId ? 'Simpan' : 'Tambah'}
          </button>
          {editingBrandId && <button type="button" className="btn" onClick={() => { setEditingBrandId(null); setBrandName(''); }} style={btnSecondary}>Batal</button>}
        </form>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead><tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
            <th style={{ padding: '8px' }}>Nama Brand</th><th style={{ padding: '8px', textAlign: 'right' }}>Aksi</th>
          </tr></thead>
          <tbody>
            {brands.length === 0
              ? <tr><td colSpan={2} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada brand.</td></tr>
              : brands.map((b) => (
                <tr key={b.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '8px', fontWeight: 600 }}>{b.brand_name}</td>
                  <td style={{ padding: '8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button type="button" className="btn" onClick={() => { setEditingBrandId(b.id); setBrandName(b.brand_name); }} style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }}><Pencil size={14} /></button>
                    <button type="button" className="btn" onClick={() => handleDeleteBrand(b.id)} style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </Modal>

      {/* ── Modal: Kelola Satuan ── */}
      <Modal open={unitModalOpen} title={`Kelola Satuan (${units.length})`} onClose={closeUnitModal}>
        {unitError && errorBox(unitError)}
        <form onSubmit={handleSaveUnit} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <input className="form-control" required placeholder="Nama satuan (misal: Pieces)" value={unitForm.unit_name}
            onChange={(e) => setUnitForm({ ...unitForm, unit_name: e.target.value })} style={{ flex: 1, minWidth: 160, borderRadius: 10 }} />
          <input className="form-control" placeholder="Simbol (misal: pcs)" value={unitForm.unit_symbol}
            onChange={(e) => setUnitForm({ ...unitForm, unit_symbol: e.target.value })} style={{ flex: 1, minWidth: 120, borderRadius: 10 }} />
          <button type="submit" disabled={unitLoading} className="btn btn-primary" style={{ padding: '10px 14px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={14} />{editingUnitId ? 'Simpan' : 'Tambah'}
          </button>
          {editingUnitId && <button type="button" className="btn" onClick={() => { setEditingUnitId(null); setUnitForm({ unit_name: '', unit_symbol: '' }); }} style={btnSecondary}>Batal</button>}
        </form>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead><tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
            <th style={{ padding: '8px' }}>Nama Satuan</th><th style={{ padding: '8px' }}>Simbol</th><th style={{ padding: '8px', textAlign: 'right' }}>Aksi</th>
          </tr></thead>
          <tbody>
            {units.length === 0
              ? <tr><td colSpan={3} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada satuan.</td></tr>
              : units.map((u) => (
                <tr key={u.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '8px', fontWeight: 600 }}>{u.unit_name}</td>
                  <td style={{ padding: '8px' }}>{u.unit_symbol || '-'}</td>
                  <td style={{ padding: '8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button type="button" className="btn" onClick={() => { setEditingUnitId(u.id); setUnitForm({ unit_name: u.unit_name, unit_symbol: u.unit_symbol ?? '' }); }} style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }}><Pencil size={14} /></button>
                    <button type="button" className="btn" onClick={() => handleDeleteUnit(u.id)} style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </Modal>

      {/* ── Modal: Kelola Barang & Jenis ── */}
      <Modal open={barangModalOpen} title="Kelola Barang & Jenis" onClose={closeBarangModal}>
        {barangError && errorBox(barangError)}

        {/* Sub-section: Barang */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, color: 'var(--text-primary)' }}>Nama Barang ({items.length})</div>
          <form onSubmit={handleSaveItem} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 14 }}>
            <SearchableSelect required allowClear={false} placeholder="Pilih Kategori..." value={itemForm.category_id}
              onChange={(val) => setItemForm({ ...itemForm, category_id: val })}
              options={categories.map((c) => ({ value: String(c.id), label: c.category_name }))} />
            <input className="form-control" required placeholder="Nama barang..." value={itemForm.item_name}
              onChange={(e) => setItemForm({ ...itemForm, item_name: e.target.value })} style={{ borderRadius: 10 }} />
            <input className="form-control" placeholder="Deskripsi (opsional)" value={itemForm.description}
              onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })} style={{ borderRadius: 10 }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" disabled={barangLoading} className="btn btn-primary" style={{ padding: '10px 14px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Plus size={14} />{editingItemId ? 'Simpan' : 'Tambah'}
              </button>
              {editingItemId && <button type="button" className="btn" onClick={() => { setEditingItemId(null); setItemForm(emptyItemForm); }} style={btnSecondary}>Batal</button>}
            </div>
          </form>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead><tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
              <th style={{ padding: '8px' }}>Kategori</th><th style={{ padding: '8px' }}>Nama Barang</th><th style={{ padding: '8px' }}>Deskripsi</th><th style={{ padding: '8px', textAlign: 'right' }}>Aksi</th>
            </tr></thead>
            <tbody>
              {items.length === 0
                ? <tr><td colSpan={4} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada data barang.</td></tr>
                : items.map((it) => (
                  <tr key={it.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '8px' }}>{it.category_name}</td>
                    <td style={{ padding: '8px', fontWeight: 600 }}>{it.item_name}</td>
                    <td style={{ padding: '8px' }}>{it.description || '-'}</td>
                    <td style={{ padding: '8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button type="button" className="btn" onClick={() => { setEditingItemId(it.id); setItemForm({ category_id: String(it.category_id), item_name: it.item_name, description: it.description ?? '' }); }} style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }}><Pencil size={14} /></button>
                      <button type="button" className="btn" onClick={() => handleDeleteItem(it.id)} style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {/* Sub-section: Jenis Barang */}
        <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 20 }}>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, color: 'var(--text-primary)' }}>Jenis Barang ({itemTypes.length})</div>
          <form onSubmit={handleSaveType} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginBottom: 14 }}>
            <SearchableSelect required allowClear={false} placeholder="Pilih Nama Barang..." value={typeForm.item_id}
              onChange={(val) => setTypeForm({ ...typeForm, item_id: val })}
              options={items.map((i) => ({ value: String(i.id), label: `${i.item_name} (${i.category_name})` }))} />
            <input className="form-control" required placeholder="Nama jenis barang..." value={typeForm.type_name}
              onChange={(e) => setTypeForm({ ...typeForm, type_name: e.target.value })} style={{ borderRadius: 10 }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" disabled={barangLoading} className="btn btn-primary" style={{ padding: '10px 14px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Plus size={14} />{editingTypeId ? 'Simpan' : 'Tambah'}
              </button>
              {editingTypeId && <button type="button" className="btn" onClick={() => { setEditingTypeId(null); setTypeForm(emptyTypeForm); }} style={btnSecondary}>Batal</button>}
            </div>
          </form>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead><tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
              <th style={{ padding: '8px' }}>Nama Barang</th><th style={{ padding: '8px' }}>Jenis Barang</th><th style={{ padding: '8px', textAlign: 'right' }}>Aksi</th>
            </tr></thead>
            <tbody>
              {itemTypes.length === 0
                ? <tr><td colSpan={3} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada data jenis barang.</td></tr>
                : itemTypes.map((t) => (
                  <tr key={t.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '8px' }}>{t.item_name}</td>
                    <td style={{ padding: '8px', fontWeight: 600 }}>{t.type_name}</td>
                    <td style={{ padding: '8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button type="button" className="btn" onClick={() => { setEditingTypeId(t.id); setTypeForm({ item_id: String(t.item_id), type_name: t.type_name }); }} style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }}><Pencil size={14} /></button>
                      <button type="button" className="btn" onClick={() => handleDeleteType(t.id)} style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Modal>

      {/* ── Kartu Utama ── */}
      <div className="card" style={{ padding: 24, overflowX: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
            Daftar Variasi Barang ({variants.length})
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" onClick={openCatModal} className="btn" style={{ padding: '9px 14px', borderRadius: 10, fontWeight: 600, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}>
              <FolderOpen size={15} /> Kategori
            </button>
            <button type="button" onClick={openBrandModal} className="btn" style={{ padding: '9px 14px', borderRadius: 10, fontWeight: 600, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}>
              <Tag size={15} /> Brand
            </button>
            <button type="button" onClick={openUnitModal} className="btn" style={{ padding: '9px 14px', borderRadius: 10, fontWeight: 600, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}>
              <Weight size={15} /> Satuan
            </button>
            <button type="button" onClick={openBarangModal} className="btn" style={{ padding: '9px 14px', borderRadius: 10, fontWeight: 600, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}>
              <Boxes size={15} /> Barang & Jenis
            </button>
            <button type="button" onClick={openCreate} className="btn btn-primary" style={{ padding: '9px 16px', borderRadius: 10, fontWeight: 600, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Plus size={16} /> Tambah Variasi
            </button>
          </div>
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
              <th style={{ padding: '10px 8px' }}>Kategori</th>
              <th style={{ padding: '10px 8px' }}>Nama Barang</th>
              <th style={{ padding: '10px 8px' }}>Jenis</th>
              <th style={{ padding: '10px 8px' }}>Brand</th>
              <th style={{ padding: '10px 8px' }}>Satuan</th>
              <th style={{ padding: '10px 8px' }}>Spesifikasi</th>
              <th style={{ padding: '10px 8px', textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {variants.length === 0 ? (
              <tr><td colSpan={7} style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada data variasi barang.</td></tr>
            ) : (
              variants.map((v) => (
                <tr key={v.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '10px 8px' }}>{v.category_name}</td>
                  <td style={{ padding: '10px 8px', fontWeight: 600 }}>{v.item_name}</td>
                  <td style={{ padding: '10px 8px' }}>{v.type_name}</td>
                  <td style={{ padding: '10px 8px' }}>{v.brand_name}</td>
                  <td style={{ padding: '10px 8px' }}>{v.unit_symbol || v.unit_name}</td>
                  <td style={{ padding: '10px 8px', maxWidth: 240 }}>{v.specification || '-'}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button type="button" className="btn" onClick={() => handleEdit(v)} style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }} title="Edit"><Pencil size={14} /></button>
                    <button type="button" className="btn" onClick={() => handleDelete(v.id)} style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }} title="Hapus"><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
