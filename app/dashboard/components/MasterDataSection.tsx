'use client';

import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { Brand, Unit } from '../types';

interface MasterDataSectionProps {
  brands: Brand[];
  units: Unit[];
  onRefresh: () => Promise<void>;
}

export default function MasterDataSection({ brands, units, onRefresh }: MasterDataSectionProps) {
  const [brandName, setBrandName] = useState('');
  const [editingBrandId, setEditingBrandId] = useState<number | null>(null);
  const [unitForm, setUnitForm] = useState({ unit_name: '', unit_symbol: '' });
  const [editingUnitId, setEditingUnitId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const url = editingBrandId ? `/api/brands/${editingBrandId}` : '/api/brands';
    const res = await fetch(url, {
      method: editingBrandId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brand_name: brandName }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Gagal menyimpan brand');
    setBrandName('');
    setEditingBrandId(null);
    await onRefresh();
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const url = editingUnitId ? `/api/units/${editingUnitId}` : '/api/units';
    const res = await fetch(url, {
      method: editingUnitId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(unitForm),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Gagal menyimpan satuan');
    setUnitForm({ unit_name: '', unit_symbol: '' });
    setEditingUnitId(null);
    await onRefresh();
  };

  const handleDelete = async (url: string, label: string) => {
    if (!confirm(`Hapus ${label} ini?`)) return;
    setError('');
    const res = await fetch(url, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) return setError(json.error || `Gagal menghapus ${label}`);
    await onRefresh();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {error && (
        <div style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Brand */}
      <div className="card" style={{ padding: 24, overflowX: 'auto' }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 14px' }}>Brand ({brands.length})</h3>
        <form onSubmit={handleSaveBrand} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <input className="form-control" required placeholder="Nama brand..." value={brandName} onChange={(e) => setBrandName(e.target.value)} style={{ flex: 1, minWidth: 200, borderRadius: 10 }} />
          <button type="submit" className="btn btn-primary" style={{ padding: '10px 16px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={15} /> {editingBrandId ? 'Simpan' : 'Tambah'}
          </button>
          {editingBrandId && (
            <button type="button" className="btn" onClick={() => { setEditingBrandId(null); setBrandName(''); }} style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}>Batal</button>
          )}
        </form>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
              <th style={{ padding: '8px' }}>Nama Brand</th>
              <th style={{ padding: '8px', textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {brands.map((b) => (
              <tr key={b.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '8px', fontWeight: 600 }}>{b.brand_name}</td>
                <td style={{ padding: '8px', textAlign: 'right' }}>
                  <button type="button" className="btn" onClick={() => { setEditingBrandId(b.id); setBrandName(b.brand_name); }} style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }}><Pencil size={14} /></button>
                  <button type="button" className="btn" onClick={() => handleDelete(`/api/brands/${b.id}`, 'brand')} style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Satuan */}
      <div className="card" style={{ padding: 24, overflowX: 'auto' }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 14px' }}>Satuan ({units.length})</h3>
        <form onSubmit={handleSaveUnit} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <input className="form-control" required placeholder="Nama satuan (misal: Pieces)" value={unitForm.unit_name} onChange={(e) => setUnitForm({ ...unitForm, unit_name: e.target.value })} style={{ flex: 1, minWidth: 180, borderRadius: 10 }} />
          <input className="form-control" placeholder="Simbol (misal: pcs)" value={unitForm.unit_symbol} onChange={(e) => setUnitForm({ ...unitForm, unit_symbol: e.target.value })} style={{ flex: 1, minWidth: 140, borderRadius: 10 }} />
          <button type="submit" className="btn btn-primary" style={{ padding: '10px 16px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={15} /> {editingUnitId ? 'Simpan' : 'Tambah'}
          </button>
          {editingUnitId && (
            <button type="button" className="btn" onClick={() => { setEditingUnitId(null); setUnitForm({ unit_name: '', unit_symbol: '' }); }} style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}>Batal</button>
          )}
        </form>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
              <th style={{ padding: '8px' }}>Nama Satuan</th>
              <th style={{ padding: '8px' }}>Simbol</th>
              <th style={{ padding: '8px', textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {units.map((u) => (
              <tr key={u.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '8px', fontWeight: 600 }}>{u.unit_name}</td>
                <td style={{ padding: '8px' }}>{u.unit_symbol || '-'}</td>
                <td style={{ padding: '8px', textAlign: 'right' }}>
                  <button type="button" className="btn" onClick={() => { setEditingUnitId(u.id); setUnitForm({ unit_name: u.unit_name, unit_symbol: u.unit_symbol ?? '' }); }} style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }}><Pencil size={14} /></button>
                  <button type="button" className="btn" onClick={() => handleDelete(`/api/units/${u.id}`, 'satuan')} style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
