'use client';

import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import Modal from './Modal';
import type { Supplier } from '../types';

interface SuppliersSectionProps {
  suppliers: Supplier[];
  onRefresh: () => Promise<void>;
}

const emptyForm = {
  supplier_name: '',
  contact_person: '',
  email: '',
  phone: '',
  address: '',
};

export default function SuppliersSection({ suppliers, onRefresh }: SuppliersSectionProps) {
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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
      const url = editingId ? `/api/suppliers/${editingId}` : '/api/suppliers';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal menyimpan supplier');
        return;
      }
      closeModal();
      await onRefresh();
    } catch {
      setError('Terjadi kesalahan jaringan');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (s: Supplier) => {
    setEditingId(s.id);
    setForm({
      supplier_name: s.supplier_name,
      contact_person: s.contact_person ?? '',
      email: s.email ?? '',
      phone: s.phone ?? '',
      address: s.address ?? '',
    });
    setError('');
    setModalOpen(true);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Hapus supplier ini?')) return;
    setError('');
    const res = await fetch(`/api/suppliers/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Gagal menghapus supplier');
      return;
    }
    await onRefresh();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Modal
        open={modalOpen}
        title={editingId ? 'Edit Supplier' : 'Tambah Supplier'}
        onClose={closeModal}
      >
        {error && (
          <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 13 }}>
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Nama Supplier *</label>
            <input className="form-control" required value={form.supplier_name} onChange={(e) => setForm({ ...form, supplier_name: e.target.value })} style={{ borderRadius: 10 }} />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Contact Person</label>
            <input className="form-control" value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} style={{ borderRadius: 10 }} />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Email</label>
            <input type="email" className="form-control" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} style={{ borderRadius: 10 }} />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>No. Telepon</label>
            <input className="form-control" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} style={{ borderRadius: 10 }} />
          </div>
          <div className="form-group" style={{ gridColumn: '1 / -1' }}>
            <label className="form-label" style={{ fontSize: 12, fontWeight: 600 }}>Alamat</label>
            <textarea rows={2} className="form-control" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} style={{ borderRadius: 10 }} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <button type="button" className="btn" onClick={closeModal} style={{ padding: '10px 16px', borderRadius: 10, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}>
              Batal
            </button>
            <button type="submit" disabled={loading} className="btn btn-primary" style={{ padding: '10px 18px', borderRadius: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Plus size={16} />
              {loading ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambah Supplier'}
            </button>
          </div>
        </form>
      </Modal>

      <div className="card" style={{ padding: 24, overflowX: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
            Daftar Supplier ({suppliers.length})
          </h3>
          <button type="button" onClick={openCreateModal} className="btn btn-primary" style={{ padding: '10px 16px', borderRadius: 10, fontWeight: 600, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={16} />
            Tambah Supplier
          </button>
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
              <th style={{ padding: '10px 8px' }}>Nama Supplier</th>
              <th style={{ padding: '10px 8px' }}>Contact Person</th>
              <th style={{ padding: '10px 8px' }}>Email</th>
              <th style={{ padding: '10px 8px' }}>Telepon</th>
              <th style={{ padding: '10px 8px' }}>Alamat</th>
              <th style={{ padding: '10px 8px', textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {suppliers.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
                  Belum ada data supplier.
                </td>
              </tr>
            ) : (
              suppliers.map((s) => (
                <tr key={s.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '10px 8px', fontWeight: 600 }}>{s.supplier_name}</td>
                  <td style={{ padding: '10px 8px' }}>{s.contact_person || '-'}</td>
                  <td style={{ padding: '10px 8px' }}>{s.email || '-'}</td>
                  <td style={{ padding: '10px 8px' }}>{s.phone || '-'}</td>
                  <td style={{ padding: '10px 8px', maxWidth: 240 }}>{s.address || '-'}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button type="button" className="btn" onClick={() => handleEdit(s)} style={{ padding: 6, marginRight: 6, borderRadius: 8, background: 'var(--primary-bg)', color: 'var(--primary)' }} title="Edit">
                      <Pencil size={14} />
                    </button>
                    <button type="button" className="btn" onClick={() => handleDelete(s.id)} style={{ padding: 6, borderRadius: 8, background: 'var(--danger-bg)', color: 'var(--danger)' }} title="Hapus">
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
