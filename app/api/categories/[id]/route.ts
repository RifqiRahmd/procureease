import { NextResponse } from 'next/server';
import pool from '@/src/lib/db';
import { handlePgError, requireAuth } from '@/src/lib/rbac';

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const category_name = String(body.category_name ?? '').trim();
    if (!category_name) {
      return NextResponse.json({ error: 'Nama kategori wajib diisi' }, { status: 400 });
    }

    const result = await pool.query(
      'UPDATE categories SET category_name = $1, description = $2 WHERE id = $3 RETURNING *',
      [category_name, body.description?.trim() || null, Number(id)]
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Kategori tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ data: result.rows[0] });
  } catch (err) {
    return handlePgError(err, 'Gagal memperbarui kategori');
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireAuth(true);
  if (error) return error;

  try {
    const { id } = await context.params;
    const result = await pool.query('DELETE FROM categories WHERE id = $1 RETURNING id', [Number(id)]);
    if (result.rowCount === 0) {
      return NextResponse.json({ error: 'Kategori tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return handlePgError(err, 'Gagal menghapus kategori');
  }
}
