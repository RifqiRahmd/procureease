'use client';

import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import SearchableSelect from './SearchableSelect';
import type { Category, Item, ItemType } from '../types';

interface ItemsSectionProps {
  items: Item[];
  itemTypes: ItemType[];
  categories: Category[];
  onRefresh: () => Promise<void>;
}

export default function ItemsSection({ items, itemTypes, categories, onRefresh }: ItemsSectionProps) {
  const [itemForm, setItemForm] = useState({ category_id: '', item_name: '', description: '' });
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [typeForm, setTypeForm] = useState({ item_id: '', type_name: '' });
  const [editingTypeId, setEditingTypeId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const url = editingItemId ? `/api/items/${editingItemId}` : '/api/items';
      const method = editingItemId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category_id: Number(itemForm.category_id),
          item_name: itemForm.item_name,
          description: itemForm.description,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal menyimpan barang');
        return;
      }
      setItemForm({ category_id: '', item_name: '', description: '' });
      setEditingItemId(null);
      await onRefresh();
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteItem = async (id: number) => {
    if (!confirm('Hapus barang ini?')) return;
    setError('');
    const res = await fetch(`/api/items/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Gagal menghapus barang');
      return;
    }
    await onRefresh();
  };

  const handleSaveType = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const url = editingTypeId ? `/api/item-types/${editingTypeId}` : '/api/item-types';
      const method = editingTypeId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_id: Number(typeForm.item_id),
          type_name: typeForm.type_name,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal menyimpan jenis barang');
        return;
      }
      setTypeForm({ item_id: '', type_name: '' });
      setEditingTypeId(null);
      await onRefresh();
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteType = async (id: number) => {
    if (!confirm('Hapus jenis barang ini?')) return;
    setError('');
    const res = await fetch(`/api/item-types/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Gagal menghapus jenis barang');
      return;
    }
    await onRefresh();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {error && (
        <div style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Barang */}
      <div className="card" style={{ padding: 24, overflowX: 'auto' }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 14px', color: 'var(--text-primary)' }}>
          Nama Barang ({items.length})
        </h3>
        <form onSubmit={handleSaveItem} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, marginBottom: 18 }}>
          <SearchableSelect
            required
            allowClear={false}
            placeholder="Pilih Kategori..."
            value={itemForm.category_id}
            onChange={(val) => setItemForm({ ...itemForm, category_id: val })}
            options={categories.map((c) => ({ value: String(c.id), label: c.category_name }))}
          />
          <input
            className="form-control"
            required
            placeholder="Nama barang..."
            value={itemForm.item_name}
            onChange={(e) => setItemForm({ ...itemForm, item_name: e.target.value })}
            style={{ borderRadius: 10 }}
          />
          <input
            className="form-control"
            placeholder="Deskripsi (opsional)"
            value={itemForm.description}
            onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
            style={{ borderRadius: 10 }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" disabled={loading} className="btn btn-primary" style={{ padding: '10px 16px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Plus size={15} />
              {editingItemId ? 'Simpan' : 'Tambah'}
            </button>
            {editingItemId && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setEditingItemId(null);
                  setItemForm({ category_id: '', item_name: '', description: '' });
                }}
                style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}
              >
                Batal
              </button>
            )}
          </div>
        </form>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
              <th style={{ padding: '10px 8px' }}>Kategori</th>
              <th style={{ padding: '10px 8px' }}>Nama Barang</th>
              <th style={{ padding: '10px 8px' }}>Deskripsi</th>
              <th style={{ padding: '10px 8px', textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada data barang.</td>
              </tr>
            ) : (
              items.map((it) => (
                <tr key={it.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '10px 8px' }}>{it.category_name}</td>
                  <td style={{ padding: '10px 8px', fontWeight: 600 }}>{it.item_name}</td>
                  <td style={{ padding: '10px 8px' }}>{it.description || '-'}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setEditingItemId(it.id);
                        setItemForm({
                          category_id: String(it.category_id),
                          item_name: it.item_name,
                          description: it.description ?? '',
                        });
                      }}
                      style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }}
                    >
                      <Pencil size={14} />
                    </button>
                    <button type="button" className="btn" onClick={() => handleDeleteItem(it.id)} style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}>
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Jenis Barang */}
      <div className="card" style={{ padding: 24, overflowX: 'auto' }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 14px', color: 'var(--text-primary)' }}>
          Jenis Barang ({itemTypes.length})
        </h3>
        <form onSubmit={handleSaveType} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginBottom: 18 }}>
          <SearchableSelect
            required
            allowClear={false}
            placeholder="Pilih Nama Barang..."
            value={typeForm.item_id}
            onChange={(val) => setTypeForm({ ...typeForm, item_id: val })}
            options={items.map((i) => ({ value: String(i.id), label: `${i.item_name} (${i.category_name})` }))}
          />
          <input
            className="form-control"
            required
            placeholder="Nama jenis barang..."
            value={typeForm.type_name}
            onChange={(e) => setTypeForm({ ...typeForm, type_name: e.target.value })}
            style={{ borderRadius: 10 }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" disabled={loading} className="btn btn-primary" style={{ padding: '10px 16px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Plus size={15} />
              {editingTypeId ? 'Simpan' : 'Tambah'}
            </button>
            {editingTypeId && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setEditingTypeId(null);
                  setTypeForm({ item_id: '', type_name: '' });
                }}
                style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}
              >
                Batal
              </button>
            )}
          </div>
        </form>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
              <th style={{ padding: '10px 8px' }}>Nama Barang</th>
              <th style={{ padding: '10px 8px' }}>Jenis Barang</th>
              <th style={{ padding: '10px 8px', textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {itemTypes.length === 0 ? (
              <tr>
                <td colSpan={3} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada data jenis barang.</td>
              </tr>
            ) : (
              itemTypes.map((t) => (
                <tr key={t.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '10px 8px' }}>{t.item_name}</td>
                  <td style={{ padding: '10px 8px', fontWeight: 600 }}>{t.type_name}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setEditingTypeId(t.id);
                        setTypeForm({ item_id: String(t.item_id), type_name: t.type_name });
                      }}
                      style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }}
                    >
                      <Pencil size={14} />
                    </button>
                    <button type="button" className="btn" onClick={() => handleDeleteType(t.id)} style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}>
                      <Trash2 size={14} />
                    </button>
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
