import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const category_id = Number(body.category_id);
    const item_name = String(body.item_name ?? '').trim();
    if (!category_id || !item_name) {
      return NextResponse.json({ error: 'Kategori dan nama barang wajib diisi' }, { status: 400 });
    }

    const result = await pool.query(
      'UPDATE items SET category_id = $1, item_name = $2, description = $3 WHERE id = $4 RETURNING *',
      [category_id, item_name, body.description?.trim() || null, Number(id)]
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Barang tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ data: result.rows[0] });
  } catch (err) {
    return handlePgError(err, 'Gagal memperbarui barang');
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const result = await pool.query('DELETE FROM items WHERE id = $1 RETURNING id', [Number(id)]);
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Barang tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return handlePgError(err, 'Gagal menghapus barang');
  }
}
